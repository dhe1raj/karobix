/**
 * KAROBIX QA test-data register (read-only).
 *
 * Usage: bun run scripts/qa-data-register.ts [--out tmp/qa-data-register.json]
 *
 * Classifies live tenants and records as original demo/development data vs QA/smoke/acceptance test data.
 * Does not delete or modify any record. Never prints credentials.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import postgres from "postgres";

const root = process.cwd();
const dbUrl = (process.env.DATABASE_URL ?? "").trim();
if (!dbUrl) throw new Error("DATABASE_URL is missing");
const outIdx = process.argv.indexOf("--out");
const outPath = resolve(root, outIdx >= 0 ? process.argv[outIdx + 1] : "tmp/qa-data-register.json");

const sql = postgres(dbUrl, { max: 2, prepare: false, connect_timeout: 20, idle_timeout: 10, ssl: "require" });

const ACCEPTANCE_TENANT_ID = "6f4a2440-9fc3-4d9c-bf12-dbd7ee5f23f7";
const KNOWN_QA_PATTERNS = [/^PG (Other )?Kitchen$/i, /^Go Live Smoke Restaurant$/i, /^Acceptance Kitchen /i];
const KEY_TABLES = [
  "branches", "employees", "orders", "invoices", "payments", "refunds", "credit_notes", "expenses",
  "documents", "import_jobs", "purchase_orders", "goods_receipts", "products", "categories", "tables",
  "customers", "suppliers", "ingredients", "stock_movements", "loyalty_transactions", "audit_logs",
];

function classify(t: any) {
  if (t.slug === "demo-restaurant") return { group: "ORIGINAL_DEMO_DEVELOPMENT", reason: "Original demo restaurant tenant (created 2026-12-22, present in the 2,938-row migrated baseline)." };
  if (t.slug === "karobix-platform" || String(t.id) === "tenant_karobix_platform") return { group: "ORIGINAL_SYSTEM_PLATFORM", reason: "KAROBIX Implementation Team/system tenant present in the migrated baseline; used for Implementation Specialist role. Not restaurant QA data." };
  if (/^Acceptance Kitchen /i.test(t.name) || String(t.id) === ACCEPTANCE_TENANT_ID) return { group: "QA_POST_SUPABASE_ACCEPTANCE", reason: "Created in the final post-Supabase acceptance test (2026-12-24) via real browser registration and onboarding." };
  if (/^Go Live Smoke Restaurant$/i.test(t.name)) return { group: "QA_PRIOR_GO_LIVE_SMOKE", reason: "Smoke-test tenant created during go-live verification on 2026-12-24." };
  if (/^PG (Other )?Kitchen$/i.test(t.name)) return { group: "QA_PRIOR_INTEGRATION_TEST", reason: "Integration/migration test tenant created during Supabase PostgreSQL testing on 2026-12-24." };
  if (KNOWN_QA_PATTERNS.some((r) => r.test(t.name))) return { group: "QA_OTHER", reason: "Name matches known QA/smoke pattern." };
  return { group: "UNCLASSIFIED_REVIEW", reason: "Not matched by classification rules; review manually." };
}

try {
  const tablesWithTenant = (await sql.unsafe(`SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='tenant_id' ORDER BY table_name`)).map((r: any) => r.table_name);
  const baseTables = (await sql.unsafe(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`)).map((r: any) => r.table_name);
  const globalTables = baseTables.filter((t: string) => !tablesWithTenant.includes(t));

  const tenantRows = await sql.unsafe(`SELECT id, name, slug, status, is_demo, created_at FROM tenants ORDER BY created_at, name`);
  const tenants: any[] = [];
  let totalLiveRows = 0;
  for (const t of tenantRows) {
    const counts: Record<string, number> = {};
    let tenantScopedTotal = 0;
    for (const table of tablesWithTenant) {
      const r = await sql.unsafe(`SELECT count(*)::int AS c FROM public."${table}" WHERE tenant_id = $1`, [t.id]);
      const c = Number(r[0]?.c ?? 0);
      if (c > 0) counts[table] = c;
      tenantScopedTotal += c;
    }
    const cls = classify(t);
    tenants.push({
      id: t.id, name: t.name, slug: t.slug, status: t.status, isDemo: !!Number(t.is_demo ?? 0), createdAt: t.created_at,
      classification: cls.group, reason: cls.reason, tenantScopedRows: tenantScopedTotal, tableCounts: counts,
    });
  }
  for (const t of tenants) totalLiveRows += t.tenantScopedRows;

  const globalCounts: Record<string, number> = {};
  let globalTotalRows = 0;
  for (const table of globalTables) {
    const r = await sql.unsafe(`SELECT count(*)::int AS c FROM public."${table}"`);
    const c = Number(r[0]?.c ?? 0);
    globalCounts[table] = c;
    globalTotalRows += c;
  }
  const liveRowTotal = totalLiveRows + globalTotalRows;

  // Latest backup manifest for total rows comparison.
  let backupSummary: any = null;
  try {
    const backupRoot = join(root, "backup");
    const dirs = readdirSync(backupRoot).filter((d) => d.startsWith("supabase-logical-")).sort();
    if (dirs.length) {
      const m = JSON.parse(readFileSync(join(backupRoot, dirs[dirs.length - 1], "manifest.json"), "utf8"));
      backupSummary = { dir: dirs[dirs.length - 1], totalRows: m.counts.totalRows, publicBaseTables: m.counts.publicBaseTables };
    }
  } catch {}

  // Detailed Acceptance Kitchen records.
  const acc: Record<string, any[]> = {};
  for (const [key, query] of Object.entries({
    employees: `SELECT id, code, name, role_title, email, phone, user_id, is_active, created_at FROM employees WHERE tenant_id = $1 ORDER BY code`,
    branches: `SELECT id, name, code, created_at FROM branches WHERE tenant_id = $1 ORDER BY created_at`,
    categories: `SELECT id, name, created_at FROM categories WHERE tenant_id = $1 ORDER BY created_at`,
    products: `SELECT id, name, price_paise, category_id, is_available, created_at FROM products WHERE tenant_id = $1 ORDER BY created_at`,
    tables: `SELECT id, table_number, capacity, is_active, area_id, created_at FROM tables WHERE tenant_id = $1 ORDER BY table_number`,
    dining_areas: `SELECT id, name FROM dining_areas WHERE tenant_id = $1 ORDER BY name`,
    ingredients: `SELECT id, name, unit, cost_per_unit_paise, reorder_level, is_active FROM ingredients WHERE tenant_id = $1 ORDER BY name`,
    suppliers: `SELECT id, name, phone, created_at FROM suppliers WHERE tenant_id = $1 ORDER BY created_at`,
    customers: `SELECT id, name, phone, email, loyalty_points, total_spend_paise, visit_count, marketing_consent, created_at FROM customers WHERE tenant_id = $1 ORDER BY created_at`,
    orders: `SELECT id, order_number, order_type, status, table_id, customer_id, total_paise, round_count, created_at FROM orders WHERE tenant_id = $1 ORDER BY order_number`,
    invoices: `SELECT id, invoice_number, order_id, status, total_paise, paid_paise, refunded_paise, created_at FROM invoices WHERE tenant_id = $1 ORDER BY invoice_number`,
    payments: `SELECT id, payment_number, invoice_id, method, mode, amount_paise, status, created_at FROM payments WHERE tenant_id = $1 ORDER BY payment_number`,
    refunds: `SELECT id, refund_number, payment_id, invoice_id, amount_paise, status, reason, approved_by, created_at FROM refunds WHERE tenant_id = $1 ORDER BY refund_number`,
    credit_notes: `SELECT id, note_number, invoice_id, amount_paise, kind, reason, created_at FROM credit_notes WHERE tenant_id = $1 ORDER BY note_number`,
    purchase_orders: `SELECT id, po_number, supplier_id, status, total_paise, created_at FROM purchase_orders WHERE tenant_id = $1 ORDER BY po_number`,
    goods_receipts: `SELECT id, grn_number, purchase_order_id, supplier_id, total_paise, received_by, created_at FROM goods_receipts WHERE tenant_id = $1 ORDER BY grn_number`,
    expenses: `SELECT id, category, description, vendor, amount_paise, payment_method, created_at FROM expenses WHERE tenant_id = $1 ORDER BY created_at`,
    import_jobs: `SELECT id, import_type, status, source_type, file_name, engine, summary_json, approved_at, created_at FROM import_jobs WHERE tenant_id = $1 ORDER BY created_at`,
    import_rows: `SELECT id, job_id, row_number, status, confidence, data_json, warnings_json, target_id, created_at FROM import_rows WHERE tenant_id = $1 ORDER BY created_at`,
    documents: `SELECT id, title, category, original_name, stored_name, size_bytes, sha256, source, storage_provider, storage_bucket, storage_path, created_at FROM documents WHERE tenant_id = $1 ORDER BY created_at`,
    document_access_logs: `SELECT id, document_id, user_name, action, created_at FROM document_access_logs WHERE tenant_id = $1 ORDER BY created_at`,
    employee_invitations: `SELECT id, employee_id, email, status, expires_at, accepted_at, created_at FROM employee_invitations WHERE tenant_id = $1 ORDER BY created_at`,
    stock_movements: `SELECT id, ingredient_id, movement_type, quantity_delta, balance_after, reason, reference_type, reference_id, created_at FROM stock_movements WHERE tenant_id = $1 ORDER BY created_at`,
    kitchen_tickets: `SELECT id, ticket_number, order_id, station_id, status, created_at FROM kitchen_tickets WHERE tenant_id = $1 ORDER BY ticket_number`,
    loyalty_transactions: `SELECT id, customer_id, invoice_id, points_delta, type, note, created_at FROM loyalty_transactions WHERE tenant_id = $1 ORDER BY created_at`,
  })) {
    try {
      acc[key] = await sql.unsafe(query, [ACCEPTANCE_TENANT_ID]);
    } catch (e) {
      acc[key] = [{ error: e instanceof Error ? e.message : String(e) }];
    }
  }

  // Original demo baseline vs QA tenant totals.
  const groups: Record<string, { tenants: number; tenantScopedRows: number; names: string[] }> = {};
  for (const t of tenants) {
    const g = (groups[t.classification] ??= { tenants: 0, tenantScopedRows: 0, names: [] });
    g.tenants++; g.tenantScopedRows += t.tenantScopedRows; g.names.push(t.name);
  }

  const register = {
    generatedAt: new Date().toISOString(),
    mode: "read-only QA data register",
    deletesPerformed: false,
    liveRowTotals: { tenantScopedRows: totalLiveRows, globalRows: globalTotalRows, totalRows: liveRowTotal, baselineMigratedRows: 2938, backupManifest: backupSummary },
    classificationSummary: groups,
    tenants,
    globalTables: { counts: globalCounts, note: "Global tables have no tenant_id. Rows include baseline roles/permissions/help content plus accounts, sessions and login history created for QA and smoke-test staff." },
    acceptanceKitchen: { tenantId: ACCEPTANCE_TENANT_ID, name: "Acceptance Kitchen 20261224A", records: acc },
    conclusions: [
      "Original demo/development data: Demo Restaurant (slug demo-restaurant) plus global baseline/help/roles data and KAROBIX Implementation Team baseline tenant.",
      "QA/test data: Acceptance Kitchen 20261224A (final acceptance fixture tenant), two Go Live Smoke Restaurant tenants, and twelve PG Kitchen/PG Other Kitchen integration-test tenants.",
      "No records were deleted or modified by this register. Cleanup requires owner approval and a separate script/transaction.",
    ],
  };
  writeFileSync(outPath, JSON.stringify(register, null, 2));
  console.log(JSON.stringify({
    out: outPath.replace(root, "").replace(/\\/g, "/"),
    liveRowTotals: register.liveRowTotals,
    classificationSummary: groups,
    acceptanceCounts: Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.length])),
    unclassified: tenants.filter((t) => t.classification === "UNCLASSIFIED_REVIEW").map((t) => t.name),
  }, null, 2));
} catch (e) {
  const msg = (e instanceof Error ? e.message : String(e)).replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[redacted]");
  console.error("QA_REGISTER_FAILED: " + msg);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
