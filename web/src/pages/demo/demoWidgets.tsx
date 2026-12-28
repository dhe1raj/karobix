import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  ChefHat,
  CreditCard,
  Info,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  UtensilsCrossed,
} from "lucide-react";
import { buildKotLines, buildReceiptLines, thermalText, type KotTicket, type ReceiptInvoice } from "../../lib/thermal";
import {
  computeBill,
  inr,
  inrShort,
  lineTotal,
  type DemoInvoice,
  type DemoState,
  type KitchenTicket,
  type MenuItem,
  type Modifier,
  type OrderLine,
  type RoleInfo,
} from "./demoData";
import { useDemo, type CartLineInput } from "./demoStore";

export const btnPrimary =
  "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[8px] bg-brand-500 px-5 text-sm font-bold text-white transition-colors hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";
export const btnSecondary =
  "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-white px-4 text-sm font-semibold text-ink-800 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";
export const btnGhost =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] px-3 text-sm font-semibold text-ink-600 transition-colors hover:bg-brand-50 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";
export const btnSmall =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] border border-line-strong bg-white px-3 text-xs font-semibold text-ink-800 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";
export const inputCls =
  "min-h-[44px] w-full rounded-[8px] border border-line-strong bg-white px-3 text-sm text-ink-900 placeholder:text-ink-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";
export const labelCls = "block text-[11px] font-bold uppercase tracking-[0.1em] text-muted";

export function Panel({
  children,
  className = "",
  id,
  title,
  subtitle,
  right,
  pad = true,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  pad?: boolean;
}) {
  return (
    <section id={id} className={`rounded-[14px] border border-line bg-white shadow-[0_1px_2px_rgba(41,37,33,0.04)] ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-bold leading-snug text-ink-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{subtitle}</p>}
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </div>
      )}
      <div className={pad ? "p-4 sm:p-5" : ""}>{children}</div>
    </section>
  );
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-bold uppercase tracking-[0.15em] text-brand-700 ${className}`}>{children}</p>;
}

export function SampleBadge({ children = "Synthetic sample data" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">
      <Sparkles className="h-3 w-3" aria-hidden="true" /> {children}
    </span>
  );
}

type Tone = "neutral" | "green" | "amber" | "red" | "blue" | "teal" | "slate" | "violet";
const TONES: Record<Tone, string> = {
  neutral: "border-line bg-canvas text-ink-600",
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  red: "border-red-200 bg-red-50 text-red-700",
  blue: "border-sky-200 bg-sky-50 text-sky-700",
  teal: "border-teal-200 bg-teal-50 text-teal-700",
  slate: "border-line bg-white text-ink-700",
  violet: "border-violet-200 bg-violet-50 text-violet-700",
};

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${TONES[tone]}`}>{children}</span>;
}

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${veg ? "border-emerald-600" : "border-red-600"}`}
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      title={veg ? "Vegetarian" : "Non-vegetarian"}
    >
      <span className={`h-2 w-2 rounded-full ${veg ? "bg-emerald-600" : "bg-red-600"}`} />
    </span>
  );
}

