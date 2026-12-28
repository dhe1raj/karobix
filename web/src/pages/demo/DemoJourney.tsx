import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  ListChecks,
  Play,
  Presentation,
  RotateCcw,
  Sparkles,
  Users,
} from "lucide-react";
import { BRAND, MARKETING_SITE_ORIGIN } from "../../config";
import {
  PRESENTER_STOPS,
  ROLES,
  ROLE_BY_ID,
  ROLE_GROUP_LABELS,
  SELF_CHAPTERS,
  type RoleGroup,
  type RoleId,
  type RoleInfo,
} from "./demoData";
import { DemoProvider, findTicketForOrder, useDemo } from "./demoStore";
import {
  Badge,
  btnGhost,
  btnPrimary,
  btnSecondary,
  btnSmall,
  Callout,
  Eyebrow,
  inputCls,
  Panel,
  PrintPreviewPanel,
  RoleMark,
  SampleBadge,
  StatCard,
} from "./demoWidgets";
import {
  AuditTrailScreen,
  BillWorkspace,
  DashboardScreen,
  InvoiceListScreen,
  KitchenBoardScreen,
  OrdersListScreen,
  PaymentHistoryScreen,
  TablesScreen,
} from "./demoScreens";
import {
  BranchesPanel,
  ExpensesPanel,
  MenuManager,
  PreferencesPanel,
  RecipeImpact,
  ReportsScreen,
  StockAdjustmentPanel,
  StockMovements,
  StockOverview,
  SupplierPurchases,
  TeamPanel,
} from "./demoAdminScreens";
import {
  ImplementationDiscovery,
  ImplementationHandover,
  ImplementationKitchenPrint,
  ImplementationRehearsal,
  InvitationWorkflow,
  OnboardingPipeline,
  PlatformPeoplePanel,
  TenantIsolationPanel,
  TenantProvisioning,
} from "./demoPlatformScreens";
import { OrderComposer } from "./demoWidgets";

// ---------------------------------------------------------------------------
// Routing helpers
// ---------------------------------------------------------------------------

function readPath(): string {
  const p = window.location.pathname.replace(/\/+$/, "");
  return p === "" ? "/" : p;
}

function useRoute() {
  const [path, setPath] = useState(readPath);
  useEffect(() => {
    const onChange = () => setPath(readPath());
    window.addEventListener("popstate", onChange);
    return () => window.removeEventListener("popstate", onChange);
  }, []);
  const navigate = useCallback((to: string) => {
    if (to === readPath()) return;
    window.history.pushState({}, "", to);
    setPath(readPath());
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);
  return { path, navigate };
}

const ACTORS: Record<RoleId, { actor: string; roleLabel: string }> = {
  platform_admin: { actor: "Meera Krishnan", roleLabel: "Platform Administrator" },
  implementation_specialist: { actor: "Kiran Desai", roleLabel: "Implementation Specialist" },
  owner: { actor: "Rajesh Sharma", roleLabel: "Company Owner" },
  admin: { actor: "Ritu Shah", roleLabel: "Company Administrator" },
  accountant: { actor: "Neha Menon", roleLabel: "Accountant" },
  auditor: { actor: "Sanjay Gupta", roleLabel: "Auditor" },
  branch_manager: { actor: "Priya Reddy", roleLabel: "Branch Manager" },
  cashier: { actor: "Kavya Nair", roleLabel: "Cashier" },
  waiter: { actor: "Arjun Kumar", roleLabel: "Waiter" },
  kitchen: { actor: "Chef Suresh", roleLabel: "Kitchen Staff" },
  inventory_manager: { actor: "Ramesh Iyer", roleLabel: "Inventory Manager" },
};

// ---------------------------------------------------------------------------
// Shared interactive blocks
// ---------------------------------------------------------------------------

function WaiterOrderFlow({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state } = useDemo();
  const [tableId, setTableId] = useState<string | null>(null);
  const table = state.tables.find((t) => t.id === tableId) ?? null;
  return (
    <div className="space-y-4">
      <Panel title="1 · Choose a table" subtitle="Select a free or occupied table to start or add to its order.">
        <TablesScreen selectable selectedTableId={tableId} onSelect={(id) => setTableId(id)} actor={actor} actorRole={actorRole} />
      </Panel>
      {table ? (
        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12.5px] font-bold text-ink-800">Ordering for Table {table.number} · {table.seats} seats · {table.area}</div>
            <button type="button" onClick={() => setTableId(null)} className={btnSmall}>Change table</button>
          </div>
          <OrderComposer tableId={table.id} tableNumber={table.number} orderType="DINE_IN" channel="WAITER" waiterName={actor} actor={actor} actorRole={actorRole} />
        </div>
      ) : (
        <Callout tone="info" title="Pick a table above">The menu opens after you choose a table. The kitchen ticket shows the table number, dishes, modifiers and notes.</Callout>
      )}
    </div>
  );
}

function CounterOrderFlow({ actor, actorRole }: { actor: string; actorRole: string }) {
  return (
    <OrderComposer
      tableId={null}
      tableNumber={null}
      orderType="TAKEAWAY"
      channel="COUNTER"
      waiterName={null}
      actor={actor}
      actorRole={actorRole}
      ctaLabel="Send takeaway order to kitchen"
    />
  );
}

function PrintBoth({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state } = useDemo();
  const invoice = state.invoices.find((i) => i.status === "PAID") ?? state.invoices[0];
  const ticket = state.tickets.find((t) => t.status !== "SERVED") ?? state.tickets[0];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Customer receipt" subtitle="What the guest takes away. Shows tax and payment.">
        <PrintPreviewPanel kind="receipt" invoiceId={invoice?.id} actor={actor} actorRole={actorRole} defaultWidth={state.settings.printerWidth} compact />
      </Panel>
      <Panel title="Kitchen order ticket (KOT)" subtitle="What the kitchen cooks from. Never shows prices.">
        <PrintPreviewPanel kind="kot" ticketId={ticket?.id} actor={actor} actorRole={actorRole} defaultWidth={state.settings.printerWidth} compact />
      </Panel>
    </div>
  );
}

function KotPreview({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state } = useDemo();
  const ticket = state.tickets.find((t) => t.status !== "SERVED") ?? state.tickets[0];
  return <PrintPreviewPanel kind="kot" ticketId={ticket?.id} actor={actor} actorRole={actorRole} defaultWidth={state.settings.printerWidth} />;
}

function ReceiptPreview({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state } = useDemo();
  const invoice = state.invoices.find((i) => i.status === "PAID") ?? state.invoices[0];
  return <PrintPreviewPanel kind="receipt" invoiceId={invoice?.id} actor={actor} actorRole={actorRole} defaultWidth={state.settings.printerWidth} />;
}

function FocusedKitchen({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state } = useDemo();
  const ticket = state.tickets.find((t) => t.status !== "SERVED") ?? state.tickets[0];
  return <KitchenBoardScreen actor={actor} actorRole={actorRole} focusTicketId={ticket?.id} compact showFilter={false} />;
}

