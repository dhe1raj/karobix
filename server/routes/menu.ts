import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { audit } from "../lib/audit";
import { authed, perm, requireBranch, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, now, optStr, reqBool, reqInt, reqStr, safeJson, uid } from "../lib/util";

const menuRoutes = new Hono<AppEnv>();

export async function listMenu(tenantId: string, branchId: string | null) {
  const categories = await all<any>(`SELECT * FROM categories WHERE tenant_id = ? AND is_active = 1 ORDER BY sort_order, name`, tenantId);
  const stations = await all<any>(`SELECT * FROM kitchen_stations WHERE tenant_id = ? AND is_active = 1 ORDER BY sort_order`, tenantId);
  const products = (await all<any>(
    `SELECT p.*, c.name AS category_name, c.sort_order AS category_sort, k.name AS station_name,
            (SELECT COUNT(*) FROM recipes r WHERE r.product_id = p.id AND r.is_active = 1) AS has_recipe
       FROM products p JOIN categories c ON c.id = p.category_id
       LEFT JOIN kitchen_stations k ON k.id = p.station_id
      WHERE p.tenant_id = ? AND c.is_active = 1
      ORDER BY c.sort_order, p.sort_order, p.name`,
    tenantId,
  )).filter((p) => !p.branch_id || !branchId || p.branch_id === branchId);
  const variants = await all<any>(
    `SELECT v.* FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.tenant_id = ? ORDER BY v.price_paise`,
    tenantId,
  );
  const modifiers = await all<any>(
    `SELECT m.* FROM product_modifiers m JOIN products p ON p.id = m.product_id WHERE p.tenant_id = ? ORDER BY m.sort_order`,
    tenantId,
  );
  const vBy = new Map<string, any[]>();
  for (const v of variants) {
    if (!vBy.has(v.product_id)) vBy.set(v.product_id, []);
    vBy.get(v.product_id)!.push({ ...v, is_default: !!v.is_default, is_available: !!v.is_available });
  }
  const mBy = new Map<string, any[]>();
  for (const m of modifiers) {
    if (!mBy.has(m.product_id)) mBy.set(m.product_id, []);
    mBy.get(m.product_id)!.push(m);
  }
  const list = products.map((p) => ({
    ...p,
    is_veg: !!p.is_veg,
    is_available: !!p.is_available,
    has_recipe: p.has_recipe > 0,
    variants: vBy.get(p.id) ?? [],
    modifiers: mBy.get(p.id) ?? [],
  }));
  return { categories, stations, products: list };
}

menuRoutes.get("/api/menu", perm("menu.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  return c.json({ ok: true, ...await listMenu(auth.tenantId!, branchId) });
});

menuRoutes.get("/api/menu/bootstrap", perm("go.access", "tables.view", "kitchen.access"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await requireBranch(auth, c.req.query("branchId"));
  const branch = await get<any>(`SELECT id, name, code, gstin, address, city, phone, open_time, close_time FROM branches WHERE id = ? AND tenant_id = ?`, branchId, auth.tenantId);
  const profile = await get<any>(`SELECT trade_name, legal_name, currency_symbol, gstin, tax_inclusive, service_charge_enabled, service_charge_bps, loyalty_enabled FROM business_profiles WHERE tenant_id = ?`, auth.tenantId);
  if (profile) profile.tax_inclusive = !!profile.tax_inclusive;
  return c.json({ ok: true, branch, profile, ...await listMenu(auth.tenantId!, branchId), taxComponents: await all(`SELECT * FROM tax_components WHERE tenant_id = ? AND is_active = 1 ORDER BY rate_bps`, auth.tenantId) });
});

// ---------- Categories ----------
menuRoutes.post("/api/categories", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 60 });
  if (await get(`SELECT id FROM categories WHERE tenant_id = ? AND lower(name) = lower(?)`, auth.tenantId, name)) fail(409, "A category with this name already exists", "DUPLICATE");
  const id = uid();
  await run(`INSERT INTO categories (id, tenant_id, name, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?)`, id, auth.tenantId, name, reqInt(body, "sortOrder", { min: 0, max: 999, default: 0 }), 1, now());
  await audit(c, "CATEGORY_CREATED", "category", id, { name });
  return c.json({ ok: true, id }, 201);
});