export function StatCard({ label, value, hint, tone = "neutral" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "neutral" | "brand" | "green" | "amber" }) {
  const ring = tone === "brand" ? "border-brand-200 bg-brand-50/60" : tone === "green" ? "border-emerald-200 bg-emerald-50/60" : tone === "amber" ? "border-amber-200 bg-amber-50/60" : "border-line bg-white";
  return (
    <div className={`rounded-[12px] border p-4 ${ring}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1.5 text-[22px] font-extrabold leading-tight tracking-tight text-ink-900">{value}</div>
      {hint && <div className="mt-1 text-[11.5px] leading-snug text-muted">{hint}</div>}
    </div>
  );
}

export function Callout({ tone = "info", title, children }: { tone?: "info" | "good" | "warn" | "readonly" | "synthetic"; title?: string; children: ReactNode }) {
  const styles = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    good: "border-emerald-200 bg-emerald-50 text-emerald-900",
    warn: "border-amber-200 bg-amber-50 text-amber-950",
    readonly: "border-line-strong bg-ink-50 text-ink-800",
    synthetic: "border-violet-200 bg-violet-50 text-violet-950",
  }[tone];
  const Icon = tone === "good" ? Check : tone === "warn" ? TriangleAlert : tone === "readonly" ? ShieldCheck : tone === "synthetic" ? Sparkles : Info;
  return (
    <div className={`rounded-[10px] border px-3.5 py-3 text-[12.5px] leading-relaxed ${styles}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          {title && <div className="font-bold">{title}</div>}
          <div className={title ? "mt-0.5" : ""}>{children}</div>
        </div>
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, disabled = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className={`flex items-start justify-between gap-4 rounded-[10px] border border-line bg-white px-3.5 py-3 ${disabled ? "opacity-60" : "cursor-pointer hover:bg-brand-50/40"}`}>
      <span className="min-w-0">
        <span className="block text-[13px] font-bold text-ink-900">{label}</span>
        {description && <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">{description}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${checked ? "justify-end border-brand-600 bg-brand-500" : "justify-start border-line-strong bg-ink-100"}`}
      >
        <span className="h-4.5 w-4.5 rounded-full bg-white shadow-sm" style={{ height: 18, width: 18 }} />
      </span>
    </label>
  );
}

export function RoleMark({ role, size = 40 }: { role: RoleInfo; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-[12px] font-display text-[15px] font-semibold text-white"
      style={{ width: size, height: size, background: role.accent }}
      aria-hidden="true"
    >
      {role.initials}
    </span>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {hint && <span className="mt-1 block text-[11px] leading-snug text-muted">{hint}</span>}
    </label>
  );
}

// ---------------------------------------------------------------------------
// Thermal receipt and KOT previews (same layout functions as the live app)
// ---------------------------------------------------------------------------

export function invoiceToReceipt(state: DemoState, inv: DemoInvoice): ReceiptInvoice {
  const s = state.settings;
  const lineTaxes = inv.lines.map((l) => {
    const net = lineTotal(l);
    const taxableShare = inv.subtotalPaise > 0 ? net - Math.round((inv.discountPaise * net) / inv.subtotalPaise) : net;
    const tax = inv.taxablePaise > 0 ? Math.round((inv.taxPaise * taxableShare) / inv.taxablePaise) : 0;
    return { taxableShare, tax };
  });
  const notes = [
    inv.discountReason ? `Discount: ${inv.discountReason}` : "",
    inv.refundedPaise > 0 ? `Refund recorded: ${inr(inv.refundedPaise)} (record only)` : "",
  ].filter(Boolean).join("; ");
  return {
    invoice_number: inv.number,
    status: inv.status === "CANCELLED" ? "CANCELLED" : inv.status,
    tax_inclusive: false,
    subtotal_paise: inv.subtotalPaise,
    discount_paise: inv.discountPaise,
    tax_paise: inv.taxPaise,
    cgst_paise: inv.cgstPaise,
    sgst_paise: inv.sgstPaise,
    igst_paise: 0,
    service_charge_paise: 0,
    round_off_paise: inv.roundOffPaise,
    total_paise: inv.totalPaise,
    paid_paise: inv.paidPaise,
    notes: notes || null,
    created_at: inv.createdAt,
    finalized_at: inv.finalizedAt ?? inv.createdAt,
    customer_name: inv.customerName,
    customer_phone: null,
    profile: {
      legal_name: s.legalName,
      trade_name: s.restaurantName,
      address_line1: s.address,
      city: s.city,
      state: s.state,
      pincode: s.pincode,
      phone: s.phone,
      gstin: s.gstin,
    },
    branch: { name: s.branchName, gstin: s.gstin },
    order: {
      order_number: inv.orderNumber,
      table_number: inv.tableNumber,
      order_type: inv.orderType,
      waiter_name: inv.waiterName,
    },
    items: inv.lines.map((l, i) => {
      const modsTotal = l.modifiers.reduce((sum, m) => sum + m.pricePaise, 0) * l.qty;
      return {
        name: l.name,
        hsn: l.hsn,
        quantity: l.qty,
        unit_price_paise: l.unitPricePaise,
        modifier_total_paise: modsTotal,
        line_total_paise: lineTaxes[i].taxableShare,
        tax_paise: lineTaxes[i].tax,
        notes: l.notes || null,
        modifiers: l.modifiers.map((m) => ({ name: m.name })),
      };
    }),
    payments: inv.payments.filter((p) => p.kind === "PAYMENT").map((p) => ({ method: p.method, status: "SUCCESS", amount_paise: p.amountPaise })),
  };
}

export function ticketToKot(state: DemoState, ticket: KitchenTicket): KotTicket {
  const order = state.orders.find((o) => o.id === ticket.orderId);
  return {
    id: ticket.id,
    kot_no: ticket.kotNo,
    ticket_type: ticket.ticketType,
    order_number: order?.number ?? "",
    table_number: order?.tableNumber ?? null,
    order_type: order?.type ?? "DINE_IN",
    waiter_name: order?.waiterName ?? null,
    station_name: ticket.stationName,
    created_at: ticket.createdAt,
    notes: [ticket.notes, order?.notes].filter(Boolean).join(" · ") || null,
    status: ticket.status,
    items: ticket.lines.map((l) => ({ name: l.name, quantity: l.qty, modifiers: l.modifiers.map((m) => ({ name: m.name })), notes: l.notes })),
  };
}

export function receiptLines(state: DemoState, inv: DemoInvoice, width: 58 | 80): string[] {
  return buildReceiptLines(invoiceToReceipt(state, inv), width);
}

export function kotLines(state: DemoState, ticket: KitchenTicket, width: 58 | 80): string[] {
  return buildKotLines(ticketToKot(state, ticket), width, { restaurantName: state.settings.restaurantName, branchName: state.settings.branchName });
}

export function ThermalPaper({ text, width, kind }: { text: string; width: 58 | 80; kind: "receipt" | "kot" | "change" }) {
  return (
    <div className="flex w-full justify-center overflow-x-auto rounded-[12px] border border-line bg-[#dfe5df] p-3 sm:p-5">
      <pre
        className="thermal-paper demo-thermal-paper"
        data-width={String(width)}
        style={{ width: width === 58 ? "58mm" : "80mm", margin: 0 }}
        aria-label={`${kind === "receipt" ? "Customer receipt" : "Kitchen order ticket"} ${width}mm preview`}
      >
        {text}
      </pre>
    </div>
  );
}

export function WidthSwitch({ width, onChange }: { width: 58 | 80; onChange: (w: 58 | 80) => void }) {
  return (
    <div className="inline-flex rounded-[8px] border border-line bg-white p-0.5" role="group" aria-label="Paper width">
      {([58, 80] as const).map((w) => (
        <button
          key={w}
          type="button"
          aria-pressed={width === w}
          data-tour={`print-${w}`}
          onClick={() => onChange(w)}
          className={`min-h-[38px] rounded-[6px] px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${width === w ? "bg-brand-500 text-white" : "text-ink-600 hover:bg-brand-50"}`}
        >
          {w}mm
        </button>
      ))}
    </div>
  );
}

export function PrintPreviewPanel({
  kind,
  invoiceId,
  ticketId,
  defaultWidth = 80,
  actor = "Cashier",
  actorRole = "Cashier",
  compact = false,
}: {
  kind: "receipt" | "kot";
  invoiceId?: string;
  ticketId?: string;
  defaultWidth?: 58 | 80;
  actor?: string;
  actorRole?: string;
  compact?: boolean;
}) {
  const { state, dispatch } = useDemo();
  const [width, setWidth] = useState<58 | 80>(defaultWidth);
  const [feedback, setFeedback] = useState<string | null>(null);
  const invoice = invoiceId ? state.invoices.find((i) => i.id === invoiceId) : undefined;
  const ticket = ticketId ? state.tickets.find((t) => t.id === ticketId) : undefined;
  const cols = width === 58 ? 32 : 42;
  const lines = useMemo(() => {
    if (kind === "receipt" && invoice) return receiptLines(state, invoice, width);
    if (kind === "kot" && ticket) return kotLines(state, ticket, width);
    return [];
  }, [kind, invoice, ticket, state, width]);
  const docId = kind === "receipt" ? invoice?.id : ticket?.id;
  const printed = docId ? state.printCounts[docId] ?? 0 : 0;

  if (!docId || !lines.length) {
    return (
      <Callout tone="info" title="No document selected yet">
        {kind === "receipt"
          ? "Prepare or select a bill first. The customer receipt preview uses the same 58mm and 80mm layouts as the live app."
          : "No kitchen ticket exists yet. Send an order to the kitchen to create a KOT."}
      </Callout>
    );
  }

  const simulatePrint = () => {
    if (!docId) return;
    const count = printed + 1;
    dispatch({ type: "RECORD_PRINT", kind: kind === "receipt" ? "RECEIPT" : "KOT", id: docId, width, actor, actorRole });
    setFeedback(count > 1 ? `Reprint copy #${count} recorded in the audit trail. No physical printer is used in this demo.` : "Print recorded in the audit trail. No physical printer is used in this demo.");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <WidthSwitch width={width} onChange={(w) => { setWidth(w); setFeedback(null); }} />
          <span className="text-[11.5px] text-muted">{cols} characters per line · same layout code as the live app</span>
        </div>
        <Badge tone={kind === "receipt" ? "green" : "amber"}>{kind === "receipt" ? "Customer receipt" : "Kitchen order ticket"}</Badge>
      </div>
      {!compact && (
        <div className="rounded-[10px] border border-line bg-canvas px-3 py-2 text-[11.5px] leading-relaxed text-ink-600">
          {kind === "receipt"
            ? "This receipt is for the guest: business details, items, modifiers, GST, total, payment and balance. It is not a kitchen ticket."
            : "This ticket is for the kitchen: order, table, dishes, quantities, modifiers and preparation notes. No prices, tax or payment details appear."}
        </div>
      )}
      <ThermalPaper text={thermalText(lines)} width={width} kind={kind} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={simulatePrint} data-tour={kind === "receipt" ? "print-button" : "kot-print-button"} className={btnSecondary}>
          <Printer className="h-4 w-4" aria-hidden="true" /> {printed > 0 ? `Reprint ${width}mm preview` : `Print ${width}mm preview`}
        </button>
        <span className="text-[11.5px] text-muted">{printed > 0 ? `${printed} print${printed === 1 ? "" : "s"} recorded for this document` : "No print recorded yet"}</span>
      </div>
      {feedback && <Callout tone="good">{feedback}</Callout>}
      <p className="text-[11px] leading-relaxed text-muted">
        Preview only · no printer, paper or payment is touched. In the live app, browser print opens the same paper layout, and each print or reprint is written to the audit trail. Direct ESC/POS hardware is not included.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bill and payment helpers
// ---------------------------------------------------------------------------

export function BillLines({ invoice, showTax = true }: { invoice: DemoInvoice; showTax?: boolean }) {
  return (
    <div>
      <table className="w-full text-left text-[12.5px]">
        <thead>
          <tr className="border-b border-line text-[10px] uppercase tracking-wide text-muted">
            <th scope="col" className="py-2 pr-2 font-semibold">Item</th>
            <th scope="col" className="py-2 px-2 text-center font-semibold">Qty</th>
            <th scope="col" className="py-2 px-2 text-right font-semibold">Rate</th>
            <th scope="col" className="py-2 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {invoice.lines.map((l) => {
            const unit = l.unitPricePaise + l.modifiers.reduce((s, m) => s + m.pricePaise, 0);
            return (
              <tr key={l.id} className="align-top">
                <td className="py-2.5 pr-2">
                  <span className="font-semibold text-ink-900">{l.name}</span>
                  {l.modifiers.length > 0 && <span className="mt-0.5 block text-[11px] text-ink-600">{l.modifiers.map((m) => m.name).join(" · ")}</span>}
                  {l.notes && <span className="mt-0.5 block text-[11px] italic text-muted">{l.notes}</span>}
                </td>
                <td className="py-2.5 px-2 text-center text-ink-700">{l.qty}</td>
                <td className="py-2.5 px-2 text-right text-ink-700">{inr(unit)}</td>
                <td className="py-2.5 text-right font-semibold text-ink-900">{inr(lineTotal(l))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <dl className="mt-2 space-y-1.5 border-t border-line pt-3 text-[12.5px]">
        <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium text-ink-900">{inr(invoice.subtotalPaise)}</dd></div>
        {invoice.discountPaise > 0 && <div className="flex justify-between"><dt className="text-muted">Discount{invoice.discountReason ? ` · ${invoice.discountReason}` : ""}</dt><dd className="font-medium text-emerald-700">−{inr(invoice.discountPaise)}</dd></div>}
        {showTax && (
          <>
            <div className="flex justify-between"><dt className="text-muted">CGST</dt><dd className="font-medium text-ink-900">{inr(invoice.cgstPaise)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">SGST</dt><dd className="font-medium text-ink-900">{inr(invoice.sgstPaise)}</dd></div>
          </>
        )}
        {invoice.roundOffPaise !== 0 && <div className="flex justify-between"><dt className="text-muted">Round off</dt><dd className="font-medium text-ink-900">{invoice.roundOffPaise > 0 ? "+" : "−"}{inr(Math.abs(invoice.roundOffPaise))}</dd></div>}
        <div className="flex justify-between border-t border-line pt-2 text-[15px] font-extrabold text-ink-900"><dt>Grand total</dt><dd>{inr(invoice.totalPaise)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd className="font-semibold text-emerald-700">{inr(invoice.paidPaise)}</dd></div>
        {invoice.refundedPaise > 0 && <div className="flex justify-between"><dt className="text-muted">Refund recorded</dt><dd className="font-semibold text-amber-800">{inr(invoice.refundedPaise)}</dd></div>}
        <div className="flex justify-between"><dt className="text-muted">Balance due</dt><dd className={`font-bold ${Math.max(0, invoice.totalPaise - invoice.paidPaise) > 0 ? "text-amber-800" : "text-emerald-700"}`}>{inr(Math.max(0, invoice.totalPaise - invoice.paidPaise))}</dd></div>
      </dl>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Order composer: category, search, add/remove, quantity, modifier, note, send
// ---------------------------------------------------------------------------

interface CartRow {
  key: string;
  productId: string;
  qty: number;
  modifierIds: string[];
  notes: string;
}

function toCartInput(menu: MenuItem[], row: CartRow): CartLineInput | null {
  const item = menu.find((m) => m.id === row.productId);
  if (!item) return null;
  const modifiers = item.modifiers.filter((m) => row.modifierIds.includes(m.id));
  return { productId: item.id, qty: row.qty, modifiers, notes: row.notes };
}

export interface OrderComposerProps {
  tableId: string | null;
  tableNumber: string | null;
  orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  channel: "WAITER" | "COUNTER";
  waiterName: string | null;
  actor: string;
  actorRole: string;
  source?: string;
  existingOrderId?: string;
  initialCart?: CartLineInput[];
  initialNote?: string;
  onSent?: (orderId: string) => void;
  ctaLabel?: string;
  disabledReason?: string;
}

export function OrderComposer({
  tableId,
  tableNumber,
  orderType,
  channel,
  waiterName,
  actor,
  actorRole,
  source,
  existingOrderId,
  initialCart,
  initialNote = "",
  onSent,
  ctaLabel,
  disabledReason,
}: OrderComposerProps) {
  const { state, dispatch } = useDemo();
  const [cart, setCart] = useState<CartRow[]>(() =>
    (initialCart ?? []).map((c, idx) => ({ key: `init-${idx}`, productId: c.productId, qty: c.qty, modifierIds: c.modifiers.map((m) => m.id), notes: c.notes })),
  );
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [optionQty, setOptionQty] = useState(1);
  const [optionMods, setOptionMods] = useState<string[]>([]);
  const [optionNote, setOptionNote] = useState("");
  const [orderNote, setOrderNote] = useState(initialNote);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const available = state.menu.filter((m) => m.available);
  const categories = ["All", ...state.categories.filter((c) => available.some((m) => m.category === c))];
  const filtered = available.filter((m) => {
    const catOk = category === "All" || m.category === category;
    const q = query.trim().toLowerCase();
    const searchOk = !q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
    return catOk && searchOk;
  });
  const selected = selectedId ? available.find((m) => m.id === selectedId) ?? null : null;

  const totals = useMemo(() => {
    const lines: OrderLine[] = [];
    for (const row of cart) {
      const item = state.menu.find((m) => m.id === row.productId);
      if (!item) continue;
      lines.push({
        id: row.key, productId: item.id, name: item.name, category: item.category, station: item.station, hsn: item.hsn, qty: row.qty,
        unitPricePaise: item.pricePaise, modifiers: item.modifiers.filter((m) => row.modifierIds.includes(m.id)), notes: row.notes,
      });
    }
    return { bill: computeBill(lines, 0, state.settings.gstRateBps), count: lines.reduce((s, l) => s + l.qty, 0), lines };
  }, [cart, state.menu, state.settings.gstRateBps]);

  const addQuick = (item: MenuItem) => {
    setError(null); setSentMessage(null);
    setCart((prev) => {
      const existing = prev.find((r) => r.productId === item.id && r.modifierIds.length === 0 && !r.notes);
      if (existing) return prev.map((r) => (r.key === existing.key ? { ...r, qty: Math.min(50, r.qty + 1) } : r));
      return [...prev, { key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, productId: item.id, qty: 1, modifierIds: [], notes: "" }];
    });
  };

  const openOptions = (item: MenuItem) => {
    setSelectedId(item.id); setOptionQty(1); setOptionMods([]); setOptionNote(""); setError(null); setSentMessage(null);
  };

  const addCustom = () => {
    if (!selected) return;
    setCart((prev) => [...prev, { key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, productId: selected.id, qty: Math.max(1, optionQty), modifierIds: optionMods, notes: optionNote.trim() }]);
    setSelectedId(null); setError(null); setSentMessage(null);
  };

  const changeQty = (key: string, delta: number) => {
    setCart((prev) => prev.flatMap((r) => {
      if (r.key !== key) return [r];
      const qty = r.qty + delta;
      return qty <= 0 ? [] : [{ ...r, qty: Math.min(50, qty) }];
    }));
  };
  const removeRow = (key: string) => setCart((prev) => prev.filter((r) => r.key !== key));

  const send = () => {
    if (disabledReason) { setError(disabledReason); return; }
    if (orderType === "DINE_IN" && !tableId) { setError("Select an available table before sending a dine-in order."); return; }
    if (!cart.length) { setError("Add at least one dish before sending the order."); return; }
    if (existingOrderId) {
      const order = state.orders.find((o) => o.id === existingOrderId);
      if (order && ["BILLED", "PAID", "CANCELLED"].includes(order.status)) { setError("This order is already billed or closed and cannot be changed."); return; }
    }
    const inputs = cart.map((row) => toCartInput(state.menu, row)).filter(Boolean) as CartLineInput[];
    if (!inputs.length) { setError("The selected dishes are no longer available."); return; }
    setError(null);
    if (existingOrderId) {
      dispatch({ type: "ADD_ORDER_LINES", orderId: existingOrderId, cart: inputs, notes: orderNote, actor, actorRole });
      const order = state.orders.find((o) => o.id === existingOrderId);
      setSentMessage(`Addition sent to the kitchen for ${order?.number ?? "the order"}. The kitchen sees it as an "Addition" ticket.`);
      onSent?.(existingOrderId);
    } else {
      dispatch({ type: "SEND_ORDER", tableId, tableNumber, orderType, channel, waiterName, cart: inputs, notes: orderNote, actor, actorRole, source });
      const order = state.orders.find((o) => o.tableId === tableId && source && o.source === source) ?? state.orders.find((o) => o.tableId === tableId);
      setSentMessage(`Order sent to the kitchen${order ? ` as ${order.number}` : ""}. The kitchen ticket is now in the new queue.`);
      if (order) onSent?.(order.id);
    }
    setCart([]); setOrderNote("");
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
      <div className="min-w-0 space-y-4">
        <div className="rounded-[12px] border border-line bg-white p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-bold text-ink-700">
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
              {orderType === "DINE_IN" ? (tableNumber ? `Table ${tableNumber}` : "Select a table") : orderType === "TAKEAWAY" ? "Takeaway" : "Delivery (demo)"}
            </span>
            <span className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink-600">{channel === "WAITER" ? "Waiter order" : "Counter order"}</span>
            <span className="text-[11px] text-muted">{available.length} dishes available · sample menu</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Menu categories" data-tour="order-category">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className={`min-h-[38px] rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${category === c ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setError(null); }}
              placeholder="Search dishes, e.g. biryani, naan, lassi"
              data-tour="order-search"
              aria-label="Search dishes"
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>

        {selected && (
          <Panel className="border-brand-300 bg-brand-50/40" title={`Customise ${selected.name}`} subtitle="Quantity, modifiers and preparation note go with this line to the kitchen.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className={labelCls}>Quantity</span>
                <div className="mt-1.5 flex items-center gap-2">
                  <button type="button" onClick={() => setOptionQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity" className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-800 hover:bg-brand-50"><Minus className="h-4 w-4" /></button>
                  <span className="w-9 text-center text-base font-extrabold text-ink-900" aria-live="polite">{optionQty}</span>
                  <button type="button" onClick={() => setOptionQty((q) => Math.min(20, q + 1))} aria-label="Increase quantity" className="flex h-11 w-11 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-800 hover:bg-brand-50"><Plus className="h-4 w-4" /></button>
                  <span className="ml-2 text-xs text-muted">{inr(selected.pricePaise)} each</span>
                </div>
              </div>
              <div>
                <span className={labelCls}>Modifiers</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {selected.modifiers.length === 0 && <span className="text-xs text-muted">No modifiers for this dish.</span>}
                  {selected.modifiers.map((m) => {
                    const on = optionMods.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setOptionMods((prev) => (on ? prev.filter((x) => x !== m.id) : [...prev, m.id]))}
                        data-tour="order-modifier"
                        className={`min-h-[40px] rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${on ? "border-brand-500 bg-brand-500 text-white" : "border-line-strong bg-white text-ink-700 hover:bg-brand-50"}`}
                      >
                        {on ? "✓ " : "+ "}{m.name}{m.pricePaise > 0 ? ` · ${inr(m.pricePaise)}` : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block">
                  <span className={labelCls}>Preparation note (optional)</span>
                  <input type="text" value={optionNote} maxLength={80} onChange={(e) => setOptionNote(e.target.value)} placeholder="e.g. no onion, less oil, pack separately" className={`${inputCls} mt-1.5`} />
                </label>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={addCustom} className={btnPrimary}><Plus className="h-4 w-4" aria-hidden="true" /> Add to order</button>
              <button type="button" onClick={() => setSelectedId(null)} className={btnGhost}>Cancel</button>
            </div>
          </Panel>
        )}

        <div className="space-y-2.5">
          {filtered.length === 0 && (
            <Panel><p className="text-sm text-muted">No dish matches that search. Clear the search or choose another category.</p></Panel>
          )}
          {filtered.map((item) => {
            const qtyInCart = cart.filter((r) => r.productId === item.id).reduce((s, r) => s + r.qty, 0);
            return (
              <div key={item.id} className="flex flex-col gap-3 rounded-[12px] border border-line bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-2.5">
                  <VegMark veg={item.veg} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-bold text-ink-900">{item.name}</span>
                      {qtyInCart > 0 && <Badge tone="green">{qtyInCart} in order</Badge>}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-muted">{item.description}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="font-bold text-ink-800">{inr(item.pricePaise)}</span>
                      <span className="text-[10.5px] uppercase tracking-wide text-muted">{item.station}</span>
                      {item.modifiers.length > 0 && <span className="text-[10.5px] text-muted">· {item.modifiers.length} modifier{item.modifiers.length === 1 ? "" : "s"}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2 self-start sm:self-center">
                  <button type="button" onClick={() => openOptions(item)} className={btnSmall} aria-label={`Customise ${item.name}`}>Customise</button>
                  <button type="button" onClick={() => addQuick(item)} data-tour="order-dish" className={btnPrimary} style={{ minHeight: 40, paddingLeft: 14, paddingRight: 14, fontSize: 12 }} aria-label={`Add ${item.name} to order`}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="min-w-0">
        <div className="space-y-4 lg:sticky lg:top-24">
          <Panel
            title={existingOrderId ? "Add to existing order" : "Order summary"}
            subtitle={tableNumber ? `Table ${tableNumber} · ${orderType === "DINE_IN" ? "Dine-in" : orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"}` : orderType === "DINE_IN" ? "Choose a table in the step above" : orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"}
            right={<Badge tone="neutral">{totals.count} item{totals.count === 1 ? "" : "s"}</Badge>}
          >
            {cart.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-line-strong bg-canvas p-4 text-xs leading-relaxed text-muted">
                No items yet. Add a dish from the menu. Use <strong>Customise</strong> to pick a modifier or add a preparation note.
              </p>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {cart.map((row) => {
                  const item = state.menu.find((m) => m.id === row.productId);
                  if (!item) return null;
                  const mods = item.modifiers.filter((m) => row.modifierIds.includes(m.id));
                  const line = row.qty * (item.pricePaise + mods.reduce((s, m) => s + m.pricePaise, 0));
                  return (
                    <li key={row.key} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-ink-900">{item.name}</div>
                          {mods.length > 0 && <div className="mt-0.5 text-[11px] text-ink-600">{mods.map((m) => m.name).join(" · ")}</div>}
                          {row.notes && <div className="mt-0.5 text-[11px] italic text-muted">Note: {row.notes}</div>}
                        </div>
                        <span className="shrink-0 text-[13px] font-semibold text-ink-900">{inr(line)}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button type="button" onClick={() => changeQty(row.key, -1)} aria-label={`Decrease ${item.name} quantity`} className="flex h-9 w-9 items-center justify-center rounded-[7px] border border-line-strong bg-white text-ink-800 hover:bg-brand-50"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="w-7 text-center text-xs font-bold text-ink-900" aria-label={`${item.name} quantity ${row.qty}`}>{row.qty}</span>
                        <button type="button" onClick={() => changeQty(row.key, 1)} data-tour="order-qty" aria-label={`Increase ${item.name} quantity`} className="flex h-9 w-9 items-center justify-center rounded-[7px] border border-line-strong bg-white text-ink-800 hover:bg-brand-50"><Plus className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => removeRow(row.key)} aria-label={`Remove ${item.name} from order`} className="ml-1 inline-flex h-9 items-center gap-1 rounded-[7px] px-2 text-[11px] font-semibold text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <dl className="mt-3 space-y-1.5 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium text-ink-900">{inr(totals.bill.subtotalPaise)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">GST {state.settings.gstRateBps / 100}%</dt><dd className="font-medium text-ink-900">{inr(totals.bill.taxPaise)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-[15px] font-extrabold text-ink-900"><dt>Total</dt><dd>{inr(totals.bill.totalPaise)}</dd></div>
            </dl>
            <label className="mt-3 block">
              <span className={labelCls}>Order note for the kitchen (optional)</span>
              <input type="text" value={orderNote} maxLength={120} onChange={(e) => setOrderNote(e.target.value)} placeholder="e.g. serve drinks first" data-tour="order-notes" className={`${inputCls} mt-1.5`} />
            </label>
            {error && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
            {sentMessage && <p role="status" className="mt-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800">{sentMessage}</p>}
            <button type="button" onClick={send} data-tour="order-send" className={`${btnPrimary} mt-4 w-full`}>
              {ctaLabel ?? (existingOrderId ? "Send addition to kitchen" : "Send order to kitchen")} <Send className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
              This demo keeps the order in your browser only. In the live app, sending creates the saved order and a kitchen ticket that appears on the kitchen board.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

// Small helper used by mobile-friendly headings
export function PanelHeading({ icon, title, text }: { icon?: ReactNode; title: string; text?: string }) {
  return (
    <div className="flex items-start gap-3">
      {icon && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-100 text-brand-800">{icon}</span>}
      <div className="min-w-0">
        <h2 className="text-base font-extrabold text-ink-900">{title}</h2>
        {text && <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>}
      </div>
    </div>
  );
}

export const menuIcons = { ChefHat, CreditCard, ReceiptText, ArrowRight };
export { inrShort };
