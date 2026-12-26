import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Clock,
  CreditCard,
  ExternalLink,
  Mail,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  ReceiptText,
  RotateCcw,
  Send,
  Sparkles,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { BRAND, CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, MARKETING_SITE_ORIGIN } from "../../config";

/**
 * Guided product demo for demo.karobix.in.
 *
 * Everything on this page is synthetic sample data held in local component state.
 * It makes no API calls, creates no account, touches no database and moves no money.
 */

const STEPS = [
  { id: "welcome", label: "Welcome" },
  { id: "overview", label: "Overview" },
  { id: "order", label: "Order" },
  { id: "kitchen", label: "Kitchen" },
  { id: "bill", label: "Bill" },
  { id: "inventory", label: "Inventory" },
  { id: "contact", label: "Contact" },
] as const;

type StepId = (typeof STEPS)[number]["id"];
type KitchenStatus = "NEW" | "PREPARING" | "READY" | "SERVED";
type PaymentMode = "CASH" | "UPI" | "CARD";

interface MenuItem {
  id: string;
  name: string;
  category: "Starters" | "Mains" | "Breads" | "Drinks";
  price: number;
  veg: boolean;
  note: string;
}

const MENU: MenuItem[] = [
  { id: "paneer-tikka", name: "Paneer Tikka", category: "Starters", price: 280, veg: true, note: "Char-grilled cottage cheese" },
  { id: "chicken-65", name: "Chicken 65", category: "Starters", price: 320, veg: false, note: "Crisp, curry-leaf tempered" },
  { id: "butter-chicken", name: "Butter Chicken", category: "Mains", price: 380, veg: false, note: "Tomato, cream and butter gravy" },
  { id: "dal-makhani", name: "Dal Makhani", category: "Mains", price: 260, veg: true, note: "Slow-cooked black lentils" },
  { id: "veg-biryani", name: "Veg Dum Biryani", category: "Mains", price: 290, veg: true, note: "Long-grain rice, dum cooked" },
  { id: "butter-naan", name: "Butter Naan", category: "Breads", price: 60, veg: true, note: "Tandoor bread with butter" },
  { id: "tandoori-roti", name: "Tandoori Roti", category: "Breads", price: 40, veg: true, note: "Whole-wheat tandoor bread" },
  { id: "mango-lassi", name: "Mango Lassi", category: "Drinks", price: 120, veg: true, note: "Chilled yoghurt and mango" },
  { id: "masala-chai", name: "Masala Chai", category: "Drinks", price: 50, veg: true, note: "Spiced milk tea" },
];

const CATEGORIES: MenuItem["category"][] = ["Starters", "Mains", "Breads", "Drinks"];

const STATION_BY_CATEGORY: Record<MenuItem["category"], string> = {
  Starters: "Main Kitchen",
  Mains: "Main Kitchen",
  Breads: "Bakery",
  Drinks: "Beverages",
};

const INITIAL_CART: Record<string, number> = {
  "butter-chicken": 1,
  "butter-naan": 2,
  "mango-lassi": 1,
};

interface StockItem {
  id: string;
  name: string;
  unit: string;
  qty: number;
  par: number;
  step: number;
}

const INITIAL_STOCK: StockItem[] = [
  { id: "paneer", name: "Paneer", unit: "kg", qty: 4.2, par: 3, step: 0.5 },
  { id: "chicken", name: "Chicken", unit: "kg", qty: 6, par: 4, step: 0.5 },
  { id: "rice", name: "Basmati rice", unit: "kg", qty: 12.5, par: 5, step: 1 },
  { id: "milk", name: "Milk", unit: "L", qty: 2.5, par: 4, step: 0.5 },
  { id: "tomato", name: "Tomatoes", unit: "kg", qty: 8, par: 3, step: 1 },
  { id: "butter", name: "Butter", unit: "kg", qty: 1.2, par: 2, step: 0.25 },
];

const PAYMENT_MODES: { id: PaymentMode; label: string; hint: string }[] = [
  { id: "CASH", label: "Cash", hint: "Cash received at the counter" },
  { id: "UPI", label: "UPI", hint: "Paid by the guest on their phone" },
  { id: "CARD", label: "Card", hint: "Paid on a card machine" },
];

const KITCHEN_LABEL: Record<KitchenStatus, string> = {
  NEW: "New ticket",
  PREPARING: "Preparing",
  READY: "Ready to serve",
  SERVED: "Served",
};

const KITCHEN_STAGES: { id: KitchenStatus; label: string }[] = [
  { id: "NEW", label: "New" },
  { id: "PREPARING", label: "Preparing" },
  { id: "READY", label: "Ready" },
  { id: "SERVED", label: "Served" },
];

const btnPrimary =
  "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[8px] bg-brand-500 px-5 text-sm font-bold text-[#211e1b] transition-colors hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";