/** Renders the interactive screen for a step. */
function ScreenView({ screen, roleId, navigate }: { screen: string; roleId: RoleId; navigate: (to: string) => void }) {
  const { state } = useDemo();
  const { actor, roleLabel } = ACTORS[roleId];
  const firstOrder = state.orders.find((o) => !["PAID", "CANCELLED"].includes(o.status));
  switch (screen) {
    case "dashboard":
      return <DashboardScreen persona={roleId} />;
    case "preferences":
      return <PreferencesPanel actor={actor} actorRole={roleLabel} allowEdit={roleId !== "auditor"} />;
    case "preferences-readonly":
      return <PreferencesPanel actor={actor} actorRole={roleLabel} allowEdit={false} showBusiness={false} />;
    case "menu":
      return <MenuManager actor={actor} actorRole={roleLabel} allowAdd={["owner", "admin"].includes(roleId)} />;
    case "team":
      return <TeamPanel actor={actor} actorRole={roleLabel} allowAdd={["owner", "admin"].includes(roleId)} />;
    case "branches":
      return <BranchesPanel actor={actor} actorRole={roleLabel} allowAdd={["owner", "admin"].includes(roleId)} />;
    case "tables":
      return <TablesScreen allowManage={roleId === "branch_manager"} actor={actor} actorRole={roleLabel} />;
    case "waiter-order":
      return <WaiterOrderFlow actor={actor} actorRole={roleLabel} />;
    case "counter-order":
      return <CounterOrderFlow actor={actor} actorRole={roleLabel} />;
    case "orders":
      return <OrdersListScreen actor={actor} actorRole={roleLabel} activeOnly readOnly={roleId === "auditor"} />;
    case "kitchen":
      return <KitchenBoardScreen actor={actor} actorRole={roleLabel} focusTicketId={roleId === "kitchen" ? undefined : undefined} />;
    case "kitchen-focus":
      return <FocusedKitchen actor={actor} actorRole={roleLabel} />;
    case "kot":
      return <KotPreview actor={actor} actorRole={roleLabel} />;
    case "billing":
      return <BillWorkspace actor={actor} actorRole={roleLabel} allowPayment={roleId !== "auditor"} maxDiscountPercent={roleId === "cashier" ? state.settings.discountApprovalAt : undefined} />;
    case "print":
      return <PrintBoth actor={actor} actorRole={roleLabel} />;
    case "receipt":
      return <ReceiptPreview actor={actor} actorRole={roleLabel} />;
    case "invoices":
      return <InvoiceListScreen readOnly={roleId === "auditor"} allowRefund={["owner", "accountant", "branch_manager"].includes(roleId)} actor={actor} actorRole={roleLabel} />;
    case "payments":
      return <PaymentHistoryScreen readOnly={roleId === "auditor"} />;
    case "audit":
      return <AuditTrailScreen limit={40} />;
    case "reports":
      return <ReportsScreen readOnly={roleId === "auditor"} roleLabel={ROLE_BY_ID[roleId].short} />;
    case "expenses":
      return <ExpensesPanel actor={actor} actorRole={roleLabel} />;
    case "stock":
      return <StockOverview actor={actor} actorRole={roleLabel} allowAdjust={roleId !== "auditor"} />;
    case "stock-adjust":
      return <StockAdjustmentPanel actor={actor} actorRole={roleLabel} />;
    case "movements":
      return <StockMovements />;
    case "suppliers":
      return <SupplierPurchases actor={actor} actorRole={roleLabel} />;
    case "recipes":
      return <RecipeImpact actor={actor} actorRole={roleLabel} allowToggle={["owner", "inventory_manager"].includes(roleId)} />;
    case "pipeline":
      return <OnboardingPipeline actor={actor} />;
    case "provision":
      return <TenantProvisioning actor={actor} />;
    case "invitation":
      return <InvitationWorkflow actor={actor} actorRole={roleLabel} />;
    case "isolation":
      return <TenantIsolationPanel />;
    case "platform-people":
      return <PlatformPeoplePanel actor={actor} />;
    case "implementation-discovery":
      return <ImplementationDiscovery actor={actor} actorRole={roleLabel} />;
    case "implementation-print":
      return <ImplementationKitchenPrint actor={actor} actorRole={roleLabel} />;
    case "implementation-rehearsal":
      return <ImplementationRehearsal actor={actor} actorRole={roleLabel} />;
    case "implementation-handover":
      return <ImplementationHandover />;
    case "handoff-note":
      return (
        <Callout tone="info" title="One shared record">
          The order you just saw is the same record the kitchen, counter and owner see. Continue with the{" "}
          <button type="button" onClick={() => navigate("/workflow")} className="font-bold text-brand-800 underline underline-offset-2">13-step end-to-end workflow</button>{" "}
          to see the full chain from table to report.
        </Callout>
      );
    case "audit-note":
      return (
        <div className="space-y-3">
          <Callout tone="readonly"><strong>Read-only role.</strong> An auditor can read records, reports and the audit trail, but cannot change orders, bills, stock, menu or team settings.</Callout>
          <AuditTrailScreen limit={20} />
        </div>
      );
    default:
      return <Callout tone="info">This screen is not part of this demo.</Callout>;
  }
}

// ---------------------------------------------------------------------------
// Role journey definitions
// ---------------------------------------------------------------------------

interface TourStep {
  title: string;
  text: string;
  screen: string;
  hint?: string;
}