menuRoutes.put("/api/categories/:id", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM categories WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Category not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  const name = optStr(body, "name", { max: 60 }) ?? row.name;
  if (await get(`SELECT id FROM categories WHERE tenant_id = ? AND lower(name) = lower(?) AND id != ?`, auth.tenantId, name, id)) fail(409, "A category with this name already exists", "DUPLICATE");
  await run(`UPDATE categories SET name = ?, sort_order = ?, is_active = ? WHERE id = ?`, name, reqInt(body, "sortOrder", { min: 0, max: 999, default: row.sort_order }), body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id);
  await audit(c, "CATEGORY_UPDATED", "category", id, { name });
  return c.json({ ok: true });
});

menuRoutes.delete("/api/categories/:id", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM categories WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Category not found", "NOT_FOUND");
  const count = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM products WHERE category_id = ?`, id))!.c;
  if (count > 0) fail(409, `Move or delete the ${count} products in this category first`, "CATEGORY_IN_USE");
  await run(`DELETE FROM categories WHERE id = ?`, id);
  await audit(c, "CATEGORY_DELETED", "category", id, { name: row.name });
  return c.json({ ok: true });
});

// ---------- Products ----------
function validateVariants(raw: any): { name: string; pricePaise: number }[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) fail(400, "variants must be a list", "VALIDATION");
  return raw.map((v: any) => {
    const name = reqStr(v, "name", { max: 40 });
    const pricePaise = reqInt(v, "pricePaise", { min: 0, max: 10_000_000 });
    return { name, pricePaise };
  });
}
function validateModifiers(raw: any): { name: string; pricePaise: number; groupName: string }[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) fail(400, "modifiers must be a list", "VALIDATION");
  return raw.map((m: any) => ({
    name: reqStr(m, "name", { max: 60 }),
    pricePaise: reqInt(m, "pricePaise", { min: 0, max: 10_000_000 }),
    groupName: optStr(m, "groupName", { max: 40 }) ?? "Add-ons",
  }));
}

menuRoutes.post("/api/products", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { min: 2, max: 100 });
  const categoryId = reqStr(body, "categoryId");
  if (!(await get(`SELECT id FROM categories WHERE id = ? AND tenant_id = ?`, categoryId, auth.tenantId))) fail(404, "Category not found", "NOT_FOUND");
  const stationId = optStr(body, "stationId");
  if (stationId && !(await get(`SELECT id FROM kitchen_stations WHERE id = ? AND tenant_id = ?`, stationId, auth.tenantId))) fail(404, "Kitchen station not found", "NOT_FOUND");
  const pricePaise = reqInt(body, "pricePaise", { min: 0, max: 10_000_000 });
  const taxRateBps = reqInt(body, "taxRateBps", { min: 0, max: 5000, default: 500 });
  let branchId = optStr(body, "branchId");
  if (auth.roleScope === "branch") {
    if (!auth.branchId) fail(403, "No branch is assigned to your role", "NO_BRANCH");
    if (branchId && branchId !== auth.branchId) fail(403, "This branch is not available to your role", "FORBIDDEN");
    branchId = auth.branchId;
  } else if (branchId && !(await get(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, branchId, auth.tenantId))) fail(404, "Branch not found", "NOT_FOUND");
  const variants = validateVariants(body.variants);
  const modifiers = validateModifiers(body.modifiers);
  const id = uid();
  const ts = now();
  await tx(async () => {
    await run(
      `INSERT INTO products (id, tenant_id, branch_id, category_id, station_id, name, sku, hsn, description, price_paise, tax_rate_bps, is_veg, is_available, image_url, color, sort_order, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, auth.tenantId, branchId, categoryId, stationId, name, optStr(body, "sku", { max: 40 }), optStr(body, "hsn", { max: 16 }), optStr(body, "description", { max: 400 }), pricePaise, taxRateBps,
      reqBool(body.isVeg) ? 1 : 0, body.isAvailable === undefined ? 1 : reqBool(body.isAvailable) ? 1 : 0, optStr(body, "imageUrl", { max: 500 }), optStr(body, "color", { max: 20 }) ?? "#0f766e",
      reqInt(body, "sortOrder", { min: 0, max: 9999, default: 0 }), ts, ts,
    );
    if (stationId) await run(`INSERT INTO product_station_mappings (product_id, station_id) VALUES (?,?)`, id, stationId);
    for (const v of variants) await run(`INSERT INTO product_variants (id, product_id, name, price_paise, is_default, is_available) VALUES (?,?,?,?,?,?)`, uid(), id, v.name, v.pricePaise, v.pricePaise === pricePaise ? 1 : 0, 1);
    for (const [i, m] of modifiers.entries()) await run(`INSERT INTO product_modifiers (id, product_id, group_name, name, price_paise, sort_order) VALUES (?,?,?,?,?,?)`, uid(), id, m.groupName, m.name, m.pricePaise, i + 1);
    await run(`INSERT INTO menu_price_history (id, tenant_id, product_id, old_price_paise, new_price_paise, changed_by, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), auth.tenantId, id, null, pricePaise, auth.user.id, ts);
  });
  await audit(c, "PRODUCT_CREATED", "product", id, { name, pricePaise, categoryId, stationId }, branchId);
  return c.json({ ok: true, id }, 201);
});

menuRoutes.put("/api/products/:id", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM products WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Product not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id && row.branch_id !== auth.branchId) fail(403, "This product belongs to another branch", "FORBIDDEN");
  const body = await c.req.json().catch(() => ({}));
  const name = optStr(body, "name", { max: 100 }) ?? row.name;
  const categoryId = optStr(body, "categoryId") ?? row.category_id;
  if (!(await get(`SELECT id FROM categories WHERE id = ? AND tenant_id = ?`, categoryId, auth.tenantId))) fail(404, "Category not found", "NOT_FOUND");
  const stationId = body.stationId !== undefined ? optStr(body, "stationId") : row.station_id;
  if (stationId && !(await get(`SELECT id FROM kitchen_stations WHERE id = ? AND tenant_id = ?`, stationId, auth.tenantId))) fail(404, "Kitchen station not found", "NOT_FOUND");
  const pricePaise = reqInt(body, "pricePaise", { min: 0, max: 10_000_000, default: row.price_paise });
  const taxRateBps = reqInt(body, "taxRateBps", { min: 0, max: 5000, default: row.tax_rate_bps });
  const ts = now();
  const priceChanged = pricePaise !== row.price_paise;
  await tx(async () => {
    await run(
      `UPDATE products SET category_id = ?, station_id = ?, name = ?, sku = ?, hsn = ?, description = ?, price_paise = ?, tax_rate_bps = ?, is_veg = ?, is_available = ?, image_url = ?, color = ?, sort_order = ?, updated_at = ? WHERE id = ?`,
      categoryId, stationId, name, body.sku !== undefined ? optStr(body, "sku", { max: 40 }) : row.sku, body.hsn !== undefined ? optStr(body, "hsn", { max: 16 }) : row.hsn, body.description !== undefined ? optStr(body, "description", { max: 400 }) : row.description,
      pricePaise, taxRateBps, body.isVeg !== undefined ? (reqBool(body.isVeg) ? 1 : 0) : row.is_veg, body.isAvailable !== undefined ? (reqBool(body.isAvailable) ? 1 : 0) : row.is_available,
      body.imageUrl !== undefined ? optStr(body, "imageUrl", { max: 500 }) : row.image_url, optStr(body, "color", { max: 20 }) ?? row.color,
      reqInt(body, "sortOrder", { min: 0, max: 9999, default: row.sort_order }), ts, id,
    );
    if (body.variants !== undefined) {
      const variants = validateVariants(body.variants);
      await run(`DELETE FROM product_variants WHERE product_id = ?`, id);
      for (const v of variants) await run(`INSERT INTO product_variants (id, product_id, name, price_paise, is_default, is_available) VALUES (?,?,?,?,?,?)`, uid(), id, v.name, v.pricePaise, v.pricePaise === pricePaise ? 1 : 0, 1);
    }
    if (body.modifiers !== undefined) {
      const modifiers = validateModifiers(body.modifiers);
      await run(`DELETE FROM product_modifiers WHERE product_id = ?`, id);
      for (const [i, m] of modifiers.entries()) await run(`INSERT INTO product_modifiers (id, product_id, group_name, name, price_paise, sort_order) VALUES (?,?,?,?,?,?)`, uid(), id, m.groupName, m.name, m.pricePaise, i + 1);
    }
    if (body.stationId !== undefined) {
      await run(`DELETE FROM product_station_mappings WHERE product_id = ?`, id);
      if (stationId) await run(`INSERT INTO product_station_mappings (product_id, station_id) VALUES (?,?)`, id, stationId);
    }
    if (priceChanged) {
      await run(`INSERT INTO menu_price_history (id, tenant_id, product_id, old_price_paise, new_price_paise, changed_by, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), auth.tenantId, id, row.price_paise, pricePaise, auth.user.id, ts);
    }
  });
  if (priceChanged) await audit(c, "MENU_PRICE_CHANGED", "product", id, { name, oldPricePaise: row.price_paise, newPricePaise: pricePaise }, row.branch_id);
  await audit(c, "PRODUCT_UPDATED", "product", id, { name, pricePaise, taxRateBps, isAvailable: body.isAvailable !== undefined ? reqBool(body.isAvailable) : !!row.is_available }, row.branch_id);
  return c.json({ ok: true });
});

