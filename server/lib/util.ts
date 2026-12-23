// Shared utility helpers: ids, money arithmetic, dates, validation.
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function fail(status: number, message: string, code?: string, details?: unknown): never {
  throw new HttpError(status, message, code, details);
}

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

/** Rupees (number or numeric string) -> integer paise. */
export function toPaise(v: number | string): number {
  const n = typeof v === "string" ? Number(v) : v;
  if (!Number.isFinite(n)) throw new HttpError(400, "Invalid amount");
  return Math.round(n * 100);
}

/** Basis points of an integer paise amount (500 bps = 5%), rounded half up. */
export function bpsOf(amountPaise: number, bps: number): number {
  return Math.round((amountPaise * bps) / 10000);
}

export function formatINR(paiseVal: number): string {
  const sign = paiseVal < 0 ? "-" : "";
  const abs = Math.abs(paiseVal);
  const rupees = Math.floor(abs / 100);
  const p = abs % 100;
  return `${sign}₹${rupees.toLocaleString("en-IN")}.${String(p).padStart(2, "0")}`;
}

export function roundToRupee(paiseVal: number): number {
  return Math.round(paiseVal / 100) * 100;
}

// ---------- IST date helpers (all timestamps are stored as UTC ISO strings) ----------
const IST_OFFSET_MS = 330 * 60 * 1000;

export function istDate(d: Date | string = new Date()): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** UTC ISO instant for 00:00 IST on a YYYY-MM-DD date. */
export function istDayStart(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00+05:30`).toISOString();
}

export function istDayEnd(dateStr: string): string {
  return new Date(`${dateStr}T23:59:59.999+05:30`).toISOString();
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing dateStr. */
export function weekStart(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export function istNowParts(): { date: string; time: string } {
  const iso = new Date(Date.now() + IST_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

// ---------- validation helpers ----------
type ReqOpts = { min?: number; max?: number; optional?: boolean; trim?: boolean };

export function reqStr(body: any, field: string, opts: ReqOpts = {}): string {
  const raw = body?.[field];
  if (raw === undefined || raw === null || raw === "") {
    if (opts.optional) return "";
    fail(400, `${field} is required`, "VALIDATION");
  }
  if (typeof raw !== "string" && typeof raw !== "number") fail(400, `${field} must be text`, "VALIDATION");
  const s = String(raw).trim();
  const min = opts.min ?? (opts.optional ? 0 : 1);
  if (s.length < min) fail(400, `${field} is required`, "VALIDATION");
  if (opts.max && s.length > opts.max) fail(400, `${field} is too long`, "VALIDATION");
  return s;
}

export function optStr(body: any, field: string, opts: ReqOpts = {}): string | null {
  const v = body?.[field];
  if (v === undefined || v === null || v === "") return null;
  const s = String(v).trim();
  if (!s) return null;
  if (opts.max && s.length > opts.max) fail(400, `${field} is too long`, "VALIDATION");
  return s;
}

export function reqInt(body: any, field: string, opts: { min?: number; max?: number; optional?: boolean; default?: number } = {}): number {
  const raw = body?.[field];
  if (raw === undefined || raw === null || raw === "") {
    if (opts.default !== undefined) return opts.default;
    if (opts.optional) return 0;
    fail(400, `${field} is required`, "VALIDATION");
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n)) fail(400, `${field} must be a whole number`, "VALIDATION");
  if (opts.min !== undefined && n < opts.min) fail(400, `${field} must be at least ${opts.min}`, "VALIDATION");
  if (opts.max !== undefined && n > opts.max) fail(400, `${field} must be at most ${opts.max}`, "VALIDATION");
  return n;
}

export function reqNum(body: any, field: string, opts: { min?: number; max?: number } = {}): number {
  const raw = body?.[field];
  const n = Number(raw);
  if (raw === undefined || raw === null || raw === "" || !Number.isFinite(n)) fail(400, `${field} must be a number`, "VALIDATION");
  if (opts.min !== undefined && n < opts.min) fail(400, `${field} must be at least ${opts.min}`, "VALIDATION");
  if (opts.max !== undefined && n > opts.max) fail(400, `${field} must be at most ${opts.max}`, "VALIDATION");
  return n;
}

export function reqBool(v: unknown): boolean {
  return v === true || v === 1 || v === "1" || v === "true";
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function isValidGstin(s: string): boolean {
  return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s);
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function safeJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(",")];
  for (const r of rows) lines.push(headers.map((h) => csvEscape(r[h])).join(","));
  return lines.join("\n");
}