const ROLE_STEPS: Record<RoleId, TourStep[]> = {
  owner: [
    { title: "Start with today's picture", text: "The owner dashboard shows sales, open orders, the kitchen queue, low stock and setup progress in one place. Sample orders are already on the floor so you can see the full chain.", screen: "dashboard", hint: "Look at the paid bill, the open ticket on Table T-04 and the two low-stock items." },
    { title: "Set up KAROBIX around your restaurant", text: "Choose counter, waiter or mixed service. Turn fulfilment types on or off. Set the printer width, kitchen ticket and dedicated cashier. These choices shape which screens your team needs.", screen: "preferences", hint: "Change the service model or printer width, then change it back if you like." },
    { title: "Give each person the right access", text: "Staff get a role and a branch. Permissions decide who can bill, give discounts, change prices or view reports. A cashier is optional.", screen: "team", hint: "Add a staff member or change a role and watch the staff list update." },
    { title: "Keep the menu and prices current", text: "Add a dish or category, change a price and mark a dish unavailable. New prices apply to new orders; saved bills never change.", screen: "menu", hint: "Edit a price or mark a dish unavailable." },
    { title: "Read the business, not paper", text: "Reports combine collected sales, outstanding bills, payment mix, top dishes and stock watch. Every change is also in the audit trail.", screen: "reports" },
    { title: "Follow one order end to end", text: "The same order connects the waiter, kitchen, cashier, stock and owner. Use the end-to-end workflow to follow it step by step.", screen: "handoff-note" },
  ],
  admin: [
    { title: "Keep the restaurant configured", text: "The administrator runs the day-to-day setup: staff, roles, menu, branches and preferences. The dashboard shows setup progress and what still needs attention.", screen: "dashboard" },
    { title: "Manage staff and roles", text: "Add staff, change a role or mark attendance. Each staff member sees only what their role and branch allow.", screen: "team", hint: "Try adding a team member or switching a role." },
    { title: "Manage the menu", text: "Categories, dishes, prices and availability live here. A dish marked unavailable disappears from the ordering screen.", screen: "menu" },
    { title: "Add and review branches", text: "A new branch starts in setup. Assign staff, add tables and set stock before it goes live. Branch managers stay inside their own branch.", screen: "branches" },
    { title: "Review printing preferences", text: "Check the default paper width and kitchen ticket setting. Receipts and KOTs are different documents and both fit 58mm and 80mm rolls.", screen: "preferences", hint: "Printer width and kitchen ticket are near the top." },
    { title: "Check who changed what", text: "Every menu change, staff change, bill, payment and print is recorded in the audit trail.", screen: "audit" },
  ],
  accountant: [
    { title: "See the money picture", text: "The dashboard shows collected sales, outstanding bills, expenses and recent payments. It uses the same invoice and payment records as the live app.", screen: "dashboard" },
    { title: "Review bills and refunds", text: "Filter bills by status, open a bill and see its lines, discount, tax and payment history. Record a refund with a reason when money goes back to a guest.", screen: "invoices", hint: "Open a bill to see its detail, or record a partial refund on a paid bill." },
    { title: "Check every payment", text: "Payments are manual records: cash, UPI or card, with an optional reference. No payment gateway is connected in this release.", screen: "payments" },
    { title: "Record business expenses", text: "Add an expense with a category and note. Expenses and refunds reduce the real picture of the day.", screen: "expenses", hint: "Record a sample expense to see it appear in reports." },
    { title: "Read the reports", text: "Payment mix, discounts, billed value and top dishes are calculated from the sample invoices.", screen: "reports" },
    { title: "Trace the audit trail", text: "The audit trail shows each financial change with who did it and when.", screen: "audit" },
  ],
  auditor: [
    { title: "Read-only view of the business", text: "An auditor can read almost everything and change nothing. The dashboard is the starting point for a review.", screen: "dashboard" },
    { title: "Inspect bills without changing them", text: "Open a bill to see lines, modifiers, discount, tax, payments and refunds. No edit control is offered.", screen: "invoices", hint: "Open the paid bill and the unpaid bill and compare them." },
    { title: "Review payment records", text: "Filter payments by method or kind. Refunds appear next to payments with their reason.", screen: "payments" },
    { title: "Verify sales reports", text: "Reports are read-only and use the same records as the bills.", screen: "reports" },
    { title: "Follow the audit trail", text: "Use search and action filters to find who did what. In the live app the audit trail is also read-only for this role.", screen: "audit-note" },
  ],
  branch_manager: [
    { title: "Run the floor", text: "The branch manager dashboard focuses on the floor: occupied and free tables, active tickets, today's bills and staff attendance for one branch.", screen: "dashboard" },
    { title: "Manage tables and reservations", text: "Add a table, reserve a table for a guest or mark one free. Waiters see the same floor immediately.", screen: "tables", hint: "Reserve a free table or add a new one." },
    { title: "Watch active orders", text: "See every open order for the branch and its progress from kitchen to bill.", screen: "orders" },
    { title: "Approve discounts and prepare bills", text: "Managers can prepare a bill and approve a discount above the cashier's limit. Each discount needs a reason.", screen: "billing", hint: "Try a discount greater than the cashier limit and give a reason." },
    { title: "Read branch reports", text: "The same reports show the branch picture. Compare payment mix, top dishes and low stock.", screen: "reports" },
  ],
  cashier: [
    { title: "Take a counter or takeaway order", text: "The cashier can take a walk-up order without a table. Add dishes, choose a modifier and send it to the same kitchen queue.", screen: "counter-order", hint: "Add a dish and send a takeaway order." },
    { title: "Prepare the bill and record payment", text: "Choose an open order, check the lines and apply an allowed discount. Then record cash, UPI or card. A payment is recorded manually; no gateway charge happens.", screen: "billing", hint: "Select an order, prepare the bill and record a payment." },
    { title: "Print or reprint a receipt", text: "Check the receipt at 58mm and 80mm. The paper preview uses the real receipt layout. Each print or reprint is logged.", screen: "print", hint: "Switch between 58mm and 80mm and press the preview print button." },
    { title: "Review bills and refunds", text: "Find unpaid, partial and paid bills. Record a refund with a reason when needed.", screen: "invoices" },
    { title: "Review payment history", text: "Every recorded payment and refund appears with its method, reference and who recorded it.", screen: "payments" },
  ],
  waiter: [
    { title: "See the floor", text: "The waiter sees the table map for one branch: free, occupied and reserved tables. Pick a table to start an order.", screen: "tables", hint: "Tap a free table." },
    { title: "Take an order at the table", text: "Choose dishes, set a quantity, pick a modifier and add a note for the kitchen. The running total is shown before you send.", screen: "waiter-order", hint: "Select a table above, add a dish such as Butter Naan or Chicken Biryani, then send it." },
    { title: "Follow the order status", text: "After sending, the order and its kitchen ticket appear here. The waiter can see when the kitchen accepts and prepares it.", screen: "orders" },
    { title: "Kitchen ticket preview", text: "The kitchen ticket shows the table, dishes, modifiers and notes. It does not show prices or payment.", screen: "kot" },
  ],
  kitchen: [
    { title: "Work the kitchen board", text: "New tickets appear on the left. Accept a ticket, start preparing, mark it ready and then served. Everyone else sees the same status immediately.", screen: "kitchen-focus", hint: "Use the action button on the ticket: Accept → Start preparing → Mark ready → Mark served." },
    { title: "Check a ticket's details", text: "Each ticket shows the table or order type, quantity, modifiers and preparation notes. No prices or tax appear on a kitchen ticket.", screen: "kitchen" },
    { title: "Preview the kitchen ticket", text: "Kitchen tickets fit 58mm and 80mm rolls. The KOT never shows prices, tax or payment details.", screen: "kot", hint: "Switch between 58mm and 80mm and press the print preview button." },
  ],
  inventory_manager: [
    { title: "Check stock levels", text: "Every ingredient shows its balance against par. Low-stock items are marked. Use or restock with one tap on the stock screen.", screen: "stock", hint: "Restock Milk or Tea to bring it above par." },
    { title: "Record a stock movement", text: "Add or deduct with a quantity and a reason. Every movement shows the new balance, the reason, the reference and who recorded it.", screen: "stock-adjust", hint: "Deduct 1 kg of Onion for Kitchen use." },
    { title: "Order from suppliers and receive goods", text: "Create a purchase order for a supplier, then receive it when goods arrive. Receiving adds stock and records a goods receipt (GRN).", screen: "suppliers", hint: "Create a purchase order, then press Receive goods." },
    { title: "Understand recipe impact", text: "A dish with a linked recipe deducts ingredients once when its bill receives its first payment. Orders sent to the kitchen do not deduct stock.", screen: "recipes" },
    { title: "Read the movement history", text: "Every manual movement, recipe deduction and goods receipt is listed newest first with a reference.", screen: "movements" },
  ],
  platform_admin: [
    { title: "Follow the onboarding pipeline", text: "Restaurants move through Enquiry, Requirements, Proposal, Provisioning and Handover. Move a lead to the next stage as the conversation progresses.", screen: "pipeline", hint: "Move the newest lead one stage forward." },
    { title: "Provision a restaurant", text: "Create a tenant with an owner, first branch, plan and first settings. The tenant starts in Provisioning and an invitation code is generated.", screen: "provision", hint: "Fill in the form and provision a sample tenant." },
    { title: "Send the owner invitation", text: "Preview the invitation and activation step. The owner sets their own password. Email delivery is not configured, so this preview sends no email.", screen: "invitation", hint: "Simulate the owner accepting the invitation." },
    { title: "Keep each restaurant separate", text: "Each tenant has its own menu, staff, orders, bills and stock. Platform staff do not use a restaurant's operational records.", screen: "isolation" },
    { title: "Manage platform people and diagnostics", text: "Assign an implementation specialist to each tenant. Platform administrator and implementation specialist roles are synthetic in this release.", screen: "platform-people", hint: "Assign a specialist to a tenant and check the diagnostics list." },
  ],
  implementation_specialist: [
    { title: "Discover how the restaurant works", text: "Start by listening. Choose the service model the restaurant prefers. KAROBIX adapts to the restaurant; it does not force one model.", screen: "implementation-discovery", hint: "Choose Waiter ordering or Mixed and read the note." },
    { title: "Configure kitchen and printing", text: "Check kitchen stations, whether a KOT is printed, and the paper width. Compare the receipt and the kitchen ticket side by side.", screen: "implementation-print", hint: "Switch the preview width to 58mm and back." },
    { title: "Run a pre-launch rehearsal", text: "Run one sample order end to end: send it, move it through the kitchen, prepare the bill and record a sample payment. Complete all four steps.", screen: "implementation-rehearsal", hint: "Press Send rehearsal order, then advance the kitchen, prepare the bill and record payment." },
    { title: "Train the team and hand over", text: "Record role-based training, complete the handover checklist and mark the restaurant Live in this synthetic workspace.", screen: "implementation-handover", hint: "Record training, tick the checklist (including rehearsal) and complete handover." },
  ],
};

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

const NAV = [
  { label: "Home", to: "/", icon: Sparkles },
  { label: "Roles", to: "/roles", icon: Users },
  { label: "Workflow", to: "/workflow", icon: ListChecks },
  { label: "Presenter", to: "/presenter", icon: Presentation },
  { label: "Self-guided", to: "/self-guided", icon: Play },
] as const;

