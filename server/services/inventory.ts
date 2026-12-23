import { all, get, run, tx } from "../db";
import { logAudit, logBusinessEvent, notify } from "../lib/audit";
import { fail, now, round3, uid } from "../lib/util";

export type StockMovementType =
  | "OPENING"
  | "PURCHASE"
  | "SALE_DEDUCTION"
  | "REVERSAL"
  | "ADJUSTMENT"
  | "WASTAGE"
  | "TRANSFER_IN"
  | "TRANSFER_OUT";

export interface StockMovementInput {
  tenantId: string;
  branchId: string;
  ingredientId: string;
  movementType: StockMovementType;
  /** Signed quantity in the ingredient's base unit (g / ml / pcs). */
  quantityDelta: number;
  reason?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  unitCostPaise?: number;
  createdBy?: string | null;
  correlationId?: string | null;
}

/**
 * Append-only stock ledger writer. Every stock change goes through here:
 * it updates the cached balance row and writes a movement with the resulting balance.
 */
export function postStockMovement(input: StockMovementInput): { movementId: string; balanceAfter: number } {
  return tx(() => {
    const ing = get<{ id: string; cost_per_unit_paise: number; reorder_level: number; name: string; unit: string }>(
      `SELECT id, cost_per_unit_paise, reorder_level, name, unit FROM ingredients WHERE id = ? AND tenant_id = ?`,
      input.ingredientId,
      input.tenantId,
    );
    if (!ing) fail(404, "Ingredient not found", "NOT_FOUND");
    const bal = get<{ id: string; quantity: number }>(
      `SELECT id, quantity FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?`,
      input.branchId,
      input.ingredientId,
    );
    const before = bal?.quantity ?? 0;
    const after = round3(before + input.quantityDelta);
    if (bal) {
      run(`UPDATE stock_balances SET quantity = ?, updated_at = ? WHERE id = ?`, after, now(), bal.id);
    } else {
      run(
        `INSERT INTO stock_balances (id, tenant_id, branch_id, ingredient_id, quantity, updated_at) VALUES (?,?,?,?,?,?)`,
        uid(),
        input.tenantId,
        input.branchId,
        input.ingredientId,
        after,
        now(),
      );
    }
    const movementId = uid();
    run(
      `INSERT INTO stock_movements (id, tenant_id, branch_id, ingredient_id, movement_type, quantity_delta, balance_after, unit_cost_paise, reason, reference_type, reference_id, created_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      movementId,
      input.tenantId,
      input.branchId,
      input.ingredientId,
      input.movementType,
      round3(input.quantityDelta),
      after,
      input.unitCostPaise ?? ing.cost_per_unit_paise ?? 0,
      input.reason ?? null,
      input.referenceType ?? null,
      input.referenceId ?? null,
      input.createdBy ?? null,
      now(),
    );
    // Low-stock alert (deduplicated per branch + ingredient + resulting balance).
    if (ing.reorder_level > 0 && after <= ing.reorder_level && input.quantityDelta < 0) {
      const title = `Low stock: ${ing.name}`;
      const exists = get(
        `SELECT id FROM notifications WHERE tenant_id = ? AND entity_type = 'ingredient' AND entity_id = ? AND title = ? AND branch_id = ? AND is_read = 0 LIMIT 1`,
        input.tenantId,
        input.ingredientId,
        title,
        input.branchId,
      );
      if (!exists) {
        notify(
          input.tenantId,
          input.branchId,
          title,
          `${ing.name} is at ${after} ${ing.unit} (reorder level ${ing.reorder_level} ${ing.unit}).`,
          "warning",
          "ingredient",
          input.ingredientId,
        );
      }
    }
    return { movementId, balanceAfter: after };
  });
}

/**
 * Deduct recipe ingredients for a finalized invoice (mode DEDUCT), or reverse a share of them (mode REVERSE).
 * `share` is a fraction of the invoice quantity (1 = whole invoice, 0.5 = half refunded).
 */
export function applyRecipeStock(input: {
  tenantId: string;
  branchId: string;
  invoiceId: string;
  mode: "DEDUCT" | "REVERSE";
  share?: number;
  reason: string;
  referenceType: string;
  referenceId: string;
  userId?: string | null;
  correlationId?: string | null;
}): number {
  const share = input.share ?? 1;
  if (share <= 0) return 0;
  const items = all<any>(
    `SELECT product_id, name AS product_name, quantity FROM invoice_items WHERE invoice_id = ? AND product_id IS NOT NULL`,
    input.invoiceId,
  );
  let movements = 0;
  let lowStockFound = false;
  for (const item of items) {
    const recipe = get<{ id: string; yield_qty: number }>(
      `SELECT id, yield_qty FROM recipes WHERE product_id = ? AND tenant_id = ? AND is_active = 1`,
      item.product_id,
      input.tenantId,
    );
    if (!recipe) continue;
    const recipeItems = all<any>(
      `SELECT ri.ingredient_id, ri.quantity, i.cost_per_unit_paise, i.reorder_level
         FROM recipe_items ri JOIN ingredients i ON i.id = ri.ingredient_id
        WHERE ri.recipe_id = ?`,
      recipe.id,
    );
    for (const ri of recipeItems) {
      const yld = recipe.yield_qty > 0 ? recipe.yield_qty : 1;
      const qty = round3((ri.quantity * item.quantity * share) / yld);
      if (qty <= 0) continue;
      const delta = input.mode === "DEDUCT" ? -qty : qty;
      const res = postStockMovement({
        tenantId: input.tenantId,
        branchId: input.branchId,
        ingredientId: ri.ingredient_id,
        movementType: input.mode === "DEDUCT" ? "SALE_DEDUCTION" : "REVERSAL",
        quantityDelta: delta,
        reason: input.reason,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        createdBy: input.userId ?? null,
        correlationId: input.correlationId ?? null,
      });
      movements++;
      if (input.mode === "DEDUCT" && ri.reorder_level > 0 && res.balanceAfter <= ri.reorder_level) lowStockFound = true;
    }
  }
  return movements;
}

/** Receive items against a purchase order: creates a GRN, stock PURCHASE movements and updates PO status. */
export function receivePurchaseOrder(input: {
  tenantId: string;
  branchId: string;
  purchaseOrderId: string;
  receipts: { itemId: string; quantity: number; unitCostPaise?: number }[];
  notes?: string | null;
  userId?: string | null;
  correlationId?: string | null;
}): { goodsReceiptId: string; grnNumber: string; totalPaise: number } {
  return tx(() => {
    const po = get<any>(
      `SELECT * FROM purchase_orders WHERE id = ? AND tenant_id = ?`,
      input.purchaseOrderId,
      input.tenantId,
    );
    if (!po) fail(404, "Purchase order not found", "NOT_FOUND");
    if (po.status === "CANCELLED" || po.status === "RECEIVED" || po.status === "DRAFT") {
      fail(409, po.status === "DRAFT" ? "Send the purchase order to the supplier before receiving goods" : `Purchase order is ${po.status}`, "INVALID_STATE");
    }
    const grnNumber = nextGrn(input.tenantId);
    const goodsReceiptId = uid();
    let total = 0;
    const lines: any[] = [];
    for (const r of input.receipts) {
      const poItem = get<any>(`SELECT * FROM purchase_order_items WHERE id = ? AND purchase_order_id = ?`, r.itemId, po.id);
      if (!poItem) fail(400, "Receipt line does not belong to this purchase order", "VALIDATION");
      const pending = round3(poItem.quantity - poItem.received_qty);
      const qty = round3(Math.min(r.quantity, pending));
      if (qty <= 0) continue;
      const cost = r.unitCostPaise ?? poItem.unit_cost_paise;
      lines.push({ ...poItem, qty, cost });
      total += Math.round(qty * cost);
    }
    if (!lines.length) fail(400, "Enter a received quantity for at least one line", "VALIDATION");

    run(
      `INSERT INTO goods_receipts (id, tenant_id, branch_id, purchase_order_id, grn_number, supplier_id, total_paise, notes, received_by, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      goodsReceiptId,
      input.tenantId,
      input.branchId,
      po.id,
      grnNumber,
      po.supplier_id,
      total,
      input.notes ?? null,
      input.userId ?? null,
      now(),
    );
    for (const line of lines) {
      run(
        `INSERT INTO goods_receipt_items (id, goods_receipt_id, ingredient_id, quantity, unit_cost_paise) VALUES (?,?,?,?,?)`,
        uid(),
        goodsReceiptId,
        line.ingredient_id,
        line.qty,
        line.cost,
      );
      run(
        `UPDATE purchase_order_items SET received_qty = round(received_qty + ?, 3), unit_cost_paise = ? WHERE id = ?`,
        line.qty,
        line.cost,
        line.id,
      );
      postStockMovement({
        tenantId: input.tenantId,
        branchId: input.branchId,
        ingredientId: line.ingredient_id,
        movementType: "PURCHASE",
        quantityDelta: line.qty,
        reason: `Goods receipt ${grnNumber}`,
        referenceType: "GOODS_RECEIPT",
        referenceId: goodsReceiptId,
        unitCostPaise: line.cost,
        createdBy: input.userId ?? null,
        correlationId: input.correlationId ?? null,
      });
    }
    // Update PO status.
    const remaining = get<{ c: number }>(
      `SELECT COUNT(*) AS c FROM purchase_order_items WHERE purchase_order_id = ? AND received_qty + 0.0005 < quantity`,
      po.id,
    )!.c;
    run(
      `UPDATE purchase_orders SET status = ? WHERE id = ?`,
      remaining > 0 ? "PARTIALLY_RECEIVED" : "RECEIVED",
      po.id,
    );
    logAudit({
      tenantId: input.tenantId,
      branchId: input.branchId,
      userId: input.userId,
      eventType: "STOCK_RECEIVED",
      entityType: "goods_receipt",
      entityId: goodsReceiptId,
      metadata: { grnNumber, purchaseOrderId: po.id, totalPaise: total, lines: lines.length },
      correlationId: input.correlationId,
    });
    logBusinessEvent(input.tenantId, input.branchId, "GOODS_RECEIVED", "goods_receipt", goodsReceiptId, { grnNumber, totalPaise: total }, input.correlationId);
    return { goodsReceiptId, grnNumber, totalPaise: total };
  });
}

function nextGrn(tenantId: string): string {
  const last = get<{ v: string }>(
    `SELECT grn_number AS v FROM goods_receipts WHERE tenant_id = ? AND grn_number LIKE 'GRN-%' ORDER BY length(grn_number) DESC, grn_number DESC LIMIT 1`,
    tenantId,
  );
  let n = 1;
  if (last) {
    const m = /(\d+)$/.exec(last.v);
    if (m) n = Number(m[1]) + 1;
  }
  return `GRN-${String(n).padStart(5, "0")}`;
}
