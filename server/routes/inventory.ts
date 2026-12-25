import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { audit } from "../lib/audit";
import { actorFrom, perm, requireBranch, resolveBranchFilter, type AppEnv, type Auth } from "../lib/auth";
import { fail, istDayEnd, istDayStart, now, optStr, reqBool, reqInt, reqNum, reqStr, round3, uid } from "../lib/util";
import { postStockMovement, receivePurchaseOrder } from "../services/inventory";
import { nextNumber } from "../services/numbering";

const inventoryRoutes = new Hono<AppEnv>();

/** Inventory is per branch: branch-scoped users are pinned; tenant-wide users get the requested or first branch. */
async function inventoryBranch(auth: Auth, requested?: string | null): Promise<string> {
  if (auth.roleScope === "branch") {
    if (!auth.branchId) fail(403, "No branch is assigned to your role", "NO_BRANCH");
    if (requested && requested !== auth.branchId) fail(403, "This branch is not available to your role", "FORBIDDEN");
    return auth.branchId;
  }
  if (requested) {
    const b = await get<{ id: string }>(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, requested, auth.tenantId);
    if (!b) fail(404, "Branch not found", "BRANCH_NOT_FOUND");
    return b.id;
  }
  const first = await get<{ id: string }>(`SELECT id FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1`, auth.tenantId);
  if (!first) fail(400, "Create a branch first", "NO_BRANCH");
  return first.id;
}

function assertInventoryBranch(auth: Auth, branchId: string | null, message = "This record belongs to another branch"): void {
  if (auth.roleScope === "branch" && branchId !== auth.branchId) fail(403, message, "FORBIDDEN");
}

inventoryRoutes.get("/api/inventory", perm("inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await inventoryBranch(auth, c.req.query("branchId"));
  const rows = (await all<any>(
    `SELECT i.*, COALESCE(sb.quantity, 0) AS quantity
       FROM ingredients i LEFT JOIN stock_balances sb ON sb.ingredient_id = i.id AND sb.branch_id = ?
      WHERE i.tenant_id = ? AND i.is_active = 1 ORDER BY i.name`,
    branchId, auth.tenantId,
  )).map((r) => ({
    ...r,
    quantity: round3(r.quantity),
    value_paise: Math.round(r.quantity * r.cost_per_unit_paise),
    low: r.reorder_level > 0 && r.quantity <= r.reorder_level,
  }));
  const branch = await get<any>(`SELECT id, name, code FROM branches WHERE id = ?`, branchId);
  return c.json({
    ok: true, branchId, branch, items: rows,
    summary: {
      ingredients: rows.length,
      lowStock: rows.filter((r) => r.low).length,
      totalValuePaise: rows.reduce((s, r) => s + r.value_paise, 0),
    },
  });
});