function ResetButton() {
  const { dispatch } = useDemo();
  const [confirming, setConfirming] = useState(false);
  const reset = () => {
    dispatch({ type: "RESET" });
    try { window.localStorage.removeItem("karobix-self-guided-v1"); } catch { /* ignore */ }
    setConfirming(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  if (!confirming) {
    return <button type="button" onClick={() => setConfirming(true)} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[11.5px] font-bold text-ink-700 hover:bg-brand-50"><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Reset demo</button>;
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900">
      Reset all sample data?
      <button type="button" onClick={reset} className="rounded-full bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white">Reset</button>
      <button type="button" onClick={() => setConfirming(false)} className="rounded-full px-2 py-1 text-[11px] font-bold text-amber-900">Cancel</button>
    </span>
  );
}

function isRoleId(value: string): value is RoleId {
  return value in ROLE_BY_ID;
}

function DemoShell({ path, navigate, children, wide = false }: { path: string; navigate: (to: string) => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink-900">
      <div className="border-b border-brand-800/20 bg-ink-950 text-white">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4 py-2 text-center text-[11px] font-medium text-white/80 sm:text-[11.5px]">
          <SampleBadge>Interactive demo · synthetic data</SampleBadge>
          <span>No live account, no real payments and no email is sent. Saved only in this browser.</span>
        </div>
      </div>
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <button type="button" onClick={() => navigate("/")} className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700" aria-label="KAROBIX demo home">
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-brand-600 font-display text-[15px] font-bold text-white">K</span>
            <span><span className="block font-display text-[16px] font-semibold leading-tight tracking-tight text-ink-900">{BRAND.name}</span><span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Restaurant demo</span></span>
          </button>
          <nav className="order-3 flex w-full flex-wrap gap-1 md:order-2 md:ml-4 md:w-auto" aria-label="Demo sections">
            {NAV.map((n) => {
              const active = n.to === "/" ? path === "/" : path === n.to || path.startsWith(`${n.to}/`) || (n.to === "/roles" && path.startsWith("/roles"));
              return (
                <button key={n.to} type="button" onClick={() => navigate(n.to)} aria-current={active ? "page" : undefined} className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${active ? "bg-brand-600 text-white" : "text-ink-600 hover:bg-brand-50"}`}>
                  <n.icon className="h-3.5 w-3.5" aria-hidden="true" /> {n.label}
                </button>
              );
            })}
          </nav>
          <div className="order-2 ml-auto flex items-center gap-2 md:order-3">
            <ResetButton />
            <a href={MARKETING_SITE_ORIGIN} target="_blank" rel="noreferrer" className="hidden items-center gap-1 text-[11.5px] font-bold text-ink-600 hover:text-ink-900 sm:inline-flex">karobix.in <ExternalLink className="h-3 w-3" aria-hidden="true" /></a>
          </div>
        </div>
      </header>
      <main className={`mx-auto w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 ${wide ? "max-w-[1320px]" : "max-w-[1220px]"}`}>{children}</main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-4 py-5 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="flex items-center gap-2"><ClipboardList className="h-3.5 w-3.5" aria-hidden="true" /> {BRAND.name} · Guided demo with synthetic data only. Live printing on physical 58mm/80mm printers is not verified here.</span>
          <button type="button" onClick={() => navigate("/roles")} className="font-bold text-ink-700 hover:text-ink-900">All 11 roles →</button>
        </div>
      </footer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

function SelfGuidedResume({ navigate }: { navigate: (to: string) => void }) {
  const [saved, setSaved] = useState<{ index: number } | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("karobix-self-guided-v1");
      if (raw) { const parsed = JSON.parse(raw) as { index?: number }; if (typeof parsed.index === "number" && parsed.index > 0) setSaved({ index: parsed.index }); }
    } catch { /* ignore */ }
  }, []);
  if (!saved) return null;
  const chapter = SELF_CHAPTERS[Math.min(saved.index, SELF_CHAPTERS.length - 1)];
  return (
    <div className="mb-4 text-center">
      <button type="button" onClick={() => navigate("/self-guided")} className="inline-flex items-center gap-2 rounded-full border border-brand-300 bg-brand-50 px-3.5 py-2 text-[12px] font-bold text-brand-800 hover:bg-brand-100"><Play className="h-3.5 w-3.5" aria-hidden="true" /> Resume self-guided tour · Chapter {Math.min(saved.index + 1, SELF_CHAPTERS.length)}: {chapter.title}</button>
    </div>
  );
}

function HomePage({ navigate }: { navigate: (to: string) => void }) {
  const groups: Array<{ id: RoleGroup; title: string; text: string }> = [
    { id: "platform", title: "KAROBIX platform", text: "Onboarding, provisioning and implementation. Synthetic roles — no live accounts." },
    { id: "leadership", title: "Ownership and administration", text: "Owner and company administrator set up the restaurant and keep it running." },
    { id: "management", title: "Management and finance", text: "Branch manager, accountant and auditor run the floor, money and checks." },
    { id: "operations", title: "Counter, floor, kitchen and stock", text: "Cashier, waiter, kitchen and inventory manager run every service." },
  ];
  const modes = [
    { to: "/roles", icon: Users, title: "Explore by role", text: "Pick any of the 11 roles and follow a short guided journey with a real working screen in each step.", cta: "Choose a role" },
    { to: "/workflow", icon: ListChecks, title: "Follow one order end to end", text: "13 steps from the owner's setup to the table, kitchen, bill, receipt, KOT, stock, report and audit trail.", cta: "Start the workflow" },
    { to: "/presenter", icon: Presentation, title: "Presenter mode", text: "Six stops with a short talking script for each screen. Use the arrow keys to move through a live demonstration.", cta: "Open presenter mode" },
    { to: "/self-guided", icon: Play, title: "Self-guided tour", text: "Six short chapters you can take at your own pace. Your progress is saved in this browser.", cta: "Start self-guided" },
  ];
  return (
    <div>
      <section className="overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_1px_2px_rgba(20,24,31,0.04),0_16px_40px_-24px_rgba(20,24,31,0.25)]">
        <div className="grid gap-0 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="p-6 sm:p-9">
            <Eyebrow>Interactive product demo</Eyebrow>
            <h1 className="mt-2 max-w-[18ch] font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.025em] text-ink-900 sm:text-[46px]">See how one restaurant runs on KAROBIX.</h1>
            <p className="mt-4 max-w-[54ch] text-[14px] leading-relaxed text-ink-600 sm:text-[15px]">One menu, one team, one kitchen queue and one set of bills. Choose a role, follow an order, or take a self-guided tour. Everything here is sample data built from the real product and stays in your browser.</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => navigate("/roles")} className={btnPrimary}>Explore by role <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
              <button type="button" onClick={() => navigate("/workflow")} className={btnSecondary}>Follow one order end to end</button>
            </div>
            <SelfGuidedResume navigate={navigate} />
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11.5px] font-semibold text-ink-600">
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> 11 roles</span>
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> 13-step workflow</span>
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> 58mm and 80mm receipts + KOT</span>
              <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden="true" /> Works on phone and desktop</span>
            </div>
          </div>
          <div className="relative hidden flex-col justify-between border-l border-line bg-gradient-to-br from-ink-950 via-ink-900 to-brand-900 p-7 text-white lg:flex">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/55">Tonight's sample service</div>
              <div className="mt-1 font-display text-2xl font-semibold">KAROBIX Kitchen · Jubilee Hills</div>
            </div>
            <div className="mt-6 space-y-2.5">
              {[
                ["Table T-04", "KOT #14 sent to kitchen", "amber"],
                ["Bill INV-KK-0006", "Paid by UPI · ₹1,293", "green"],
                ["Stock watch", "Milk and Tea leaf below par", "amber"],
              ].map(([a, b]) => (
                <div key={a} className="flex items-center justify-between gap-3 rounded-[10px] border border-white/10 bg-white/[0.06] px-3.5 py-2.5">
                  <span className="text-[12px] font-bold text-white">{a}</span><span className="text-[11.5px] text-white/70">{b}</span>
                </div>
              ))}
            </div>
            <p className="mt-7 text-[11px] leading-relaxed text-white/55">Sample data only. No production API is called and no real record is created.</p>
          </div>
        </div>
      </section>

      <section className="mt-8">
        <Eyebrow>Choose how to look around</Eyebrow>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {modes.map((m) => (
            <button key={m.to} type="button" onClick={() => navigate(m.to)} className="group flex flex-col rounded-[14px] border border-line bg-white p-5 text-left transition-shadow hover:shadow-[0_10px_30px_-18px_rgba(20,24,31,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
              <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-brand-50 text-brand-700"><m.icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="mt-3 font-display text-[18px] font-semibold text-ink-900">{m.title}</span>
              <span className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-muted">{m.text}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-brand-700">{m.cta} <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
            </button>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><Eyebrow>All 11 roles</Eyebrow><h2 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink-900">A clear job for every person</h2></div>
          <button type="button" onClick={() => navigate("/roles")} className={btnSmall}>See all roles <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {groups.map((g) => {
            const roles = ROLES.filter((r) => r.group === g.id);
            return (
              <div key={g.id} className="rounded-[14px] border border-line bg-white p-4">
                <div className="flex items-center justify-between gap-2"><h3 className="text-[13px] font-bold text-ink-900">{g.title}</h3><span className="text-[11px] text-muted">{roles.length} role{roles.length === 1 ? "" : "s"}</span></div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{g.text}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {roles.map((r) => (
                    <button key={r.id} type="button" onClick={() => navigate(`/roles/${r.id}`)} className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 text-[11.5px] font-bold text-ink-700 hover:border-brand-300 hover:bg-brand-50">
                      <span className="h-2 w-2 rounded-full" style={{ background: r.accent }} aria-hidden="true" /> {r.short}
                      {r.verified === "synthetic" && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide text-amber-800">Synthetic</span>}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-8 rounded-[14px] border border-line bg-white p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div><div className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">Sample data only</div><p className="mt-1.5 text-[12px] leading-relaxed text-ink-600">This demo does not call the production API, use production cookies, create real accounts or invoices, move money or send email.</p></div>
          <div><div className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">Two synthetic roles</div><p className="mt-1.5 text-[12px] leading-relaxed text-ink-600">Platform Administrator and Implementation Specialist are shown for design understanding. The live app has no customer accounts for these roles in this release.</p></div>
          <div><div className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-muted">Printing scope</div><p className="mt-1.5 text-[12px] leading-relaxed text-ink-600">Receipts and KOTs are previewed at 58mm and 80mm using the live layout code. Physical thermal printer output is not verified in this demo.</p></div>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Role selection
// ---------------------------------------------------------------------------

function RolesPage({ navigate }: { navigate: (to: string) => void }) {
  const groups: RoleGroup[] = ["platform", "leadership", "management", "operations"];
  return (
    <div>
      <button type="button" onClick={() => navigate("/")} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Home</button>
      <div className="mt-3"><Eyebrow>Role journeys</Eyebrow><h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Choose a role to explore</h1><p className="mt-2 max-w-[62ch] text-[13.5px] leading-relaxed text-ink-600">Every role has a guided journey with working sample screens. Nine roles are live in KAROBIX. Two platform roles are synthetic and clearly marked: they show the intended job, not live access.</p></div>
      <div className="mt-6 space-y-6">
        {groups.map((g) => {
          const roles = ROLES.filter((r) => r.group === g);
          return (
            <section key={g} aria-label={ROLE_GROUP_LABELS[g]}>
              <h2 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-muted">{ROLE_GROUP_LABELS[g]}</h2>
              <div className="mt-2.5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {roles.map((r) => (
                  <button key={r.id} type="button" onClick={() => navigate(`/roles/${r.id}`)} className="group flex flex-col rounded-[14px] border border-line bg-white p-4 text-left transition-shadow hover:shadow-[0_10px_30px_-18px_rgba(20,24,31,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
                    <div className="flex items-start gap-3">
                      <RoleMark role={r} size={40} />
                      <div className="min-w-0 flex-1"><div className="font-display text-[16px] font-semibold leading-snug text-ink-900">{r.name}</div><div className="mt-0.5 flex flex-wrap items-center gap-1.5"><Badge tone={r.scope === "All branches" ? "blue" : r.scope === "One branch" ? "amber" : "violet"}>{r.scope}</Badge><Badge tone={r.verified === "live" ? "green" : "amber"}>{r.verified === "live" ? "Live role" : "Synthetic only"}</Badge></div></div>
                    </div>
                    <p className="mt-3 flex-1 text-[12px] leading-relaxed text-muted">{r.who} {r.responsible}</p>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-[11.5px]"><span className="text-muted">{ROLE_STEPS[r.id].length} steps · {r.minutes}</span><span className="inline-flex items-center gap-1 font-bold text-brand-700">Start journey <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span></div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Role journey
// ---------------------------------------------------------------------------

function RoleJourney({ role, navigate }: { role: RoleInfo; navigate: (to: string) => void }) {
  const [step, setStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const steps = ROLE_STEPS[role.id];
  const current = steps[Math.min(step, steps.length - 1)];
  const last = step >= steps.length - 1;
  const actor = ACTORS[role.id];

  const next = () => { if (last) { setFinished(true); window.scrollTo({ top: 0, behavior: "auto" }); } else { setStep((s) => s + 1); window.scrollTo({ top: 0, behavior: "auto" }); } };
  const prev = () => { setFinished(false); if (step > 0) { setStep((s) => s - 1); window.scrollTo({ top: 0, behavior: "auto" }); } };
  const restart = () => { setStep(0); setFinished(false); window.scrollTo({ top: 0, behavior: "auto" }); };

  return (
    <div>
      <button type="button" onClick={() => navigate("/roles")} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> All roles</button>
      <div className="mt-3 flex flex-wrap items-start gap-4">
        <RoleMark role={role} size={52} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[32px]">{role.name}</h1><Badge tone={role.verified === "live" ? "green" : "amber"}>{role.verified === "live" ? "Live role" : "Synthetic only"}</Badge></div>
          <p className="mt-1 max-w-[70ch] text-[13px] leading-relaxed text-ink-700">{role.who} {role.responsible}</p>
          <p className="mt-1 text-[11.5px] text-muted">Signed in as {actor.actor} · {role.scope} · {role.minutes}</p>
        </div>
      </div>
      {role.verified === "synthetic" && (
        <div className="mt-4"><Callout tone="warn" title="Synthetic role — no live account in this release"><strong>{role.name}</strong> is shown so you can understand the work. Live access and live writes for this role are NOT VERIFIED. Everything on this page is local sample data.</Callout></div>
      )}
      <div className="mt-5 grid gap-5 lg:grid-cols-[290px_1fr]">
        <aside className="space-y-4">
          <Panel title="Journey steps" pad={false}>
            <ol className="divide-y divide-line">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <button type="button" onClick={() => { setFinished(false); setStep(i); }} aria-current={!finished && i === step ? "step" : undefined} className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-700 ${!finished && i === step ? "bg-brand-50 font-bold text-brand-900" : "text-ink-600 hover:bg-canvas"}`}>
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${finished || i < step ? "bg-emerald-100 text-emerald-700" : i === step ? "bg-brand-600 text-white" : "bg-canvas text-muted ring-1 ring-line"}`}>{finished || i < step ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}</span>
                  <span>{s.title}</span>
                  </button>
                </li>
              ))}
            </ol>
          </Panel>
          <div className="rounded-[13px] border border-line bg-white p-4 text-[12px] leading-relaxed text-ink-600">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-muted">In the live app</div>
            <div className="mt-1.5 text-[12px] font-semibold text-ink-900">{role.navGuide}</div>
            <div className="mt-3 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-muted">What this role learns</div>
            <ul className="mt-1.5 space-y-1.5">{role.learn.map((l) => <li key={l} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> {l}</li>)}</ul>
          </div>
        </aside>
        <section aria-label="Role journey content">
          {finished ? (
            <div className="rounded-[16px] border border-line bg-white p-7 text-center sm:p-10">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-6 w-6" aria-hidden="true" /></span>
              <h2 className="mt-3 font-display text-2xl font-semibold text-ink-900">Journey complete: {role.short}</h2>
              <p className="mx-auto mt-2 max-w-[52ch] text-[13px] leading-relaxed text-ink-600">You saw {steps.length} step{steps.length === 1 ? "" : "s"} of the {role.name} journey. All changes live only in this browser tab's sample data.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button type="button" onClick={restart} className={btnPrimary}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restart journey</button>
                <button type="button" onClick={() => navigate("/roles")} className={btnSecondary}>Choose another role</button>
                <button type="button" onClick={() => navigate("/workflow")} className={btnGhost}>See the end-to-end workflow <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </div>
          ) : (
            <div className="rounded-[16px] border border-line bg-white p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Eyebrow>Step {step + 1} of {steps.length}</Eyebrow>
                <div className="flex items-center gap-1" aria-hidden="true">{steps.map((s, i) => <span key={s.title} className={`h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-brand-600" : i < step ? "w-3 bg-emerald-400" : "w-3 bg-line"}`} />)}</div>
              </div>
              <h2 className="mt-1.5 font-display text-[22px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[26px]">{current.title}</h2>
              <p className="mt-2 max-w-[74ch] text-[13px] leading-relaxed text-ink-600">{current.text}</p>
              {current.hint && <div className="mt-3 flex gap-2 rounded-[9px] border border-brand-200 bg-brand-50 px-3 py-2 text-[12px] leading-relaxed text-brand-900"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span><strong>Try it:</strong> {current.hint}</span></div>}
              <div className="mt-5 border-t border-line pt-5">
                <ScreenView key={`${role.id}-${step}`} screen={current.screen} roleId={role.id} navigate={navigate} />
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button type="button" onClick={prev} disabled={step === 0} className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous</button>
                <button type="button" onClick={next} className={btnPrimary}>{last ? "Finish journey" : "Next step"} <ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  <button type="button" onClick={restart} className={btnSmall}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart</button>
                  <button type="button" onClick={() => navigate("/roles")} className={btnGhost}>Skip tour</button>
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared step-player
// ---------------------------------------------------------------------------

interface PlayerStep {
  id: string;
  title: string;
  lead: string;
  roleId: RoleId;
  screen: string;
  script?: string;
  hint?: string;
}

function StepPlayer({ steps, label, step, setStep, onDone, doneLabel = "Finish", onRestart }: {
  steps: PlayerStep[];
  label: string;
  step: number;
  setStep: (n: number) => void;
  onDone: () => void;
  doneLabel?: string;
  onRestart: () => void;
}) {
  const current = steps[Math.min(step, steps.length - 1)];
  const role = ROLE_BY_ID[current.roleId];
  const last = step >= steps.length - 1;
  const go = (n: number) => { setStep(Math.max(0, Math.min(steps.length - 1, n))); window.scrollTo({ top: 0, behavior: "auto" }); };
  return (
    <div className="grid gap-5 lg:grid-cols-[270px_1fr]">
      <aside className="space-y-4">
        <Panel title={label} pad={false}>
          <ol className="divide-y divide-line">
            {steps.map((s, i) => (
              <li key={s.id}>
                <button type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined} className={`flex w-full items-start gap-2.5 px-4 py-2.5 text-left text-[12px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-700 ${i === step ? "bg-brand-50 font-bold text-brand-900" : i < step ? "text-ink-700 hover:bg-canvas" : "text-ink-500 hover:bg-canvas"}`}>
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${i < step ? "bg-emerald-100 text-emerald-700" : i === step ? "bg-brand-600 text-white" : "bg-canvas text-muted ring-1 ring-line"}`}>{i < step ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}</span>
                  <span>{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </Panel>
        <button type="button" onClick={onRestart} className={`${btnSmall} w-full justify-center`}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart from step 1</button>
      </aside>
      <section aria-label={label}>
        <div className="rounded-[16px] border border-line bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Eyebrow>{label} · Step {step + 1} of {steps.length}</Eyebrow>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-600"><RoleMark role={role} size={22} /> {role.short}</span>
          </div>
          <h2 className="mt-1.5 font-display text-[22px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[26px]">{current.title}</h2>
          <p className="mt-2 max-w-[76ch] text-[13px] leading-relaxed text-ink-600">{current.lead}</p>
          {current.script && (
            <div className="mt-3 rounded-[10px] border border-brand-200 bg-brand-50 p-3.5">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand-800">Presenter script</div>
              <p className="mt-1 text-[13px] leading-relaxed text-brand-950">{current.script}</p>
            </div>
          )}
          {current.hint && <div className="mt-3 flex gap-2 rounded-[9px] border border-line bg-canvas px-3 py-2 text-[12px] leading-relaxed text-ink-700"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" /><span><strong>Try it:</strong> {current.hint}</span></div>}
          <div className="mt-5 border-t border-line pt-5">
            <ScreenView key={`${current.id}-${step}`} screen={current.screen} roleId={current.roleId} navigate={() => { /* local only within step player */ }} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous</button>
            {last ? (
              <button type="button" onClick={onDone} className={btnPrimary}>{doneLabel} <Check className="h-4 w-4" aria-hidden="true" /></button>
            ) : (
              <button type="button" onClick={() => go(step + 1)} className={btnPrimary}>Next step <ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            )}
            <span className="ml-auto text-[11.5px] text-muted">Synthetic sample state · saved in this browser</span>
          </div>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// End-to-end workflow (13 steps)
// ---------------------------------------------------------------------------

const WORKFLOW_STEPS: PlayerStep[] = [
  { id: "wf-1", title: "Start with the restaurant", lead: "One restaurant, one record. The owner sees today's sales, the open kitchen ticket, unpaid bills and low stock in one place.", roleId: "owner", screen: "dashboard", hint: "Notice the paid bill, the open ticket on Table T-04 and the two low-stock ingredients." },
  { id: "wf-2", title: "Set the service model", lead: "The restaurant chooses counter, waiter or mixed service. This decides which staff screens are needed. KAROBIX does not force one model.", roleId: "owner", screen: "preferences-readonly", hint: "Look at the three service models and fulfilment options." },
  { id: "wf-3", title: "Open the floor", lead: "Tables are free, occupied or reserved. The waiter and branch manager see the same floor, so nobody has to ask which table is open.", roleId: "branch_manager", screen: "tables", hint: "Check Table T-04 (occupied) and Table T-03 (reserved)." },
  { id: "wf-4", title: "A waiter takes the order", lead: "The waiter chooses a table, adds dishes, sets a modifier and a kitchen note, then sends the order. One action creates the saved order and the kitchen ticket.", roleId: "waiter", screen: "waiter-order", hint: "Select a free table, add a dish, then press Send order to kitchen." },
  { id: "wf-5", title: "The kitchen receives the ticket", lead: "The new ticket appears at the top of the kitchen board with table, dishes, modifiers and notes. It does not show prices.", roleId: "kitchen", screen: "kitchen-focus", hint: "Press Accept on the new ticket." },
  { id: "wf-6", title: "The kitchen prepares and serves", lead: "The kitchen moves the ticket through preparing, ready and served. Waiters, cashier and owner see the same status without asking.", roleId: "kitchen", screen: "kitchen", hint: "Use the action button on the ticket: Start preparing → Mark ready → Mark served." },
  { id: "wf-7", title: "Prepare the bill", lead: "The cashier selects the served order, checks every line and tax, and applies a discount only with a reason. The cashier limit comes from the owner's preferences.", roleId: "cashier", screen: "billing", hint: "Select an open order and press Prepare bill. Saved bills never depend on printing." },
  { id: "wf-8", title: "Record the payment", lead: "Cash, UPI and card are recorded manually. This is a payment record, not a gateway charge. A partial payment is possible; the bill shows the balance.", roleId: "cashier", screen: "billing", hint: "In the bill you just prepared, enter a reference and record a payment." },
  { id: "wf-9", title: "Give the customer a receipt", lead: "The receipt shows business details, items, modifiers, GST, total, payment and balance. It fits both 58mm and 80mm rolls.", roleId: "cashier", screen: "print", hint: "Switch between 58mm and 80mm and press the preview print button. Each print is logged." },
  { id: "wf-10", title: "Send the kitchen its ticket", lead: "A KOT is a different document: order, table, quantities, modifiers and notes. No prices, tax or payment appear on it.", roleId: "kitchen", screen: "kot", hint: "Switch the KOT preview to 58mm and back to 80mm." },
  { id: "wf-11", title: "Stock follows the paid bill", lead: "When a bill with recipe-linked dishes receives its first payment, ingredients are deducted once. Orders sent to the kitchen do not deduct stock.", roleId: "inventory_manager", screen: "recipes", hint: "Look at the recent automatic deductions for the paid bill." },
  { id: "wf-12", title: "The owner sees the result", lead: "Collected sales, outstanding bills, payment mix and top dishes update from the same records. No paper is re-entered.", roleId: "owner", screen: "reports" },
  { id: "wf-13", title: "Every change is on record", lead: "The audit trail shows who sent the order, advanced the ticket, prepared the bill, recorded payment and printed each copy. Read-only checks are easy to trace.", roleId: "owner", screen: "audit", hint: "Search for 'PAYMENT' or 'PRINT' in the audit trail." },
];

function WorkflowPage({ navigate }: { navigate: (to: string) => void }) {
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => navigate("/")} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Home</button>
      <div className="mt-3"><Eyebrow>End-to-end workflow</Eyebrow><h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">One order, from table to report</h1><p className="mt-2 max-w-[68ch] text-[13.5px] leading-relaxed text-ink-600">Follow 13 steps across the waiter, kitchen, cashier, stock and owner. Each step uses the same shared sample restaurant, so work you do in one step is visible in the next.</p></div>
      <div className="mt-6">
        {done ? (
          <div className="rounded-[16px] border border-line bg-white p-7 text-center sm:p-10">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-6 w-6" aria-hidden="true" /></span>
            <h2 className="mt-3 font-display text-2xl font-semibold text-ink-900">End-to-end workflow complete</h2>
            <p className="mx-auto mt-2 max-w-[58ch] text-[13px] leading-relaxed text-ink-600">You followed an order from the owner's dashboard to the table, kitchen, bill, receipt, KOT, stock, report and audit trail. All of this happened in local sample data.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={() => { setDone(false); setStep(0); window.scrollTo({ top: 0, behavior: "auto" }); }} className={btnPrimary}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Restart workflow</button>
              <button type="button" onClick={() => navigate("/roles")} className={btnSecondary}>Explore roles</button>
              <button type="button" onClick={() => navigate("/presenter")} className={btnGhost}>Open presenter mode <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
        ) : (
          <StepPlayer steps={WORKFLOW_STEPS} label="Workflow" step={step} setStep={setStep} onDone={() => { setDone(true); window.scrollTo({ top: 0, behavior: "auto" }); }} doneLabel="Finish workflow" onRestart={() => { setStep(0); setDone(false); window.scrollTo({ top: 0, behavior: "auto" }); }} />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Presenter mode
// ---------------------------------------------------------------------------

const PRESENTER_ROLE: Record<string, RoleId> = {
  opening: "owner", order: "waiter", kitchen: "kitchen", bill: "cashier", printing: "cashier", result: "owner",
};
const PRESENTER_SCREEN: Record<string, string> = {
  dashboard: "dashboard", "waiter-order": "waiter-order", kitchen: "kitchen", billing: "billing", "print-preview": "print", reports: "reports",
};

function PresenterPage({ navigate }: { navigate: (to: string) => void }) {
  const [step, setStep] = useState(0);
  const total = PRESENTER_STOPS.length;
  const stop = PRESENTER_STOPS[Math.min(step, total - 1)];
  const roleId = PRESENTER_ROLE[stop.id] ?? "owner";
  const role = ROLE_BY_ID[roleId];
  const go = (n: number) => { setStep(Math.max(0, Math.min(total - 1, n))); window.scrollTo({ top: 0, behavior: "auto" }); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); setStep((s) => Math.min(total - 1, s + 1)); }
      if (e.key === "ArrowLeft") { e.preventDefault(); setStep((s) => Math.max(0, s - 1)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => navigate("/")} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Home</button>
        <span className="text-[11.5px] text-muted">Tip: use ← and → arrow keys to change stops</span>
      </div>
      <div className="mt-3"><Eyebrow>Presenter mode</Eyebrow><h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Show the product in six stops</h1><p className="mt-2 max-w-[66ch] text-[13.5px] leading-relaxed text-ink-600">Each stop has a short talking script and a live sample screen. Read the script, try the screen, then move on. Everything remains labelled as synthetic data.</p></div>
      <div className="mt-5 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Presenter stops">
        {PRESENTER_STOPS.map((s, i) => (
          <button key={s.id} type="button" role="tab" aria-selected={i === step} onClick={() => go(i)} className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${i === step ? "border-brand-600 bg-brand-600 text-white" : i < step ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}><span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] ${i === step ? "bg-white/20" : "bg-black/[0.06]"}`}>{i < step ? "✓" : i + 1}</span> {s.title.split(",")[0].split(" ").slice(0, 3).join(" ")}</button>
        ))}
      </div>
      <div className="mt-4 grid gap-5 xl:grid-cols-[1fr_340px]">
        <section className="rounded-[16px] border border-line bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Eyebrow>Stop {step + 1} of {total} · {stop.minutes} min</Eyebrow>
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-600"><RoleMark role={role} size={22} /> {role.short}</span>
          </div>
          <h2 className="mt-1.5 font-display text-[24px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[29px]">{stop.title}</h2>
          <div className="mt-5 border-t border-line pt-5">
            <ScreenView key={`presenter-${stop.id}`} screen={PRESENTER_SCREEN[stop.screen] ?? "dashboard"} roleId={roleId} navigate={navigate} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous stop</button>
            {step < total - 1 ? <button type="button" onClick={() => go(step + 1)} className={btnPrimary}>Next stop <ChevronRight className="h-4 w-4" aria-hidden="true" /></button> : <button type="button" onClick={() => navigate("/self-guided")} className={btnPrimary}>Let the guest try it <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}
            <span className="ml-auto"><button type="button" onClick={() => { setStep(0); window.scrollTo({ top: 0, behavior: "auto" }); }} className={btnSmall}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Restart</button></span>
          </div>
        </section>
        <aside className="space-y-4">
          <div className="rounded-[14px] border border-brand-200 bg-brand-50 p-4">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-brand-800">Presenter script</div>
            <p className="mt-2 text-[13.5px] leading-relaxed text-brand-950">{stop.talking}</p>
          </div>
          <Panel title="Presenter cues">
            <ul className="space-y-2 text-[12px] leading-relaxed text-ink-700">
              <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> Say what the person does, then press the control on screen.</li>
              <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> Prices and stock are sample data. Do not call them live figures.</li>
              <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> For printing, show 58mm and 80mm previews; say physical printers are not verified here.</li>
              <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> Invite the guest to try the self-guided tour next.</li>
            </ul>
          </Panel>
          <div className="rounded-[13px] border border-line bg-white p-4">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-muted">Next stop</div>
            <div className="mt-1 text-[13px] font-bold text-ink-900">{step < total - 1 ? PRESENTER_STOPS[step + 1].title : "Self-guided tour"}</div>
            <div className="mt-0.5 text-[11.5px] text-muted">{step < total - 1 ? `${PRESENTER_STOPS[step + 1].minutes} min · ${ROLE_BY_ID[PRESENTER_ROLE[PRESENTER_STOPS[step + 1].id] ?? "owner"].short}` : "Hand the demo to the guest."}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Self-guided tour
// ---------------------------------------------------------------------------

const SELF_SCREEN: Record<string, string> = {
  dashboard: "dashboard", "waiter-order": "waiter-order", kitchen: "kitchen", billing: "billing", inventory: "stock", reports: "reports",
};

interface SelfProgress { index: number; done: string[]; received?: string[] }
const SELF_STORAGE = "karobix-self-guided-v1";

function readSelfProgress(): SelfProgress {
  try {
    const raw = window.localStorage.getItem(SELF_STORAGE);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SelfProgress>;
      return { index: Math.max(0, Math.min(SELF_CHAPTERS.length - 1, Number(p.index) || 0)), done: Array.isArray(p.done) ? p.done.filter((x): x is string => typeof x === "string") : [] };
    }
  } catch { /* ignore */ }
  return { index: 0, done: [] };
}

function SelfGuidedPage({ navigate }: { navigate: (to: string) => void }) {
  const [progress, setProgress] = useState<SelfProgress>(readSelfProgress);
  const [finished, setFinished] = useState(false);
  const index = Math.max(0, Math.min(SELF_CHAPTERS.length - 1, progress.index));
  const chapter = SELF_CHAPTERS[index];
  const roleForChapter: Record<string, RoleId> = { see: "owner", order: "waiter", kitchen: "kitchen", bill: "cashier", stock: "inventory_manager", reports: "owner" };
  const roleId = roleForChapter[chapter.id] ?? "owner";
  const allDone = SELF_CHAPTERS.every((c) => progress.done.includes(c.id));

  useEffect(() => {
    try { window.localStorage.setItem(SELF_STORAGE, JSON.stringify(progress)); } catch { /* ignore */ }
  }, [progress]);

  const goTo = (n: number) => {
    const i = Math.max(0, Math.min(SELF_CHAPTERS.length - 1, n));
    setFinished(false);
    setProgress((p) => ({ ...p, index: i }));
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const completeAndNext = () => {
    const marked: SelfProgress = { ...progress, done: Array.from(new Set([...progress.done, chapter.id])) };
    if (index >= SELF_CHAPTERS.length - 1) { setProgress(marked); setFinished(true); window.scrollTo({ top: 0, behavior: "auto" }); return; }
    setProgress({ ...marked, index: index + 1 });
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const restart = () => { setProgress({ index: 0, done: [] }); setFinished(false); window.scrollTo({ top: 0, behavior: "auto" }); };

  return (
    <div>
      <button type="button" onClick={() => navigate("/")} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-ink-600 hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Home</button>
      <div className="mt-3"><Eyebrow>Self-guided tour</Eyebrow><h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">Try it yourself, one chapter at a time</h1><p className="mt-2 max-w-[66ch] text-[13.5px] leading-relaxed text-ink-600">Six short chapters. Each one asks you to do one real thing in the sample restaurant. Your progress is saved in this browser, so you can stop and come back.</p></div>
      <div className="mt-5 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Self-guided chapters">
        {SELF_CHAPTERS.map((c, i) => {
          const complete = progress.done.includes(c.id);
          return (
            <button key={c.id} type="button" role="tab" aria-selected={i === index && !finished} onClick={() => goTo(i)} className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${i === index && !finished ? "border-brand-600 bg-brand-600 text-white" : complete ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}><span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] ${i === index && !finished ? "bg-white/20" : "bg-black/[0.06]"}`}>{complete ? "✓" : i + 1}</span> {c.title}</button>
          );
        })}
      </div>
      <div className="mt-2 text-[11.5px] text-muted">{progress.done.length} of {SELF_CHAPTERS.length} chapters completed{allDone ? " · tour complete" : ""}</div>
      <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_300px]">
        <section className="rounded-[16px] border border-line bg-white p-4 sm:p-6">
          {finished ? (
            <div className="py-6 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><CheckCircle2 className="h-6 w-6" aria-hidden="true" /></span>
              <h2 className="mt-3 font-display text-2xl font-semibold text-ink-900">Self-guided tour complete</h2>
              <p className="mx-auto mt-2 max-w-[52ch] text-[13px] leading-relaxed text-ink-600">You saw the dashboard, took an order, moved a ticket, made a bill, checked stock and read the result. Start again whenever you like, or choose a role for a deeper journey.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button type="button" onClick={restart} className={btnPrimary}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Start again</button>
                <button type="button" onClick={() => navigate("/roles")} className={btnSecondary}>Explore roles</button>
                <button type="button" onClick={() => navigate("/workflow")} className={btnGhost}>See the 13-step workflow <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Eyebrow>Chapter {index + 1} of {SELF_CHAPTERS.length}</Eyebrow>
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-600"><RoleMark role={ROLE_BY_ID[roleId]} size={22} /> {ROLE_BY_ID[roleId].short} view</span>
              </div>
              <h2 className="mt-1.5 font-display text-[24px] font-semibold leading-tight tracking-tight text-ink-900 sm:text-[28px]">{chapter.title}</h2>
              <p className="mt-2 max-w-[72ch] text-[13px] leading-relaxed text-ink-600">{chapter.lead}</p>
              <div className="mt-5 border-t border-line pt-5">
                <ScreenView key={`self-${chapter.id}`} screen={SELF_SCREEN[chapter.screen] ?? "dashboard"} roleId={roleId} navigate={navigate} />
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} className={btnSecondary}><ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous</button>
                <button type="button" onClick={completeAndNext} className={btnPrimary}>{index >= SELF_CHAPTERS.length - 1 ? "Complete tour" : progress.done.includes(chapter.id) ? "Next chapter" : "Mark done and continue"} <ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
                <span className="ml-auto"><button type="button" onClick={restart} className={btnSmall}><RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start over</button></span>
              </div>
            </>
          )}
        </section>
        <aside className="space-y-4">
          <Panel title="Your progress" pad={false}>
            <ul className="divide-y divide-line">
              {SELF_CHAPTERS.map((c, i) => {
                const complete = progress.done.includes(c.id);
                return (
                  <li key={c.id} className="flex items-center gap-2.5 px-4 py-2.5 text-[12px]">
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${complete ? "bg-emerald-100 text-emerald-700" : i === index ? "bg-brand-600 text-white" : "bg-canvas text-muted ring-1 ring-line"}`}>{complete ? <Check className="h-3 w-3" aria-hidden="true" /> : i + 1}</span>
                    <span className={i === index && !finished ? "font-bold text-ink-900" : complete ? "text-ink-700" : "text-muted"}>{c.title}</span>
                    {i === index && !finished && <span className="ml-auto rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700">Now</span>}
                  </li>
                );
              })}
            </ul>
          </Panel>
          <div className="rounded-[13px] border border-line bg-white p-4 text-[12px] leading-relaxed text-ink-600">
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-muted">Good to know</div>
            <p className="mt-1.5">Nothing here leaves your browser. Refreshing the page keeps your progress and sample changes. Use <strong>Reset demo</strong> at the top to start clean.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Not found inside demo
// ---------------------------------------------------------------------------

function DemoNotFound({ navigate }: { navigate: (to: string) => void }) {
  return (
    <div className="rounded-[16px] border border-line bg-white p-10 text-center">
      <div className="font-display text-3xl font-semibold text-ink-900">This demo page does not exist</div>
      <p className="mx-auto mt-2 max-w-[46ch] text-[13px] text-ink-600">Use the buttons below to return to the demo home or pick a role.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5"><button type="button" onClick={() => navigate("/")} className={btnPrimary}>Demo home</button><button type="button" onClick={() => navigate("/roles")} className={btnSecondary}>All roles</button></div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

function DemoRouter() {
  const { path, navigate } = useRoute();
  const isPlayer = path === "/workflow" || path === "/presenter" || path === "/self-guided" || path.startsWith("/roles/");
  let content: ReactNode;
  if (path === "/") content = <HomePage navigate={navigate} />;
  else if (path === "/roles") content = <RolesPage navigate={navigate} />;
  else if (path.startsWith("/roles/")) {
    const id = decodeURIComponent(path.slice("/roles/".length));
    content = isRoleId(id) ? <RoleJourney key={id} role={ROLE_BY_ID[id]} navigate={navigate} /> : <DemoNotFound navigate={navigate} />;
  } else if (path === "/workflow") content = <WorkflowPage navigate={navigate} />;
  else if (path === "/presenter") content = <PresenterPage navigate={navigate} />;
  else if (path === "/self-guided") content = <SelfGuidedPage navigate={navigate} />;
  else content = <DemoNotFound navigate={navigate} />;
  return <DemoShell path={path} navigate={navigate} wide={isPlayer}>{content}</DemoShell>;
}

export default function DemoJourney() {
  return (
    <DemoProvider>
      <DemoRouter />
    </DemoProvider>
  );
}
