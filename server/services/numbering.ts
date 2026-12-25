import { get } from "../db";

/** Generate the next sequential document number for a tenant, e.g. INV-HYD-000001. */
export async function nextNumber(tenantId: string, table: string, column: string, prefix: string): Promise<string> {
  if (!/^[a-z_]+$/.test(table) || !/^[a-z_]+$/.test(column)) throw new Error("Invalid numbering target");
  const last = await get<{ v: string }>(
    `SELECT ${column} AS v FROM ${table} WHERE tenant_id = ? AND ${column} LIKE ? ORDER BY length(${column}) DESC, ${column} DESC LIMIT 1`,
    tenantId,
    `${prefix}%`,
  );
  let n = 1;
  if (last) {
    const m = /(\d+)$/.exec(last.v.slice(prefix.length));
    if (m) n = Number(m[1]) + 1;
  }
  return `${prefix}${String(n).padStart(5, "0")}`;
}