menuRoutes.patch("/api/products/:id/availability", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM products WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Product not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id && row.branch_id !== auth.branchId) fail(403, "This product belongs to another branch", "FORBIDDEN");
  const body = await c.req.json().catch(() => ({}));
  const available = reqBool(body.isAvailable);
  await run(`UPDATE products SET is_available = ?, updated_at = ? WHERE id = ?`, available ? 1 : 0, now(), id);
  await audit(c, "MENU_AVAILABILITY_CHANGED", "product", id, { name: row.name, isAvailable: available }, row.branch_id);
  return c.json({ ok: true, isAvailable: available });
});

menuRoutes.delete("/api/products/:id", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM products WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Product not found", "NOT_FOUND");
  if (auth.roleScope === "branch" && row.branch_id && row.branch_id !== auth.branchId) fail(403, "This product belongs to another branch", "FORBIDDEN");
  const used =
    (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM order_items WHERE product_id = ?`, id))!.c +
    (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM invoice_items WHERE product_id = ?`, id))!.c;
  if (used > 0) fail(409, "This product appears on past orders. Mark it unavailable instead of deleting it.", "PRODUCT_IN_USE");
  await tx(async () => {
    await run(`DELETE FROM product_variants WHERE product_id = ?`, id);
    await run(`DELETE FROM product_modifiers WHERE product_id = ?`, id);
    await run(`DELETE FROM product_station_mappings WHERE product_id = ?`, id);
    const recipe = await get<any>(`SELECT id FROM recipes WHERE product_id = ?`, id);
    if (recipe) {
      await run(`DELETE FROM recipe_items WHERE recipe_id = ?`, recipe.id);
      await run(`DELETE FROM recipes WHERE id = ?`, recipe.id);
    }
    await run(`DELETE FROM products WHERE id = ?`, id);
  });
  await audit(c, "PRODUCT_DELETED", "product", id, { name: row.name }, row.branch_id);
  return c.json({ ok: true });
});

