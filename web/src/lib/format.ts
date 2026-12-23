const TZ = "Asia/Kolkata";

/** Format integer paise as Indian rupees, e.g. 71400 -> ₹714.00 */
export function inr(paise?: number | null): string {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) return "—";
  const n = Number(paise);
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n) / 100;
  return `${sign}₹${abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Compact rupees for chart labels and dense cards. */
export function inrCompact(paise?: number | null): string {
  if (paise === null || paise === undefined) return "—";
  const r = Number(paise) / 100;
  if (Math.abs(r) >= 10000000) return `₹${(r / 10000000).toFixed(2)} Cr`;
  if (Math.abs(r) >= 100000) return `₹${(r / 100000).toFixed(2)} L`;
  if (Math.abs(r) >= 10000) return `₹${(r / 1000).toFixed(1)}k`;
  return `₹${r.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

/** Rupee input string/number -> integer paise. Returns NaN when invalid. */
export function rupeesToPaise(v: string | number): number {
  const n = typeof v === "number" ? v : Number(String(v).replace(/[^0-9.\-]/g, ""));
  if (!Number.isFinite(n)) return NaN;
  return Math.round(n * 100);
}

export function paiseToRupeeString(paise?: number | null): string {
  if (paise === null || paise === undefined) return "";
  return (Number(paise) / 100).toFixed(2).replace(/\.00$/, "");
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  // Date-only strings (YYYY-MM-DD) are already IST calendar dates.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const d = new Date(`${iso}T00:00:00+05:30`);
    return d.toLocaleDateString("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
}

export function fmtDateShort(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00+05:30`) : new Date(dateStr);
  return d.toLocaleDateString("en-IN", { timeZone: TZ, day: "2-digit", month: "short" });
}

export function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: true });
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 45000) return "just now";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function elapsedMmSs(iso: string, nowMs: number = Date.now()): string {
  const diff = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  const m = Math.floor(diff / 60);
  const s = diff % 60;
  if (m >= 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function elapsedMins(iso?: string | null): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(): string {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}

export function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function relativeQueueTime(iso?: string | null): string {
  if (!iso) return "";
  return fmtTime(iso);
}

/** Human label for a status value. */
export function humanize(s?: string | null): string {
  if (!s) return "—";
  return String(s)
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Convert tax rate basis points to a display percentage. */
export function bpsLabel(bps?: number | null): string {
  const n = Number(bps ?? 0) / 100;
  return `${Number.isInteger(n) ? n : n.toFixed(2)}%`;
}

export function initials(name?: string | null): string {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function hourLabel(hour: number): string {
  if (hour === 0) return "12a";
  if (hour === 12) return "12p";
  return hour < 12 ? `${hour}a` : `${hour - 12}p`;
}