const btnSecondary =
  "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[8px] border border-line-strong bg-white px-4 text-sm font-semibold text-ink-800 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";
const btnGhost =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] px-3 text-sm font-semibold text-ink-600 transition-colors hover:bg-brand-50 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";
const btnSmall =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[8px] border border-line-strong bg-white px-3 text-xs font-semibold text-ink-800 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:pointer-events-none disabled:opacity-50";

function rs(value: number): string {
  return `₹${value.toLocaleString("en-IN")}`;
}

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[14px] border border-line bg-white p-5 shadow-[0_1px_3px_rgba(41,37,33,0.04)] sm:p-6 ${className}`}>{children}</div>;
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-700">{children}</p>;
}

function SampleBadge({ children = "Sample data" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">
      <Sparkles className="h-3 w-3" aria-hidden="true" /> {children}
    </span>
  );
}

function VegMark({ veg }: { veg: boolean }) {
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

function StepHeader({ step, title, lead }: { step: StepId; title: string; lead: string }) {
  const index = STEPS.findIndex((s) => s.id === step);
  return (
    <header className="mb-6">
      <Eyebrow>
        Step {index + 1} of {STEPS.length} · {STEPS[index].label}
      </Eyebrow>
      <h1 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight text-ink-900 sm:text-[32px]">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-600">{lead}</p>
    </header>
  );
}

export default function DemoJourney() {
  const [step, setStep] = useState<StepId>("welcome");
  const [visited, setVisited] = useState<StepId[]>(["welcome"]);
  const [cart, setCart] = useState<Record<string, number>>({ ...INITIAL_CART });
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [kitchenStatus, setKitchenStatus] = useState<KitchenStatus>("NEW");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("UPI");
  const [payment, setPayment] = useState<PaymentMode | null>(null);
  const [stock, setStock] = useState<Record<string, number>>(() =>
    Object.fromEntries(INITIAL_STOCK.map((item) => [item.id, item.qty])),
  );
  const [stockMoves, setStockMoves] = useState(0);

  useEffect(() => {
    document.title = "KAROBIX Demo | Guided restaurant walkthrough";
  }, []);

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const go = (id: StepId) => {
    setVisited((prev) => (prev.includes(step) ? prev : [...prev, step]));
    setStep(id);
    window.scrollTo({ top: 0 });
  };

  const resetAll = () => {
    setStep("welcome");
    setVisited(["welcome"]);
    setCart({ ...INITIAL_CART });
    setOrderPlaced(false);
    setOrderError(null);
    setKitchenStatus("NEW");
    setPaymentMode("UPI");
    setPayment(null);
    setStock(Object.fromEntries(INITIAL_STOCK.map((item) => [item.id, item.qty])));
    setStockMoves(0);
    window.scrollTo({ top: 0 });
  };

  const lines = useMemo(
    () =>
      MENU.filter((item) => (cart[item.id] ?? 0) > 0).map((item) => {
        const qty = cart[item.id] ?? 0;
        return { ...item, qty, amount: item.price * qty };
      }),
    [cart],
  );
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + tax;
  const paid = payment !== null;
  const lowStockCount = INITIAL_STOCK.filter((item) => (stock[item.id] ?? 0) < item.par).length;

  const changeQty = (id: string, delta: number) => {
    setOrderError(null);
    setCart((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
    // Changing items after the ticket was sent puts a fresh ticket in the kitchen and clears the bill.
    if (orderPlaced) {
      setKitchenStatus("NEW");
      setPayment(null);
    }
  };

  const placeOrder = () => {
    if (itemCount === 0) {
      setOrderError("Add at least one item from the menu first.");
      return;
    }
    setOrderError(null);
    if (orderPlaced) {
      go("kitchen");
      return;
    }
    setOrderPlaced(true);
    setKitchenStatus("NEW");
    setPayment(null);
    go("kitchen");
  };

  const advanceKitchen = () => {
    if (kitchenStatus === "NEW") setKitchenStatus("PREPARING");
    else if (kitchenStatus === "PREPARING") setKitchenStatus("READY");
    else if (kitchenStatus === "READY") setKitchenStatus("SERVED");
  };

  const adjustStock = (id: string, delta: number) => {
    const item = INITIAL_STOCK.find((s) => s.id === id);
    if (!item) return;
    setStock((prev) => {
      const current = prev[id] ?? 0;
      const next = Math.max(0, Math.round((current + delta) * 100) / 100);
      return { ...prev, [id]: next };
    });
    setStockMoves((n) => n + 1);
  };

  const sampleStatus = !orderPlaced
    ? "Sample order not started"
    : paid
      ? `Table T-04 · ${itemCount} items · Paid by ${payment}`
      : `Table T-04 · ${itemCount} items · ${KITCHEN_LABEL[kitchenStatus]}`;

  const openSample = () => {
    if (!orderPlaced) go("order");
    else if (paid) go("bill");
    else if (kitchenStatus === "SERVED") go("bill");
    else go("kitchen");
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink-900">
      <header className="sticky top-0 z-30 border-b border-line bg-[#fffaf4]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button type="button" onClick={() => go("welcome")} className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
            <img src="/brand/karobix-mark.svg" alt="" width={34} height={34} className="h-[34px] w-[34px] shrink-0" />
            <span className="leading-tight">
              <span className="block text-[15px] font-extrabold tracking-[0.08em] text-ink-900">KAROBIX</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Guided demo</span>
            </span>
          </button>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex">
              <SampleBadge />
            </span>
            <a href={MARKETING_SITE_ORIGIN} target="_blank" rel="noreferrer" className="hidden min-h-[40px] items-center gap-1 text-xs font-semibold text-ink-600 hover:text-ink-900 md:inline-flex">
              karobix.in <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <button type="button" onClick={resetAll} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-line bg-white px-3 text-xs font-semibold text-ink-700 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start over
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Demo steps" className="border-b border-line bg-white">
        <ol className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-3 py-2 sm:px-6">
          {STEPS.map((s, i) => {
            const active = s.id === step;
            const done = visited.includes(s.id) && !active;
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => go(s.id)}
                  aria-current={active ? "step" : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-[8px] px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                    active ? "bg-brand-100 text-ink-900" : "text-ink-600 hover:bg-brand-50 hover:text-ink-900"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                      active ? "bg-brand-500 text-[#211e1b]" : done ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-600"
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
        {step === "welcome" && (
          <section className="grid gap-6 lg:grid-cols-[1.12fr_0.88fr] lg:items-center">
            <div>
              <Eyebrow>KAROBIX · Guided product demo</Eyebrow>
              <h1 className="mt-3 max-w-2xl text-[34px] font-extrabold leading-[1.08] tracking-tight text-ink-900 sm:text-[46px]">
                See a restaurant service run, step by step.
              </h1>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink-600">
                Follow one table order from the first tap to the kitchen, the bill and the stock update.
                It takes about three minutes. No signup. Synthetic data only.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button type="button" onClick={() => go("overview")} className={btnPrimary}>
                  Start guided demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => go("contact")} className={btnSecondary}>
                  Skip to contact
                </button>
              </div>
              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {[
                  { icon: UtensilsCrossed, title: "Fast table ordering", text: "Waiter picks a table, adds dishes and sends one clear ticket." },
                  { icon: ChefHat, title: "Kitchen without confusion", text: "Tickets move from new to preparing, ready and served." },
                  { icon: ReceiptText, title: "Bills guests understand", text: "Items, GST and total on one screen, with simple payment records." },
                  { icon: Package, title: "Stock that stays current", text: "See usage, restock and low-stock warnings at a glance." },
                ].map((item) => (
                  <li key={item.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-100 text-brand-800">
                      <item.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-ink-900">{item.title}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <Panel>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-bold text-ink-900">Demo Kitchen</div>
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Hyderabad · Main branch
                  </div>
                </div>
                <SampleBadge />
              </div>
              <div className="mt-4 rounded-[10px] border border-line bg-canvas p-4">
                <div className="text-[11px] font-bold uppercase tracking-wide text-muted">What you will do</div>
                <ol className="mt-3 space-y-3">
                  {[
                    { id: "overview" as StepId, title: "Sample overview", text: "Read today's sales, open tables and top dishes." },
                    { id: "order" as StepId, title: "Take an order", text: "Build a table order and send it to the kitchen." },
                    { id: "kitchen" as StepId, title: "Run the kitchen ticket", text: "Accept, prepare, mark ready and serve." },
                    { id: "bill" as StepId, title: "Make the bill", text: "Check GST and record how the guest paid." },
                    { id: "inventory" as StepId, title: "Update stock", text: "Record use, restock and see a low-stock warning." },
                    { id: "contact" as StepId, title: "Talk to KAROBIX", text: "Start a conversation about your restaurant." },
                  ].map((item, i) => (
                    <li key={item.id} className="flex gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-ink-700 ring-1 ring-line">
                        {i + 1}
                      </span>
                      <span>
                        <span className="block text-[13px] font-bold text-ink-900">{item.title}</span>
                        <span className="block text-xs leading-relaxed text-muted">{item.text}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                Nothing here creates an account, saves to a real restaurant, or moves money.
              </p>
            </Panel>
          </section>
        )}

        {step === "overview" && (
          <>
            <StepHeader
              step="overview"
              title="The service at a glance"
              lead="A manager opens one screen at the start of service: sales, orders, open tables and the dishes that are selling. These numbers are fixed sample data."
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Net sales today", value: "₹24,860", hint: "46 bills · sample" },
                { label: "Orders today", value: "46", hint: "Dine-in and takeaway" },
                { label: "Average bill", value: "₹540", hint: "Per paid bill" },
                { label: "Tables open", value: "3", hint: "Of 18 tables" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-[14px] border border-line bg-white p-4 shadow-[0_1px_3px_rgba(41,37,33,0.04)]">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{stat.label}</div>
                  <div className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink-900">{stat.value}</div>
                  <div className="mt-1 text-[11.5px] text-muted">{stat.hint}</div>
                </div>
              ))}
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_0.9fr]">
              <Panel>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-ink-900">Sales through the day</h2>
                  <SampleBadge>Sample pattern</SampleBadge>
                </div>
                <div className="mt-5 space-y-3">
                  {[
                    { label: "12 pm – 3 pm", value: 24 },
                    { label: "3 pm – 6 pm", value: 12 },
                    { label: "6 pm – 9 pm", value: 42 },
                    { label: "9 pm – close", value: 22 },
                  ].map((slot) => (
                    <div key={slot.label} className="grid grid-cols-[92px_1fr_44px] items-center gap-3">
                      <span className="text-xs text-muted">{slot.label}</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-canvas">
                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${(slot.value / 42) * 100}%` }} />
                      </span>
                      <span className="text-right text-xs font-semibold text-ink-800">{slot.value}%</span>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-[11px] leading-relaxed text-muted">In the real app this chart is calculated from the day's actual bills, not a fixed picture.</p>
              </Panel>

              <Panel>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-ink-900">Your guided sample</h2>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-800">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Table T-04
                  </span>
                </div>
                <p className="mt-3 text-sm font-semibold text-ink-900">{sampleStatus}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  {orderPlaced
                    ? paid
                      ? "The guest has paid and the bill is closed in this sample."
                      : kitchenStatus === "SERVED"
                        ? "The kitchen has served the ticket. Next, record the payment on the bill."
                        : "The kitchen ticket is in progress. Move it to served, then make the bill."
                    : "Start with a table order. The sample has Butter Chicken, two Butter Naans and a Mango Lassi ready to send."}
                </p>
                <button type="button" onClick={openSample} className={`${btnPrimary} mt-5 w-full sm:w-auto`}>
                  {orderPlaced ? (paid || kitchenStatus === "SERVED" ? "Open sample bill" : "Open kitchen ticket") : "Take a sample order"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="mt-5 border-t border-line pt-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Top sellers today · sample</div>
                  <ul className="mt-2.5 space-y-2">
                    {[
                      { name: "Mango Lassi", qty: 19 },
                      { name: "Butter Chicken", qty: 14 },
                      { name: "Veg Dum Biryani", qty: 11 },
                    ].map((item) => (
                      <li key={item.name} className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="text-ink-800">{item.name}</span>
                        <span className="font-semibold text-muted">{item.qty} sold</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Panel>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => go("welcome")} className={btnGhost}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
              </button>
              <button type="button" onClick={() => go("order")} className={btnPrimary}>
                Take a sample order <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </>
        )}

        {step === "order" && (
          <>
            <StepHeader
              step="order"
              title="Take an order at table T-04"
              lead="A waiter selects the table, taps in dishes and sends one ticket to the kitchen. Change quantities to see the total update. This sample keeps everything in your browser."
            />
            <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-4">
                {CATEGORIES.map((category) => (
                  <Panel key={category} className="!p-0">
                    <div className="flex items-center justify-between border-b border-line px-5 py-3">
                      <h2 className="text-sm font-bold text-ink-900">{category}</h2>
                      <span className="text-[11px] text-muted">{MENU.filter((m) => m.category === category).length} dishes · sample menu</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {MENU.filter((m) => m.category === category).map((item) => {
                        const qty = cart[item.id] ?? 0;
                        return (
                          <li key={item.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <VegMark veg={item.veg} />
                              <div className="min-w-0">
                                <div className="text-[13.5px] font-bold text-ink-900">{item.name}</div>
                                <div className="mt-0.5 text-xs text-muted">{item.note}</div>
                                <div className="mt-1 text-[13px] font-semibold text-ink-800">{rs(item.price)}</div>
                              </div>
                            </div>
                            {qty > 0 ? (
                              <div className="flex shrink-0 items-center gap-1 self-start sm:self-center">
                                <button
                                  type="button"
                                  onClick={() => changeQty(item.id, -1)}
                                  aria-label={`Remove one ${item.name}`}
                                  className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                                >
                                  <Minus className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <span className="w-8 text-center text-sm font-bold text-ink-900" aria-label={`${item.name} quantity ${qty}`}>{qty}</span>
                                <button
                                  type="button"
                                  onClick={() => changeQty(item.id, 1)}
                                  aria-label={`Add one ${item.name}`}
                                  className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-line-strong bg-white text-ink-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                                >
                                  <Plus className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <button type="button" onClick={() => changeQty(item.id, 1)} className={`${btnSmall} self-start sm:self-center`}>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </Panel>
                ))}
              </div>

              <div className="lg:sticky lg:top-24 lg:self-start">
                <Panel>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-ink-900">Order summary</h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" /> Table T-04 · 2 guests</span>
                      </div>
                    </div>
                    <span className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-ink-600">Dine-in</span>
                  </div>

                  {lines.length === 0 ? (
                    <p className="mt-4 rounded-[10px] border border-dashed border-line-strong bg-canvas p-4 text-xs leading-relaxed text-muted">
                      No items yet. Add a dish from the menu to build the sample order.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-line border-y border-line">
                      {lines.map((line) => (
                        <li key={line.id} className="flex items-start justify-between gap-3 py-2.5 text-[13px]">
                          <span className="min-w-0 text-ink-800">
                            <span className="font-semibold text-ink-900">{line.qty} ×</span> {line.name}
                          </span>
                          <span className="shrink-0 font-semibold text-ink-900">{rs(line.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <dl className="mt-3 space-y-1.5 text-[13px]">
                    <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium text-ink-900">{rs(subtotal)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">GST 5%</dt><dd className="font-medium text-ink-900">{rs(tax)}</dd></div>
                    <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold"><dt>Total</dt><dd>{rs(total)}</dd></div>
                  </dl>

                  {orderPlaced && <p className="mt-3 rounded-[8px] bg-emerald-50 px-3 py-2 text-[11.5px] leading-relaxed text-emerald-800">Ticket sent to the kitchen. Changing an item resets the sample ticket and bill.</p>}
                  {orderError && <p role="alert" className="mt-3 rounded-[8px] bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800">{orderError}</p>}

                  <button type="button" onClick={placeOrder} disabled={itemCount === 0} className={`${btnPrimary} mt-4 w-full`}>
                    {orderPlaced ? "Open kitchen ticket" : "Send order to kitchen"} <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                    In KAROBIX Go this order syncs to the server and prints a KOT. Here it stays in this page only.
                  </p>
                </Panel>
              </div>
            </div>

            <div className="mt-6">
              <button type="button" onClick={() => go("overview")} className={btnGhost}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to overview
              </button>
            </div>
          </>
        )}

        {step === "kitchen" && (
          <>
            <StepHeader
              step="kitchen"
              title="The kitchen sees a clear ticket"
              lead="Each item goes to its station. The kitchen accepts the ticket, marks it ready and serves it. Tap the button to move the sample ticket through the service."
            />
            {!orderPlaced ? (
              <Panel className="mx-auto max-w-xl text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] bg-brand-100 text-brand-800">
                  <ChefHat className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-base font-bold text-ink-900">No ticket in the kitchen yet</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">Send the sample order from the Order step to create a kitchen ticket.</p>
                <button type="button" onClick={() => go("order")} className={`${btnPrimary} mt-5`}>
                  Build a sample order <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </Panel>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
                <Panel className="!p-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Kitchen order ticket</div>
                      <h2 className="mt-0.5 text-base font-extrabold text-ink-900">KOT-014 · Table T-04</h2>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                      kitchenStatus === "NEW" ? "bg-blue-50 text-blue-700"
                        : kitchenStatus === "PREPARING" ? "bg-amber-50 text-amber-800"
                          : kitchenStatus === "READY" ? "bg-emerald-50 text-emerald-700"
                            : "bg-ink-100 text-ink-700"
                    }`}>
                      {KITCHEN_LABEL[kitchenStatus]}
                    </span>
                  </div>
                  <div className="px-5 py-2 text-[11.5px] text-muted">2 guests · Dine-in · Received just now · sample</div>
                  <ul className="divide-y divide-line border-t border-line">
                    {lines.map((line) => (
                      <li key={line.id} className="flex items-center justify-between gap-3 px-5 py-3">
                        <span className="flex min-w-0 items-center gap-3 text-[13.5px] text-ink-900">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-canvas text-xs font-bold ring-1 ring-line">{line.qty}</span>
                          <span className="font-semibold">{line.name}</span>
                        </span>
                        <span className="shrink-0 rounded-full border border-line bg-canvas px-2 py-0.5 text-[10px] font-semibold text-ink-600">
                          {STATION_BY_CATEGORY[line.category]}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="border-t border-line px-5 py-3 text-[11px] leading-relaxed text-muted">
                    Stations: Main Kitchen, Beverages, Bakery and Desserts. In the real app the ticket appears on the right station screen at once.
                  </div>
                </Panel>

                <div className="space-y-5">
                  <Panel>
                    <h2 className="text-sm font-bold text-ink-900">Ticket progress</h2>
                    <ol className="mt-4 grid grid-cols-4 gap-1.5">
                      {KITCHEN_STAGES.map((stage, i) => {
                        const currentIndex = KITCHEN_STAGES.findIndex((s) => s.id === kitchenStatus);
                        const reached = i <= currentIndex;
                        return (
                          <li key={stage.id} className="text-center">
                            <div className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                              reached ? "bg-brand-500 text-[#211e1b]" : "bg-ink-100 text-ink-500"
                            }`}>
                              {reached ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
                            </div>
                            <div className={`mt-1.5 text-[11px] font-semibold ${stage.id === kitchenStatus ? "text-ink-900" : "text-muted"}`}>{stage.label}</div>
                          </li>
                        );
                      })}
                    </ol>
                  </Panel>

                  <Panel>
                    <h2 className="text-sm font-bold text-ink-900">Kitchen action</h2>
                    {kitchenStatus === "NEW" && <p className="mt-1.5 text-xs leading-relaxed text-muted">A new ticket has arrived. Accept it to start cooking.</p>}
                    {kitchenStatus === "PREPARING" && <p className="mt-1.5 text-xs leading-relaxed text-muted">The kitchen is cooking. Mark ready when every item is plated.</p>}
                    {kitchenStatus === "READY" && <p className="mt-1.5 text-xs leading-relaxed text-muted">The ticket is ready. The waiter can pick it up and serve the table.</p>}
                    {kitchenStatus === "SERVED" && <p className="mt-1.5 text-xs leading-relaxed text-muted">The ticket is served and closed. Next, prepare and settle the bill.</p>}
                    {kitchenStatus !== "SERVED" ? (
                      <button type="button" onClick={advanceKitchen} className={`${btnPrimary} mt-4 w-full`}>
                        {kitchenStatus === "NEW" ? "Accept order" : kitchenStatus === "PREPARING" ? "Mark ready" : "Mark served"}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <button type="button" onClick={() => go("bill")} className={`${btnPrimary} mt-4 w-full`}>
                        Go to bill <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => go("order")} className={`${btnGhost} mt-2 w-full`}>
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to order
                    </button>
                  </Panel>
                </div>
              </div>
            )}
          </>
        )}

        {step === "bill" && (
          <>
            <StepHeader
              step="bill"
              title="A bill the guest can read"
              lead="The bill shows each item, quantity, GST and the total. Record how the guest paid. KAROBIX records payments taken outside the app — this sample moves no money."
            />
            {!orderPlaced ? (
              <Panel className="mx-auto max-w-xl text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] bg-brand-100 text-brand-800">
                  <ReceiptText className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-3 text-base font-bold text-ink-900">No order ready for billing</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">Create and send a sample order first, then come back to make the bill.</p>
                <button type="button" onClick={() => go("order")} className={`${btnPrimary} mt-5`}>
                  Build a sample order <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </Panel>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[1.02fr_0.98fr]">
                <Panel className="!p-0">
                  <div className="border-b border-line px-5 py-4 text-center">
                    <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-700">Tax invoice · sample</div>
                    <h2 className="mt-1 text-lg font-extrabold text-ink-900">Demo Kitchen</h2>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      Hyderabad, Telangana · GSTIN 36AABCD1234F1Z5 (sample)<br />FSSAI licence and real address shown on a live bill.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-line bg-canvas px-5 py-2.5 text-[11.5px] text-muted">
                    <span>Bill no: <strong className="font-semibold text-ink-800">INV-DEMO-0042</strong></span>
                    <span>Table T-04 · 2 guests</span>
                    <span>Today · sample</span>
                  </div>
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-line text-[10.5px] uppercase tracking-wide text-muted">
                        <th scope="col" className="px-5 py-2.5 font-semibold">Item</th>
                        <th scope="col" className="px-2 py-2.5 text-center font-semibold">Qty</th>
                        <th scope="col" className="px-2 py-2.5 text-right font-semibold">Rate</th>
                        <th scope="col" className="px-5 py-2.5 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-5 py-2.5 font-medium text-ink-900">{line.name}</td>
                          <td className="px-2 py-2.5 text-center text-ink-700">{line.qty}</td>
                          <td className="px-2 py-2.5 text-right text-ink-700">{rs(line.price)}</td>
                          <td className="px-5 py-2.5 text-right font-semibold text-ink-900">{rs(line.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <dl className="space-y-1.5 border-t border-line px-5 py-4 text-[13px]">
                    <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium text-ink-900">{rs(subtotal)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">GST 5%</dt><dd className="font-medium text-ink-900">{rs(tax)}</dd></div>
                    <div className="flex justify-between border-t border-line pt-2 text-lg font-extrabold text-ink-900"><dt>Grand total</dt><dd>{rs(total)}</dd></div>
                  </dl>
                  <p className="border-t border-line px-5 py-3 text-center text-[11px] text-muted">Thank you · This is a sample bill.</p>
                </Panel>

                <div className="space-y-5">
                  {paid ? (
                    <Panel>
                      <div className="flex items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div>
                          <h2 className="text-base font-bold text-ink-900">Payment recorded</h2>
                          <p className="mt-0.5 text-xs leading-relaxed text-muted">The bill is closed in this guided sample.</p>
                        </div>
                      </div>
                      <dl className="mt-4 space-y-2 rounded-[10px] border border-line bg-canvas p-4 text-[13px]">
                        <div className="flex justify-between"><dt className="text-muted">Bill</dt><dd className="font-semibold text-ink-900">INV-DEMO-0042</dd></div>
                        <div className="flex justify-between"><dt className="text-muted">Payment mode</dt><dd className="font-semibold text-ink-900">{payment}</dd></div>
                        <div className="flex justify-between"><dt className="text-muted">Amount received</dt><dd className="font-semibold text-ink-900">{rs(total)}</dd></div>
                        <div className="flex justify-between"><dt className="text-muted">Amount remaining</dt><dd className="font-semibold text-emerald-700">₹0</dd></div>
                        <div className="flex justify-between border-t border-line pt-2"><dt className="text-muted">Payment status</dt><dd className="font-bold text-emerald-700">Paid</dd></div>
                      </dl>
                      <p className="mt-3 rounded-[8px] bg-amber-50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-800">
                        Sample payment record only. No real money moved and no payment gateway was contacted.
                      </p>
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={() => setPayment(null)} className={`${btnSecondary} flex-1`}>Undo sample payment</button>
                        <button type="button" onClick={() => go("inventory")} className={`${btnPrimary} flex-1`}>
                          Continue to inventory <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </Panel>
                  ) : (
                    <Panel>
                      <h2 className="text-base font-bold text-ink-900">Record payment</h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        Choose how the guest paid. In KAROBIX this records a payment staff already received. It is not a gateway charge.
                      </p>
                      <div className="mt-4 grid gap-2" role="group" aria-label="Payment mode">
                        {PAYMENT_MODES.map((mode) => {
                          const active = paymentMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setPaymentMode(mode.id)}
                              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                                active ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:bg-brand-50/60"
                              }`}
                            >
                              <span>
                                <span className="block text-[13.5px] font-bold text-ink-900">{mode.label}</span>
                                <span className="mt-0.5 block text-[11px] text-muted">{mode.hint}</span>
                              </span>
                              <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${active ? "border-brand-600 bg-brand-500 text-[#211e1b]" : "border-line-strong"}`}>
                                {active && <Check className="h-3 w-3" aria-hidden="true" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-[13px]">
                        <div className="flex justify-between"><dt className="text-muted">Amount to receive</dt><dd className="font-bold text-ink-900">{rs(total)}</dd></div>
                        <div className="flex justify-between"><dt className="text-muted">Amount remaining after payment</dt><dd className="font-semibold text-emerald-700">₹0</dd></div>
                      </dl>
                      <button type="button" onClick={() => setPayment(paymentMode)} className={`${btnPrimary} mt-4 w-full`}>
                        <CreditCard className="h-4 w-4" aria-hidden="true" /> Record {PAYMENT_MODES.find((m) => m.id === paymentMode)?.label} payment
                      </button>
                      <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                        The full product also supports split payments, partial payments, refund records and printed GST invoices.
                      </p>
                    </Panel>
                  )}

                  <Panel>
                    <h2 className="text-sm font-bold text-ink-900">What the guest sees</h2>
                    <ul className="mt-2.5 space-y-1.5 text-[12.5px] text-ink-600">
                      <li>• Each dish, quantity and price</li>
                      <li>• Tax shown separately</li>
                      <li>• One clear grand total</li>
                      <li>• Payment status: unpaid or paid</li>
                    </ul>
                  </Panel>
                </div>
              </div>
            )}
            <div className="mt-6">
              <button type="button" onClick={() => go("kitchen")} className={btnGhost}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to kitchen
              </button>
            </div>
          </>
        )}

        {step === "inventory" && (
          <>
            <StepHeader
              step="inventory"
              title="Stock stays current"
              lead="Record usage or restock an item below. Stock under its par level is marked low. In the real app, recorded sales and recipes move stock automatically."
            />
            <Panel className="!p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-ink-900">Stock room · Demo Kitchen</h2>
                  <p className="mt-0.5 text-[11px] text-muted">Synthetic items and quantities · {stockMoves} sample movement{stockMoves === 1 ? "" : "s"} recorded</p>
                </div>
                {lowStockCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                    {lowStockCount} low stock
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                    All above par
                  </span>
                )}
              </div>
              <ul className="divide-y divide-line">
                {INITIAL_STOCK.map((item) => {
                  const qty = stock[item.id] ?? 0;
                  const low = qty < item.par;
                  const barPct = Math.min(100, Math.round((qty / (item.par * 2)) * 100));
                  return (
                    <li key={item.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13.5px] font-bold text-ink-900">{item.name}</span>
                          {low ? (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">Low stock</span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">In stock</span>
                          )}
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-lg font-extrabold text-ink-900">{qty.toLocaleString("en-IN")} {item.unit}</span>
                          <span className="text-[11px] text-muted">par level {item.par} {item.unit}</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-canvas ring-1 ring-line" aria-hidden="true">
                          <span className={`block h-full rounded-full ${low ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${barPct}%` }} />
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button type="button" onClick={() => adjustStock(item.id, -item.step)} disabled={qty <= 0} className={btnSmall}>
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" /> Use {item.step} {item.unit}
                        </button>
                        <button type="button" onClick={() => adjustStock(item.id, item.step)} className={btnSmall}>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Restock {item.step} {item.unit}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => go("bill")} className={btnGhost}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to bill
              </button>
              <button type="button" onClick={() => go("contact")} className={btnPrimary}>
                Continue to contact <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-muted">
              In the real app, every stock movement is logged with the item, quantity, user and time, and low-stock items can trigger purchase orders to suppliers.
            </p>
          </>
        )}

        {step === "contact" && (
          <>
            <StepHeader
              step="contact"
              title="That is KAROBIX in one short service"
              lead="You saw the core loop: order, kitchen, bill, payment record and stock. KAROBIX sets up each restaurant personally, around how your team already works."
            />
            <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
              <Panel>
                <h2 className="text-sm font-bold text-ink-900">Your walkthrough</h2>
                <ul className="mt-3 divide-y divide-line border-y border-line">
                  {[
                    { label: "Restaurant overview", done: visited.includes("overview"), detail: "Sample sales, tables and top dishes" },
                    { label: "Table order", done: orderPlaced, detail: orderPlaced ? `${itemCount} items · Table T-04` : "Not sent" },
                    { label: "Kitchen ticket", done: visited.includes("kitchen") && orderPlaced, detail: orderPlaced ? KITCHEN_LABEL[kitchenStatus] : "Not started" },
                    { label: "Bill and payment", done: paid, detail: paid ? `Paid by ${payment} · ${rs(total)}` : orderPlaced ? "Not recorded yet" : "Not started" },
                    { label: "Stock update", done: stockMoves > 0, detail: stockMoves > 0 ? `${stockMoves} sample movement${stockMoves === 1 ? "" : "s"}` : "No movements yet" },
                  ].map((row) => (
                    <li key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${row.done ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-400"}`}>
                          {row.done ? <Check className="h-3 w-3" aria-hidden="true" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
                        </span>
                        <span className="text-[13px] font-semibold text-ink-900">{row.label}</span>
                      </span>
                      <span className="text-right text-[11.5px] text-muted">{row.detail}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={resetAll} className={`${btnSecondary} mt-4`}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Start over
                </button>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  No account or restaurant data was created. This guided demo uses fixed synthetic data and runs only in your browser.
                </p>
              </Panel>

              <Panel className="bg-white">
                <Eyebrow>Talk to KAROBIX</Eyebrow>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-ink-900">See this with your own menu.</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">
                  We will talk through your service style, map your menu and show KAROBIX with your dishes. No public signup — every restaurant is set up with our team.
                </p>
                <div className="mt-5 flex flex-col gap-2.5">
                  <a href={`${MARKETING_SITE_ORIGIN}/book-demo`} target="_blank" rel="noreferrer" className={btnPrimary}>
                    Book a demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <a href={`${MARKETING_SITE_ORIGIN}/contact`} target="_blank" rel="noreferrer" className={btnSecondary}>
                    Send a message <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                </div>
                <div className="mt-5 space-y-2 rounded-[10px] border border-line bg-canvas p-4 text-[13px]">
                  <a href={`mailto:${CONTACT_EMAIL}`} className="flex items-center gap-2 font-semibold text-ink-900 hover:text-brand-700">
                    <Mail className="h-4 w-4 text-brand-700" aria-hidden="true" /> {CONTACT_EMAIL}
                  </a>
                  <a href={CONTACT_PHONE_HREF} className="flex items-center gap-2 font-semibold text-ink-900 hover:text-brand-700">
                    <Phone className="h-4 w-4 text-brand-700" aria-hidden="true" /> {CONTACT_PHONE}
                  </a>
                  <a href={MARKETING_SITE_ORIGIN} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-xs text-muted hover:text-ink-900">
                    <BadgeCheck className="h-4 w-4 text-brand-700" aria-hidden="true" /> karobix.in
                  </a>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  Payments in this demo are records only. Live payment-gateway settlement is not offered. {BRAND.name} is a product name.
                </p>
              </Panel>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="flex items-center gap-2">
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            {BRAND.name} · Restaurant operating system · Guided demo with synthetic data only.
          </span>
          <a href={MARKETING_SITE_ORIGIN} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-ink-700 hover:text-ink-900">
            karobix.in <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