// ---------- Kitchen stations ----------
menuRoutes.get("/api/stations", perm("menu.view", "kot.view"), async (c) => {
  const auth = c.get("auth")!;
  return c.json({ ok: true, items: await all(`SELECT * FROM kitchen_stations WHERE tenant_id = ? ORDER BY sort_order`, auth.tenantId) });
});

menuRoutes.post("/api/stations", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const body = await c.req.json().catch(() => ({}));
  const name = reqStr(body, "name", { max: 60 });
  const code = (optStr(body, "code", { max: 12 }) ?? name.slice(0, 3)).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!code) fail(400, "Enter a station code", "VALIDATION");
  if (await get(`SELECT id FROM kitchen_stations WHERE tenant_id = ? AND code = ?`, auth.tenantId, code)) fail(409, "A station with this code already exists", "DUPLICATE");
  const id = uid();
  await run(`INSERT INTO kitchen_stations (id, tenant_id, name, code, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, id, auth.tenantId, name, code, reqInt(body, "sortOrder", { min: 0, max: 99, default: 10 }), 1, now());
  await audit(c, "STATION_CREATED", "kitchen_station", id, { name, code });
  return c.json({ ok: true, id }, 201);
});

menuRoutes.put("/api/stations/:id", perm("menu.manage"), async (c) => {
  const auth = c.get("auth")!;
  const id = c.req.param("id");
  const row = await get<any>(`SELECT * FROM kitchen_stations WHERE id = ? AND tenant_id = ?`, id, auth.tenantId);
  if (!row) fail(404, "Station not found", "NOT_FOUND");
  const body = await c.req.json().catch(() => ({}));
  await run(`UPDATE kitchen_stations SET name = ?, sort_order = ?, is_active = ? WHERE id = ?`, optStr(body, "name", { max: 60 }) ?? row.name, reqInt(body, "sortOrder", { min: 0, max: 99, default: row.sort_order }), body.isActive !== undefined ? (reqBool(body.isActive) ? 1 : 0) : row.is_active, id);
  await audit(c, "STATION_UPDATED", "kitchen_station", id, { name: optStr(body, "name") ?? row.name });
  return c.json({ ok: true });
});

export { authed, safeJson };
export default menuRoutes;
