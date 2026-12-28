/**
 * Thermal receipt and kitchen order ticket (KOT) layout for 58mm and 80mm rolls.
 *
 * Pure text layout so it can be previewed in the browser, printed through the browser print dialog
 * and unit-tested for width, wrapping and alignment. Direct ESC/POS transport (USB/Bluetooth/LAN)
 * needs a local print bridge and is not implemented here.
 */

export type PaperWidth = 58 | 80;

/** Characters per line at the default 12-dot thermal font. */
export const PAPER_COLUMNS: Record<PaperWidth, number> = { 58: 32, 80: 42 };

const TZ = "Asia/Kolkata";

export function thermalCols(width: PaperWidth | number): number {
  return Number(width) === 58 ? PAPER_COLUMNS[58] : PAPER_COLUMNS[80];
}

/** Indian rupees with paise, e.g. paise 71400 -> "₹714.00". */
export function thermalInr(paise?: number | null): string {
  const n = Number(paise ?? 0);
  if (!Number.isFinite(n)) return "₹0.00";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(Math.round(n)) / 100;
  return `${sign}₹${abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function thermalDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", { timeZone: TZ, day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function thermalTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleTimeString("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: true });
}

function displayWidth(text: string): number {
  // Count characters for layout; thermal fallback fonts use one cell per character.
  return Array.from(text).length;
}

function sliceChars(text: string, start: number, end: number): string {
  return Array.from(text).slice(start, end).join("");
}

/** Center a single line. Truncates only when it cannot wrap (never used for item names). */
export function tCenter(text: string, cols: number): string {
  const value = String(text ?? "");
  const chars = Array.from(value);
  if (chars.length > cols) return chars.slice(0, cols).join("");
  const pad = Math.floor((cols - chars.length) / 2);
  return " ".repeat(Math.max(0, pad)) + value;
}

/** Left label + right amount/value aligned to the exact paper width. */
export function tPair(left: string, right: string, cols: number): string {
  const l = Array.from(String(left ?? "")).join("");
  const r = Array.from(String(right ?? "")).join("");
  if (displayWidth(l) + displayWidth(r) + 1 > cols) {
    // Put the value on the next line if both cannot fit without clipping.
    return `${l}\n${tPair("", r, cols)}`;
  }
  return l + " ".repeat(cols - displayWidth(l) - displayWidth(r)) + r;
}

export function tRule(cols: number, char = "-"): string {
  return char.repeat(cols);
}

/** Word-wrap a value to the paper width. Long unbroken words are split, never clipped. */
export function tWrap(text: string, cols: number, indent = ""): string[] {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const width = Math.max(8, cols - Array.from(indent).length);
  const out: string[] = [];
  let line = "";
  const push = () => {
    if (line) { out.push(indent + line); line = ""; }
  };
  for (const word of clean.split(" ")) {
    const chars = Array.from(word);
    if (chars.length > width) {
      push();
      for (let i = 0; i < chars.length; i += width) {
        const part = chars.slice(i, i + width).join("");
        if (i + width >= chars.length) line = part;
        else out.push(indent + part);
      }
      continue;
    }
    if (!line) line = word;
    else if (Array.from(line).length + 1 + chars.length <= width) line += ` ${word}`;
    else { push(); line = word; }
  }
  push();
  return out;
}

function wrapPair(label: string, value: string, cols: number): string[] {
  const labelLines = tWrap(label, cols);
  const valueLines = tWrap(value, cols);
  if (labelLines.length === 1 && valueLines.length === 1 && displayWidth(labelLines[0]) + displayWidth(valueLines[0]) + 1 <= cols) {
    return [tPair(labelLines[0], valueLines[0], cols)];
  }
  // Stack value right-aligned under a wrapped label so no amount is clipped.
  return [...labelLines, ...valueLines.map((v) => tPair("", v, cols))];
}

export interface ReceiptInvoice {
  invoice_number?: string;
  status?: string;
  tax_inclusive?: number | boolean;
  subtotal_paise?: number;
  discount_paise?: number;
  tax_paise?: number;
  cgst_paise?: number;
  sgst_paise?: number;
  igst_paise?: number;
  service_charge_paise?: number;
  round_off_paise?: number;
  total_paise?: number;
  paid_paise?: number;
  notes?: string | null;
  created_at?: string;
  finalized_at?: string;
  items?: any[];
  payments?: any[];
  discounts?: any[];
  profile?: any;
  branch?: any;
  order?: any;
  customer_name?: string | null;
  customer_phone?: string | null;
}

export interface ThermalOptions {
  width: PaperWidth | number;
  /** Optional header business name when profile is absent (e.g. KOT). */
  header?: string;
}

const METHOD_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };

/** Build a narrow customer receipt for 58mm or 80mm thermal paper. Every line fits the paper width. */
export function buildReceiptLines(invoice: ReceiptInvoice, width: PaperWidth | number): string[] {
  const cols = thermalCols(width);
  const p = invoice.profile ?? {};
  const b = invoice.branch ?? {};
  const o = invoice.order ?? {};
  const lines: string[] = [];
  const name = String(p.trade_name || p.legal_name || b.name || "KAROBIX Restaurant");
  lines.push(...tWrap(name, cols).map((l) => tCenter(l, cols)));
  if (p.legal_name && p.trade_name && p.legal_name !== p.trade_name) lines.push(...tWrap(p.legal_name, cols).map((l) => tCenter(l, cols)));
  const address = [p.address_line1, p.address_line2, p.city, p.state, p.pincode].filter(Boolean).join(", ");
  if (address) lines.push(...tWrap(address, cols).map((l) => tCenter(l, cols)));
  if (p.phone) lines.push(tCenter(`Ph: ${p.phone}`, cols));
  const gstin = b.gstin || p.gstin;
  if (gstin) lines.push(tCenter(`GSTIN: ${gstin}`, cols));
  if (b.name && b.name !== name) lines.push(tCenter(String(b.name), cols));
  lines.push(tRule(cols, "="));
  lines.push(tCenter("TAX INVOICE", cols));
  lines.push(tPair("Bill", String(invoice.invoice_number ?? "-"), cols));
  lines.push(tPair("Date", thermalDateTime(invoice.finalized_at ?? invoice.created_at), cols));
  const ref = o.table_number ? `Table ${o.table_number}` : o.order_type === "TAKEAWAY" ? "Takeaway" : o.order_type === "DELIVERY" ? "Delivery" : o.order_type === "DINE_IN" ? "Dine-in" : "Counter";
  if (o.order_number) lines.push(tPair("Order", `${o.order_number}`, cols));
  lines.push(tPair("Ref", ref, cols));
  if (o.waiter_name) lines.push(tPair("Served by", String(o.waiter_name), cols));
  if (invoice.customer_name) lines.push(...tWrap(`Customer: ${invoice.customer_name}${invoice.customer_phone ? ` (${invoice.customer_phone})` : ""}`, cols));
  lines.push(tRule(cols));

  // Item table: item name on its own wrapped lines; quantity x rate and line total on an aligned row.
  for (const it of invoice.items ?? []) {
    const itemName = `${it.name}${it.hsn ? ` [HSN ${it.hsn}]` : ""}`;
    lines.push(...tWrap(itemName, cols));
    const qty = Number(it.quantity ?? 0);
    const unit = Number(it.unit_price_paise ?? 0) + (qty ? Number(it.modifier_total_paise ?? 0) / qty : 0);
    const amount = Number(it.line_total_paise ?? 0) + Number(it.tax_paise ?? 0);
    const left = `  ${qty} x ${thermalInr(unit)}`;
    const right = thermalInr(amount);
    if (displayWidth(left) + displayWidth(right) + 1 <= cols) lines.push(tPair(left, right, cols));
    else {
      lines.push(...tWrap(left, cols));
      lines.push(tPair("", right, cols));
    }
    const mods = Array.isArray(it.modifiers) ? it.modifiers : [];
    for (const m of mods) {
      const label = typeof m === "string" ? m : (m && (m.name ?? m.label)) || "";
      if (label) lines.push(...tWrap(`  + ${label}`, cols));
    }
    if (it.notes) lines.push(...tWrap(`  * ${it.notes}`, cols));
  }
  lines.push(tRule(cols));

  // Totals. The server computes paise; this formatter only displays them.
  const total = Number(invoice.total_paise ?? 0);
  const discount = Number(invoice.discount_paise ?? 0);
  const serviceCharge = Number(invoice.service_charge_paise ?? 0);
  const roundOff = Number(invoice.round_off_paise ?? 0);
  const cgst = Number(invoice.cgst_paise ?? 0);
  const sgst = Number(invoice.sgst_paise ?? 0);
  const igst = Number(invoice.igst_paise ?? 0);
  const tax = Number(invoice.tax_paise ?? 0);
  lines.push(...wrapPair(invoice.tax_inclusive ? "Subtotal (incl. tax)" : "Subtotal", thermalInr(invoice.subtotal_paise), cols));
  if (discount > 0) lines.push(...wrapPair("Discount", `-${thermalInr(discount)}`, cols));
  if (serviceCharge > 0) lines.push(...wrapPair("Service charge", thermalInr(serviceCharge), cols));
  if (cgst > 0 || sgst > 0) {
    if (cgst > 0) lines.push(...wrapPair("CGST", thermalInr(cgst), cols));
    if (sgst > 0) lines.push(...wrapPair("SGST", thermalInr(sgst), cols));
  } else if (igst > 0) {
    lines.push(...wrapPair("IGST", thermalInr(igst), cols));
  } else if (tax > 0) {
    lines.push(...wrapPair("GST", thermalInr(tax), cols));
  }
  if (roundOff !== 0) lines.push(...wrapPair("Round off", `${roundOff > 0 ? "+" : "-"}${thermalInr(Math.abs(roundOff))}`, cols));
  lines.push(tRule(cols));
  lines.push(...wrapPair("TOTAL", thermalInr(total), cols));

  // Payments recorded against the bill; manual counter payments are not gateway-confirmed.
  const paidPayments = (invoice.payments ?? []).filter((pay) => ["SUCCESS", "PAID", "CAPTURED"].includes(String(pay.status ?? "").toUpperCase()));
  for (const pay of paidPayments) {
    lines.push(...wrapPair(`Paid (${METHOD_LABEL[String(pay.method ?? "").toUpperCase()] ?? pay.method ?? "Payment"})`, thermalInr(pay.amount_paise), cols));
  }
  const paid = Number(invoice.paid_paise ?? 0);
  if (!paidPayments.length) lines.push(...wrapPair("Paid", thermalInr(paid), cols));
  const due = Math.max(0, total - paid);
  if (due > 0) lines.push(...wrapPair("Balance due", thermalInr(due), cols));
  else lines.push(...wrapPair("Payment status", invoice.status === "CANCELLED" ? "Cancelled" : "Paid in full", cols));
  if (invoice.notes) lines.push(...tWrap(`Note: ${invoice.notes}`, cols));
  lines.push(tRule(cols, "="));
  lines.push(tCenter("Thank you, visit again!", cols));
  return lines.filter((l) => displayWidth(l) <= cols);
}

export interface KotTicket {
  id?: string;
  kot_no?: string | number;
  ticket_type?: string;
  order_number?: string;
  table_number?: string | null;
  order_type?: string;
  waiter_name?: string | null;
  station_name?: string;
  created_at?: string;
  notes?: string | null;
  status?: string;
  items?: any[];
}

/** Build a kitchen order ticket. No payment or price information is printed. */
export function buildKotLines(ticket: KotTicket, width: PaperWidth | number, opts: { restaurantName?: string; branchName?: string } = {}): string[] {
  const cols = thermalCols(width);
  const lines: string[] = [];
  lines.push(tCenter((opts.restaurantName || "KAROBIX").toUpperCase(), cols));
  lines.push(tCenter("KITCHEN ORDER TICKET", cols));
  if (opts.branchName) lines.push(...tWrap(opts.branchName, cols).map((l) => tCenter(l, cols)));
  lines.push(tRule(cols, "="));
  lines.push(...wrapPair(`KOT #${ticket.kot_no ?? "-"}`, String(ticket.ticket_type ?? "NEW"), cols));
  if (ticket.order_number) lines.push(...wrapPair("Order", String(ticket.order_number), cols));
  const ref = ticket.table_number ? `Table ${ticket.table_number}` : ticket.order_type === "TAKEAWAY" ? "Takeaway" : ticket.order_type === "DELIVERY" ? "Delivery" : "Order";
  lines.push(...wrapPair("Ref", ref, cols));
  if (ticket.station_name) lines.push(...wrapPair("Station", String(ticket.station_name), cols));
  if (ticket.waiter_name) lines.push(...wrapPair("Waiter", String(ticket.waiter_name), cols));
  lines.push(...wrapPair("Time", thermalDateTime(ticket.created_at), cols));
  lines.push(tRule(cols));
  for (const it of ticket.items ?? []) {
    const qty = Number(it.quantity ?? 0);
    const name = `${it.name}${it.variant_name ? ` (${it.variant_name})` : ""}`;
    const qtyPrefix = `${qty} x `;
    const wrapped = tWrap(name, Math.max(8, cols - qtyPrefix.length));
    lines.push(`${qtyPrefix}${wrapped[0] ?? ""}`);
    for (const extra of wrapped.slice(1)) lines.push(`${tRule(qtyPrefix.length, " ")}${extra}`);
    for (const m of Array.isArray(it.modifiers) ? it.modifiers : []) {
      for (const l of tWrap(`+ ${m.name ?? m}`, cols, "   ")) lines.push(l);
    }
    if (it.notes) for (const l of tWrap(`** ${it.notes} **`, cols, "   ")) lines.push(l);
  }
  lines.push(tRule(cols));
  if (ticket.notes) lines.push(...tWrap(`ORDER NOTE: ${ticket.notes}`, cols));
  lines.push(tCenter("- End of KOT -", cols));
  return lines.filter((l) => displayWidth(l) <= cols);
}

/** Plain text for clipboard / tests / print preview. */
export function thermalText(lines: string[]): string {
  return lines.join("\n");
}