inventoryRoutes.post("/api/ingredients", perm("inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 80 });
  if (await get(`SELECT id FROM ingredients WHERE tenant_id = ? AND lower(name) = lower(?)`, auth.tenantId, name)) fail(409, "An ingredient with this name already exists", "DUPLICATE");
  const unit = String(body.unit ?? "g");
  if (!["g", "ml", "pcs"].includes(unit)) fail(400, "Unit must be g, ml or pcs", "VALIDATION");
  const id = uid();
  await run(
    `INSERT INTO ingredients (id, tenant_id, name, sku, unit, cost_per_unit_paise, reorder_level, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, name, optStr(body, "sku", { max: 40 }), unit, reqNum(body, "costPerUnitPaise", { min: 0, max: 10_000_000 }), body.reorderLevel !== undefined && body.reorderLevel !== "" ? reqNum(body, "reorderLevel", { min: 0, max: 10_000_000 }) : 0, 1, now(),
  );
  const openingQty = Number(body.openingQty ?? 0);
  if (openingQty > 0) {
    const branchId = await requireBranch(auth, body.branchId);
    await postStockMovement({ tenantId: auth.tenantId!, branchId, ingredientId: id, movementType: "OPENING", quantityDelta: openingQty, reason: "Opening stock", createdBy: auth.user.id, correlationId: c.get("correlationId") });
  }
  await audit(c, "INGREDIENT_CREATED", "ingredient", id, { name, unit, costPerUnitPaise: body.costPerUnitPaise });
  return c.json({ ok: true, id }, 201);
});

inventoryRoutes.put("/api/ingredients/:id", perm("inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM ingredients WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Ingredient not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const unit = String(body.unit ?? row.unit);
  if (!["g", "ml", "pcs"].includes(unit)) fail(400, "Unit must be g, ml or pcs", "VALIDATION");
  if (unit !== row.unit && await get(`SELECT id FROM stock_movements WHERE ingredient_id = ? LIMIT 1`, id)) fail(409, "The unit cannot change after stock movements exist", "UNIT_LOCKED");
  const cost = body.costPerUnitPaise !== undefined ? reqNum(body, "costPerUnitPaise", { min: 0, max: 10_000_000 }) : body.costRupeesPerUnit !== undefined ? Math.round(Number(body.costRupeesPerUnit) * 10000) / 100 : row.cost_per_unit_paise;
  await run(
    `UPDATE ingredients SET name = ?, sku = ?, unit = ?, cost_per_unit_paise = ?, reorder_level = ?, is_active = ? WHERE id = ?`,
    optStr(body, "name", { max: 80 }) ?? row.name, body.sku !== undefined ? optStr(body, "sku", { max: 40 }) : row.sku, unit, cost,
    body.reorderLevel !== undefined ? Number(body.reorderLevel) || 0 : row.reorder_level, body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id,
  );
  await audit(c, "INGREDIENT_UPDATED", "ingredient", id, { name: optStr(body, "name") ?? row.name, costPerUnitPaise: cost });
  return c.json({ ok: true });
});

inventoryRoutes.post("/api/inventory/adjustments", perm("inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = await inventoryBranch(auth, body.branchId);
  const ingredientId = reqStr(body, "ingredientId");
  const ing = await get<any>(`SELECT * FROM ingredients WHERE id = ? AND tenant_id = ?`, ingredientId, auth.tenantId);
  if (!ing) fail(404, "Ingredient not found", "NOT_FOUND");
  const type = String(body.type ?? "ADJUSTMENT");
  if (!["ADJUSTMENT", "WASTAGE", "OPENING"].includes(type)) fail(400, "Type must be ADJUSTMENT, WASTAGE or OPENING", "VALIDATION");
  const qty = reqNum(body, "quantity");
  if (qty === 0) fail(400, "Enter a non-zero quantity", "VALIDATION");
  const reason = reqStr(body, "reason", { min: 3, max: 200 });
  const delta = type === "ADJUSTMENT" ? qty : type === "WASTAGE" ? -Math.abs(qty) : Math.abs(qty);
  const res = await tx(async () => await postStockMovement({
    tenantId: auth.tenantId!, branchId, ingredientId, movementType: type as "ADJUSTMENT" | "WASTAGE" | "OPENING", quantityDelta: delta, reason,
    referenceType: "MANUAL", createdBy: auth.user.id, correlationId: c.get("correlationId"),
  }));
  await audit(c, "STOCK_ADJUSTED", "ingredient", ingredientId, { type, quantityDelta: round3(delta), reason, balanceAfter: res.balanceAfter, ingredientName: ing.name }, branchId);
  return c.json({ ok: true, balanceAfter: res.balanceAfter, movementId: res.movementId }, 201);
});

inventoryRoutes.post("/api/inventory/transfers", perm("inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const fromBranchId = reqStr(body, "fromBranchId");
  const toBranchId = reqStr(body, "toBranchId");
  if (fromBranchId === toBranchId) fail(400, "Choose two different branches", "VALIDATION");
  for (const b of [fromBranchId, toBranchId]) {
    if (!(await get(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, b, auth.tenantId))) fail(404, "Branch not found", "NOT_FOUND");
  }
  if (auth.roleScope === "branch" && fromBranchId !== auth.branchId) fail(403, "You can only transfer stock out of your own branch", "FORBIDDEN");
  const ingredientId = reqStr(body, "ingredientId");
  const ing = await get<any>(`SELECT * FROM ingredients WHERE id = ? AND tenant_id = ?`, ingredientId, auth.tenantId);
  if (!ing) fail(404, "Ingredient not found", "NOT_FOUND");
  const quantity = reqNum(body, "quantity", { min: 0.001, max: 100_000_000 });
  const reason = optStr(body, "reason", { max: 200 }) ?? "Branch transfer";
  const res = await tx(async () => {
    const bal = await get<{ quantity: number }>(`SELECT quantity FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?`, fromBranchId, ingredientId);
    if (!bal || bal.quantity + 0.0005 < quantity) fail(409, `Insufficient stock at the source branch (available ${round3(bal?.quantity ?? 0)} ${ing.unit})`, "INSUFFICIENT_STOCK");
    await postStockMovement({ tenantId: auth.tenantId!, branchId: fromBranchId, ingredientId, movementType: "TRANSFER_OUT", quantityDelta: -quantity, reason, referenceType: "BRANCH", referenceId: toBranchId, createdBy: auth.user.id, correlationId: c.get("correlationId") });
    const r = await postStockMovement({ tenantId: auth.tenantId!, branchId: toBranchId, ingredientId, movementType: "TRANSFER_IN", quantityDelta: quantity, reason, referenceType: "BRANCH", referenceId: fromBranchId, createdBy: auth.user.id, correlationId: c.get("correlationId") });
    return r;
  });
  await audit(c, "STOCK_TRANSFERRED", "ingredient", ingredientId, { fromBranchId, toBranchId, quantity, reason }, fromBranchId);
  return c.json({ ok: true, balanceAfter: res.balanceAfter }, 201);
});

inventoryRoutes.get("/api/inventory/movements", perm("inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const ingredientId = c.req.query("ingredientId");
  const type = c.req.query("type");
  const from = c.req.query("from");
  const to = c.req.query("to");
  const limit = Math.min(500, Math.max(1, Number(c.req.query("limit") ?? 100) || 100));
  const where: string[] = ["m.tenant_id = ?"];
  const params: any[] = [auth.tenantId];
  if (branchId) { where.push("m.branch_id = ?"); params.push(branchId); }
  if (ingredientId) { where.push("m.ingredient_id = ?"); params.push(ingredientId); }
  if (type) { where.push("m.movement_type = ?"); params.push(type); }
  if (from) { where.push("m.created_at >= ?"); params.push(istDayStart(String(from))); }
  if (to) { where.push("m.created_at <= ?"); params.push(istDayEnd(String(to))); }
  const items = await all<any>(
    `SELECT m.*, i.name AS ingredient_name, i.unit, b.name AS branch_name, u.name AS created_by_name
       FROM stock_movements m JOIN ingredients i ON i.id = m.ingredient_id LEFT JOIN branches b ON b.id = m.branch_id LEFT JOIN users u ON u.id = m.created_by
      WHERE ${where.join(" AND ")} ORDER BY m.created_at DESC, m.rowid DESC LIMIT ?`,
    ...params, limit,
  );
  return c.json({ ok: true, items });
});

// ---------- Recipes ----------
inventoryRoutes.get("/api/products/:id/recipe", perm("menu.view", "inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const product = await get<any>(`SELECT id, branch_id, name, price_paise, tax_rate_bps, is_veg FROM products WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!product) fail(404, "Product not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && product.branch_id && product.branch_id !== auth.branchId) fail(403, "This product belongs to another branch", "FORBIDDEN");
  const recipe = await get<any>(`SELECT * FROM recipes WHERE product_id = ? AND tenant_id = ?`, product.id, auth.tenantId);
  const items = recipe
    ? await all<any>(
        `SELECT ri.id, ri.ingredient_id, ri.quantity, i.name, i.unit, i.cost_per_unit_paise,
                ROUND(ri.quantity * i.cost_per_unit_paise) AS line_cost_paise
           FROM recipe_items ri JOIN ingredients i ON i.id = ri.ingredient_id WHERE ri.recipe_id = ? ORDER BY i.name`,
        recipe.id,
      )
    : [];
  const costPaise = items.reduce((s, i) => s + i.line_cost_paise, 0);
  const ingredients = await all(`SELECT id, name, unit, cost_per_unit_paise FROM ingredients WHERE tenant_id = ? AND is_active = 1 ORDER BY name`, auth.tenantId);
  return c.json({
    ok: true, product, recipe: recipe ? { ...recipe, yield_qty: recipe.yield_qty || 1, items } : null,
    ingredients, costing: { costPaise, pricePaise: product.price_paise, marginPaise: product.price_paise - costPaise, marginPercent: product.price_paise > 0 ? Math.round(((product.price_paise - costPaise) / product.price_paise) * 1000) / 10 : 0 },
  });
});

inventoryRoutes.put("/api/products/:id/recipe", perm("inventory.manage", "menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const product = await get<any>(`SELECT * FROM products WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!product) fail(404, "Product not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && product.branch_id && product.branch_id !== auth.branchId) fail(403, "This product belongs to another branch", "FORBIDDEN");
  const body = await c.req.json().catch(() => ({}));
  const yieldQty = reqInt(body, "yieldQty", { min: 1, max: 1000, default: 1 });
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items: { ingredientId: string; quantity: number }[] = [];
  for (const raw of rawItems) {
    const ingredientId = String(raw?.ingredientId ?? "");
    if (!(await get(`SELECT id FROM ingredients WHERE id = ? AND tenant_id = ?`, ingredientId, auth.tenantId))) fail(400, "One of the ingredients no longer exists", "VALIDATION");
    const quantity = Number(raw?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) fail(400, "Each recipe ingredient needs a quantity greater than zero", "VALIDATION");
    items.push({ ingredientId, quantity: round3(quantity) });
  }
  await tx(async () => {
    const existing = await get<any>(`SELECT id FROM recipes WHERE product_id = ? AND tenant_id = ?`, product.id, auth.tenantId);
    let recipeId: string;
    if (existing) {
      recipeId = existing.id;
      await run(`UPDATE recipes SET yield_qty = ?, notes = ?, is_active = 1 WHERE id = ?`, yieldQty, optStr(body, "notes", { max: 300 }), recipeId);
      await run(`DELETE FROM recipe_items WHERE recipe_id = ?`, recipeId);
    } else {
      recipeId = uid();
      await run(`INSERT INTO recipes (id, tenant_id, product_id, yield_qty, notes, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, recipeId, auth.tenantId, product.id, yieldQty, optStr(body, "notes", { max: 300 }), 1, now());
    }
    for (const it of items) await run(`INSERT INTO recipe_items (id, recipe_id, ingredient_id, quantity) VALUES (?,?,?,?)`, uid(), recipeId, it.ingredientId, it.quantity);
  });
  await audit(c, "RECIPE_UPDATED", "product", product.id, { productName: product.name, ingredientCount: items.length, yieldQty });
  return c.json({ ok: true });
});

// ---------- Suppliers ----------
inventoryRoutes.get("/api/suppliers", perm("suppliers.view", "inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const items = await all<any>(
    `SELECT s.*, (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.id) AS order_count,
            (SELECT COALESCE(SUM(po.total_paise),0) FROM purchase_orders po WHERE po.supplier_id = s.id AND po.status != 'CANCELLED') AS spend_paise
       FROM suppliers s WHERE s.tenant_id = ? ORDER BY s.is_active DESC, s.name`,
    auth.tenantId,
  );
  return c.json({ ok: true, items });
});

inventoryRoutes.post("/api/suppliers", perm("suppliers.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 100 });
  const id = uid();
  await run(
    `INSERT INTO suppliers (id, tenant_id, name, contact_person, phone, email, gstin, address, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    id, auth.tenantId, name, optStr(body, "contactPerson", { max: 80 }), optStr(body, "phone", { max: 20 }), optStr(body, "email", { max: 120 }), optStr(body, "gstin", { max: 20 })?.toUpperCase() ?? null, optStr(body, "address", { max: 240 }), 1, now(),
  );
  await audit(c, "SUPPLIER_CREATED", "supplier", id, { name });
  return c.json({ ok: true, id }, 201);
});

inventoryRoutes.put("/api/suppliers/:id", perm("suppliers.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Supplier not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  await run(
    `UPDATE suppliers SET name = ?, contact_person = ?, phone = ?, email = ?, gstin = ?, address = ?, is_active = ? WHERE id = ?`,
    optStr(body, "name", { max: 100 }) ?? row.name, body.contactPerson !== undefined ? optStr(body, "contactPerson", { max: 80 }) : row.contact_person,
    body.phone !== undefined ? optStr(body, "phone", { max: 20 }) : row.phone, body.email !== undefined ? optStr(body, "email", { max: 120 }) : row.email,
    body.gstin !== undefined ? optStr(body, "gstin", { max: 20 })?.toUpperCase() ?? null : row.gstin, body.address !== undefined ? optStr(body, "address", { max: 240 }) : row.address,
    body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id,
  );
  await audit(c, "SUPPLIER_UPDATED", "supplier", id, { name: optStr(body, "name") ?? row.name });
  return c.json({ ok: true });
});

// ---------- Purchase orders & goods receipts ----------
async function poDetail(tenantId: string, id: string) {
  const po = await get<any>(
    `SELECT po.*, s.name AS supplier_name, s.phone AS supplier_phone, b.name AS branch_name, u.name AS created_by_name
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id JOIN branches b ON b.id = po.branch_id LEFT JOIN users u ON u.id = po.created_by
      WHERE po.id = ? AND po.tenant_id = ?`, id, tenantId,
  );
  if (!po) fail(404, "Purchase order not found", "NOT_FOUND");
  const items = await all<any>(
    `SELECT poi.*, i.name AS ingredient_name, i.unit FROM purchase_order_items poi JOIN ingredients i ON i.id = poi.ingredient_id WHERE poi.purchase_order_id = ? ORDER BY i.name`, id,
  );
  const receipts = await all<any>(`SELECT * FROM goods_receipts WHERE purchase_order_id = ? ORDER BY created_at DESC`, id);
  return { ...po, items, receipts };
}

inventoryRoutes.get("/api/purchase-orders", perm("suppliers.view", "inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const items = await all<any>(
    `SELECT po.*, s.name AS supplier_name, b.name AS branch_name,
            (SELECT COUNT(*) FROM purchase_order_items x WHERE x.purchase_order_id = po.id) AS item_count
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id JOIN branches b ON b.id = po.branch_id
      WHERE po.tenant_id = ? AND (? IS NULL OR po.branch_id = ?) ORDER BY po.created_at DESC LIMIT 200`,
    auth.tenantId, branchId, branchId,
  );
  return c.json({ ok: true, items });
});

inventoryRoutes.get("/api/purchase-orders/:id", perm("suppliers.view", "inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const order = await poDetail(auth.tenantId!, c.req.param("id"));
  assertInventoryBranch(auth, order.branch_id, "This purchase order belongs to another branch");
  return c.json({ ok: true, order });
});

inventoryRoutes.post("/api/purchase-orders", perm("suppliers.manage", "inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const branchId = await requireBranch(auth, body.branchId);
  const supplier = await get<any>(`SELECT * FROM suppliers WHERE id = ? AND tenant_id = ?`, String(body.supplierId ?? ""), auth.tenantId);
  if (!supplier) fail(404, "Supplier not found", "NOT_FOUND");
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) fail(400, "Add at least one item to the purchase order", "VALIDATION");
  const items: { ingredientId: string; quantity: number; unitCostPaise: number }[] = [];
  let total = 0;
  for (const raw of rawItems) {
    const ingredientId = String(raw?.ingredientId ?? "");
    const ing = await get<any>(`SELECT id, name, unit FROM ingredients WHERE id = ? AND tenant_id = ?`, ingredientId, auth.tenantId);
    if (!ing) fail(404, "Ingredient not found", "NOT_FOUND");
    const quantity = reqNum(raw, "quantity", { min: 0.001, max: 100_000_000 });
    const unitCost = reqNum(raw, "unitCostPaise", { min: 0, max: 100_000_000 });
    items.push({ ingredientId, quantity: round3(quantity), unitCostPaise: unitCost });
    total += Math.round(quantity * unitCost);
  }
  const id = uid();
  await tx(async () => {
    const poNumber = await nextNumber(auth.tenantId!, "purchase_orders", "po_number", "PO-");
    await run(
      `INSERT INTO purchase_orders (id, tenant_id, branch_id, po_number, supplier_id, status, total_paise, notes, expected_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      id, auth.tenantId, branchId, poNumber, supplier.id, "DRAFT", total, optStr(body, "notes", { max: 300 }), body.expectedAt ? new Date(String(body.expectedAt)).toISOString() : null, auth.user.id, now(),
    );
    for (const it of items) await run(`INSERT INTO purchase_order_items (id, purchase_order_id, ingredient_id, quantity, unit_cost_paise, received_qty) VALUES (?,?,?,?,?,?)`, uid(), id, it.ingredientId, it.quantity, it.unitCostPaise, 0);
  });
  await audit(c, "PURCHASE_ORDER_CREATED", "purchase_order", id, { supplier: supplier.name, totalPaise: total, items: items.length }, branchId);
  return c.json({ ok: true, id, order: await poDetail(auth.tenantId!, id) }, 201);
});

inventoryRoutes.patch("/api/purchase-orders/:id/order", perm("suppliers.manage", "inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const po = await get<any>(`SELECT * FROM purchase_orders WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!po) fail(404, "Purchase order not found", "NOT_FOUND");
  assertInventoryBranch(auth, po.branch_id, "This purchase order belongs to another branch");
  if (po.status !== "DRAFT") fail(409, `Purchase order is already ${po.status}`, "INVALID_STATE");
  await run(`UPDATE purchase_orders SET status = 'ORDERED' WHERE id = ?`, po.id);
  await audit(c, "PURCHASE_ORDER_SENT", "purchase_order", po.id, { poNumber: po.po_number, totalPaise: po.total_paise }, po.branch_id);
  return c.json({ ok: true, order: await poDetail(auth.tenantId!, po.id) });
});

inventoryRoutes.patch("/api/purchase-orders/:id/cancel", perm("suppliers.manage", "inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const po = await get<any>(`SELECT * FROM purchase_orders WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!po) fail(404, "Purchase order not found", "NOT_FOUND");
  assertInventoryBranch(auth, po.branch_id, "This purchase order belongs to another branch");
  if (!["DRAFT", "ORDERED"].includes(po.status)) fail(409, `Purchase order is already ${po.status}`, "INVALID_STATE");
  await run(`UPDATE purchase_orders SET status = 'CANCELLED' WHERE id = ?`, po.id);
  await audit(c, "PURCHASE_ORDER_CANCELLED", "purchase_order", po.id, { poNumber: po.po_number }, po.branch_id);
  return c.json({ ok: true, order: await poDetail(auth.tenantId!, po.id) });
});

inventoryRoutes.post("/api/purchase-orders/:id/receive", perm("suppliers.manage", "inventory.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const po = await get<any>(`SELECT * FROM purchase_orders WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!po) fail(404, "Purchase order not found", "NOT_FOUND");
  assertInventoryBranch(auth, po.branch_id, "This purchase order belongs to another branch");
  const rawReceipts = Array.isArray(body.receipts) ? body.receipts : [];
  const receipts = rawReceipts.map((r: any) => ({
    itemId: String(r.itemId ?? ""),
    quantity: reqNum(r, "quantity", { min: 0.001, max: 100_000_000 }),
    unitCostPaise: r.unitCostPaise !== undefined && r.unitCostPaise !== null && r.unitCostPaise !== "" ? reqNum(r, "unitCostPaise", { min: 0, max: 100_000_000 }) : undefined,
  }));
  const result = await receivePurchaseOrder({
    tenantId: auth.tenantId!, branchId: po.branch_id, purchaseOrderId: po.id, receipts, notes: optStr(body, "notes", { max: 300 }),
    userId: auth.user.id, correlationId: c.get("correlationId"),
  });
  return c.json({ ok: true, ...result, order: await poDetail(auth.tenantId!, po.id) }, 201);
});

inventoryRoutes.get("/api/goods-receipts", perm("suppliers.view", "inventory.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const items = await all<any>(
    `SELECT gr.*, s.name AS supplier_name, b.name AS branch_name, po.po_number FROM goods_receipts gr
       JOIN suppliers s ON s.id = gr.supplier_id JOIN branches b ON b.id = gr.branch_id LEFT JOIN purchase_orders po ON po.id = gr.purchase_order_id
      WHERE gr.tenant_id = ? AND (? IS NULL OR gr.branch_id = ?) ORDER BY gr.created_at DESC LIMIT 100`,
    auth.tenantId, branchId, branchId,
  );
  return c.json({ ok: true, items });
});

export { actorFrom };
export default inventoryRoutes;
