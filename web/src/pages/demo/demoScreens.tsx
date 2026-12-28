import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  ChefHat,
  Clock3,
  CreditCard,
  FileText,
  Filter,
  Lock,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import {
  computeBill,
  fmtDateTime,
  fmtTime,
  inr,
  lineTotal,
  orderStatusLabel,
  ticketStatusLabel,
  ticketTypeLabel,
  type DemoInvoice,
  type DemoOrder,
  type DemoState,
  type KitchenTicket,
  type PaymentMethod,
  type RoleInfo,
  type TicketStatus,
  ROLE_BY_ID,
} from "./demoData";
import { invoiceDue, invoiceNetPaid, lowStockItems, paidSales, outstandingTotal, stockValue, useDemo } from "./demoStore";
import {
  Badge,
  BillLines,
  btnGhost,
  btnPrimary,
  btnSecondary,
  btnSmall,
  Callout,
  Eyebrow,
  Field,
  inputCls,
  labelCls,
  Panel,
  PrintPreviewPanel,
  SampleBadge,
  StatCard,
  VegMark,
} from "./demoWidgets";

function nextTicketAction(ticket: KitchenTicket): { label: string; next: TicketStatus } | null {
  if (ticket.status === "SERVED") return null;
  if (ticket.ticketType === "MODIFICATION" && ticket.status === "NEW") return { label: "Acknowledge change", next: "SERVED" };
  const map: Record<TicketStatus, TicketStatus | null> = { NEW: "ACCEPTED", ACCEPTED: "PREPARING", PREPARING: "READY", READY: "SERVED", SERVED: null };
  const next = map[ticket.status];
  if (!next) return null;
  return { label: ticket.status === "NEW" ? "Accept ticket" : ticket.status === "ACCEPTED" ? "Start preparing" : ticket.status === "PREPARING" ? "Mark ready" : "Mark served", next };
}

function statusTone(status: string): "neutral" | "green" | "amber" | "red" | "blue" | "teal" | "slate" | "violet" {
  if (["PAID", "SERVED", "READY"].includes(status)) return "green";
  if (["PARTIAL", "PARTIALLY_PAID", "PREPARING", "ACCEPTED", "BILLED"].includes(status)) return "amber";
  if (["CANCELLED"].includes(status)) return "red";
  if (["NEW", "SENT_TO_KITCHEN", "OPEN"].includes(status)) return "teal";
  if (["FINALIZED"].includes(status)) return "blue";
  return "neutral";
}

// ---------------------------------------------------------------------------
// Dashboard (persona-aware)
// ---------------------------------------------------------------------------

export type DashboardPersona = RoleInfo["id"];

export function DashboardScreen({ persona }: { persona: DashboardPersona }) {
  const { state, dispatch } = useDemo();
  const openOrders = state.orders.filter((o) => !["PAID", "CANCELLED"].includes(o.status));
  const activeTickets = state.tickets.filter((t) => t.status !== "SERVED");
  const low = lowStockItems(state.stock);
  const due = outstandingTotal(state);
  const sales = paidSales(state);
  const expenses = state.expenses.reduce((s, e) => s + e.amountPaise, 0);
  const refunds = state.invoices.reduce((s, i) => s + i.refundedPaise, 0);
  const tablesOccupied = state.tables.filter((t) => t.status === "OCCUPIED").length;
  const tablesFree = state.tables.filter((t) => t.status === "FREE").length;
  const tablesReserved = state.tables.filter((t) => t.status === "RESERVED").length;
  const pendingPos = state.purchaseOrders.filter((p) => p.status === "ORDERED");
  const checklistLabels: Array<[keyof DemoState["checklist"], string]> = [
    ["serviceModel", "Confirm service model and preferences"],
    ["menu", "Review menu, categories and prices"],
    ["staff", "Add staff and assign roles"],
    ["printing", "Choose 58mm or 80mm print layout"],
    ["rehearsal", "Run a rehearsal order end to end"],
    ["training", "Record team training"],
    ["handover", "Complete owner handover"],
  ];
  const checklistDone = checklistLabels.filter(([k]) => state.checklist[k]).length;
  const paymentMix = useMemo(() => {
    const mix: Record<PaymentMethod, number> = { CASH: 0, UPI: 0, CARD: 0 };
    for (const inv of state.invoices) for (const p of inv.payments) if (p.kind === "PAYMENT") mix[p.method] += p.amountPaise;
    return mix;
  }, [state.invoices]);
  const mixTotal = paymentMix.CASH + paymentMix.UPI + paymentMix.CARD || 1;

  if (persona === "platform_admin") {
    return (
      <div className="space-y-4">
        <Callout tone="synthetic" title="Synthetic demonstration">
          This role is built from the real platform source code and permission definitions. No authorised live Platform Administrator account exists, so live verification is <strong>BLOCKED / NOT VERIFIED</strong>.
        </Callout>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Restaurant tenants" value={state.tenants.length} hint={`${state.tenants.filter((t) => t.activated).length} activated (sample)`} tone="brand" />
          <StatCard label="Onboarding pipeline" value={state.leads.length} hint={`${state.leads.filter((l) => l.stage === "Handover").length} at handover`} />
          <StatCard label="Platform staff" value={2} hint="1 platform admin · 1 implementation specialist" />
          <StatCard label="Pending invitations" value={state.tenants.filter((t) => !t.activated).length} hint="Synthetic previews only · SMTP not configured" />
        </div>
        <Panel title="Tenants" subtitle="Every restaurant has its own isolated workspace.">
          <ul className="divide-y divide-line">
            {state.tenants.map((t) => (
              <li key={t.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-ink-900">{t.name}</div>
                  <div className="text-[11.5px] text-muted">{t.branch} · {t.ownerName} · {t.serviceModel} · {t.printerWidth}mm</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={t.activated ? "green" : "amber"}>{t.activated ? "Owner activated" : "Invitation pending"}</Badge>
                  <Badge tone="neutral">{t.stage}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    );
  }

  if (persona === "implementation_specialist") {
    const total = Object.keys(state.checklist).length;
    const done = Object.values(state.checklist).filter(Boolean).length;
    return (
      <div className="space-y-4">
        <Callout tone="synthetic" title="Synthetic demonstration">
          Built from the real <code>implementation</code> permission and workspace source. No authorised live Implementation Specialist account exists, so live verification is <strong>BLOCKED / NOT VERIFIED</strong>.
        </Callout>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Assigned customer" value="KAROBIX Kitchen" hint="Jubilee Hills, Hyderabad · owner Rajesh Sharma" tone="brand" />
          <StatCard label="Setup checklist" value={`${done}/${total}`} hint="Preferences, menu, staff, printing, rehearsal, training, handover" />
          <StatCard label="Training modules" value={`${state.trainingDone.length}/6`} hint="Recorded for the restaurant team" />
          <StatCard label="Menu and team" value={`${state.menu.filter((m) => m.available).length} dishes`} hint={`${state.staff.filter((s) => !s.roleId.startsWith("platform")).length} restaurant staff`} />
        </div>
        <Callout tone="info" title="Access rule">
          Implementation specialists work only on assigned customer workspaces, after explicit owner authorisation with time-limited access. They never gain platform billing or tenant-billing control.
        </Callout>
      </div>
    );
  }

  if (persona === "owner") {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Collected today" value={inr(sales)} hint={`${state.invoices.filter((i) => i.status === "PAID").length} paid bills · sample service`} tone="brand" />
          <StatCard label="Open orders" value={openOrders.length} hint={`${activeTickets.length} kitchen ticket${activeTickets.length === 1 ? "" : "s"} in progress`} />
          <StatCard label="Outstanding" value={inr(due)} hint={`${state.invoices.filter((i) => invoiceDue(i) > 0).length} bill${state.invoices.filter((i) => invoiceDue(i) > 0).length === 1 ? "" : "s"} awaiting payment`} tone={due > 0 ? "amber" : "green"} />
          <StatCard label="Low stock" value={low.length} hint={low.length ? low.map((l) => l.name).join(", ") : "All ingredients above par"} tone={low.length ? "amber" : "green"} />
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <Panel title="Initial setup checklist" subtitle={`${checklistDone} of ${checklistLabels.length} complete · click to tick an item`} right={<Badge tone={checklistDone === checklistLabels.length ? "green" : "amber"}>{checklistDone}/{checklistLabels.length}</Badge>}>
            <ul className="space-y-2">
              {checklistLabels.map(([key, label]) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => dispatch({ type: "TOGGLE_CHECKLIST", key })}
                    aria-pressed={state.checklist[key]}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-[9px] border px-3 py-2 text-left text-[12.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${state.checklist[key] ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-line bg-white text-ink-800 hover:bg-brand-50"}`}
                  >
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${state.checklist[key] ? "border-emerald-500 bg-emerald-500 text-white" : "border-line-strong bg-white"}`}>
                      {state.checklist[key] && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
          <div className="space-y-4">
            <Panel title="Service today" subtitle="One order, one ticket, one bill, one stock record.">
              <ol className="space-y-2 text-[12.5px]">
                {[
                  { label: "Active orders", value: openOrders.length, note: openOrders.map((o) => `${o.number}${o.tableNumber ? ` · ${o.tableNumber}` : ""}`).join(", ") || "None" },
                  { label: "Kitchen queue", value: activeTickets.length, note: activeTickets.map((t) => `KOT #${t.kotNo} ${ticketStatusLabel(t.status)}`).join(", ") || "Clear" },
                  { label: "Bills awaiting payment", value: state.invoices.filter((i) => invoiceDue(i) > 0).length, note: state.invoices.filter((i) => invoiceDue(i) > 0).map((i) => `${i.number} · ${inr(invoiceDue(i))}`).join(", ") || "None" },
                  { label: "Paid bills", value: state.invoices.filter((i) => i.status === "PAID").length, note: `Collected ${inr(sales)}` },
                ].map((row) => (
                  <li key={row.label} className="flex items-start justify-between gap-3 rounded-[9px] border border-line bg-canvas px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="font-bold text-ink-900">{row.label}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{row.note}</div>
                    </div>
                    <span className="shrink-0 text-base font-extrabold text-ink-900">{row.value}</span>
                  </li>
                ))}
              </ol>
            </Panel>
            <Panel title="Operating profile">
              <dl className="grid grid-cols-2 gap-2 text-[12px]">
                <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10.5px] uppercase tracking-wide text-muted">Service model</dt><dd className="mt-0.5 font-bold text-ink-900">{state.settings.serviceModel === "MIXED" ? "Mixed: waiter + counter" : state.settings.serviceModel === "WAITER" ? "Waiter ordering" : "Counter ordering"}</dd></div>
                <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10.5px] uppercase tracking-wide text-muted">Receipt paper</dt><dd className="mt-0.5 font-bold text-ink-900">{state.settings.printerWidth}mm</dd></div>
                <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10.5px] uppercase tracking-wide text-muted">GST</dt><dd className="mt-0.5 font-bold text-ink-900">{state.settings.gstRateBps / 100}% (sample)</dd></div>
                <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10.5px] uppercase tracking-wide text-muted">Cashier role</dt><dd className="mt-0.5 font-bold text-ink-900">{state.settings.dedicatedCashier ? "Optional cashier in use" : "Owner/manager bills"}</dd></div>
              </dl>
            </Panel>
          </div>
        </div>
      </div>
    );
  }

  if (persona === "admin") {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Menu items" value={state.menu.length} hint={`${state.categories.length} categories · ${state.menu.filter((m) => !m.available).length} unavailable`} tone="brand" />
          <StatCard label="Team members" value={state.staff.length} hint={`${state.staff.filter((s) => s.status === "Present").length} present in this sample`} />
          <StatCard label="Branches" value={state.branches.length} hint={state.branches.map((b) => b.name).join(" · ")} />
          <StatCard label="Setup checklist" value={`${checklistDone}/${checklistLabels.length}`} hint="Configuration items for this workspace" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Configuration areas you manage">
            <ul className="space-y-2 text-[12.5px] leading-relaxed text-ink-700">
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> <span><strong>Restaurant setup:</strong> menu, categories, prices, staff, branches, POS preferences and invoice settings.</span></li>
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> <span><strong>Daily oversight:</strong> orders, kitchen, billing, payments, inventory, expenses and reports across the company.</span></li>
              <li className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> <span><strong>Staff access:</strong> add staff and assign company or branch roles.</span></li>
            </ul>
          </Panel>
          <Panel title="Company administration is not platform administration">
            <div className="space-y-2 text-[12.5px] leading-relaxed text-ink-700">
              <p>A <strong>Company Administrator</strong> works inside one restaurant company. They cannot create tenants, see another restaurant, or reach the KAROBIX platform console.</p>
              <p>A <strong>Platform Administrator</strong> works at KAROBIX and controls tenant provisioning and onboarding. That role is not assignable by a restaurant owner.</p>
              <Callout tone="readonly"><code>GET /api/platform/tenants</code> is denied for company roles (verified in live QA).</Callout>
            </div>
          </Panel>
        </div>
      </div>
    );
  }

  if (persona === "accountant") {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Collected" value={inr(sales)} hint="Manual payment records, net of refunds" tone="green" />
          <StatCard label="Outstanding" value={inr(due)} hint={`${state.invoices.filter((i) => invoiceDue(i) > 0).length} open bill${state.invoices.filter((i) => invoiceDue(i) > 0).length === 1 ? "" : "s"}`} tone={due > 0 ? "amber" : "neutral"} />
          <StatCard label="Expenses recorded" value={inr(expenses)} hint={`${state.expenses.length} entries · sample`} />
          <StatCard label="Refunds recorded" value={inr(refunds)} hint="Records only · no money moved" />
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <Panel title="Payment mix" subtitle="Recorded manual payments by method.">
            <div className="space-y-3">
              {(["CASH", "UPI", "CARD"] as PaymentMethod[]).map((m) => (
                <div key={m} className="grid grid-cols-[62px_1fr_88px] items-center gap-3">
                  <span className="text-xs font-semibold text-ink-700">{m === "CASH" ? "Cash" : m === "UPI" ? "UPI" : "Card"}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line">
                    <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.round((paymentMix[m] / mixTotal) * 100)}%` }} />
                  </span>
                  <span className="text-right text-xs font-bold text-ink-900">{inr(paymentMix[m])}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11.5px] leading-relaxed text-muted">KAROBIX records payments your staff already collected. It does not contact a payment gateway or confirm a bank settlement.</p>
          </Panel>
          <Panel title="Recent invoices">
            <ul className="divide-y divide-line">
              {state.invoices.slice(0, 4).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-ink-900">{i.number}</div>
                    <div className="text-[11px] text-muted">{i.orderNumber} · {fmtDateTime(i.createdAt)}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[12.5px] font-bold text-ink-900">{inr(i.totalPaise)}</span>
                    <Badge tone={statusTone(i.status)}>{i.status === "PAID" ? "Paid" : i.status === "PARTIAL" ? "Partial" : "Unpaid"}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    );
  }

  if (persona === "auditor") {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Invoices" value={state.invoices.length} hint="Read-only access" />
          <StatCard label="Audit entries" value={state.audit.length} hint="Actor, action, entity and time" />
          <StatCard label="Payments" value={state.invoices.reduce((s, i) => s + i.payments.length, 0)} hint="Including refund records" />
          <StatCard label="Stock movements" value={state.movements.length} hint="Every change has a reason" />
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <Panel title="Recent audit trail">
            <ul className="divide-y divide-line">
              {state.audit.slice(0, 6).map((a) => (
                <li key={a.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-bold text-ink-900">{a.action.replaceAll("_", " ")}</span>
                    <span className="text-[11px] text-muted">{fmtDateTime(a.at)}</span>
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-ink-600">{a.actor} ({a.role}) · {a.entity} · {a.detail}</div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="What read-only access blocks">
            <ul className="space-y-2 text-[12.5px] text-ink-700">
              {["Create or edit orders", "Prepare, discount or cancel a bill", "Record payments or refunds", "Change menu, stock, staff or settings"].map((x) => (
                <li key={x} className="flex items-center gap-2.5 rounded-[8px] border border-line bg-canvas px-3 py-2"><Ban className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" /> {x}</li>
              ))}
            </ul>
            <Callout tone="readonly">In live QA, the Auditor role received HTTP 403 for order, organisation and invoice write endpoints.</Callout>
          </Panel>
        </div>
      </div>
    );
  }

  if (persona === "branch_manager") {
    return (
      <div className="space-y-4">
        <Callout tone="info" title={`Branch scope: ${state.settings.branchName}`}>You see only this branch's floor, kitchen, team, stock and reports. Company-wide settings and other branches are outside branch-manager scope.</Callout>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Branch collected" value={inr(sales)} hint="Paid bills for this branch (sample)" tone="brand" />
          <StatCard label="Open orders" value={openOrders.length} hint={`${activeTickets.length} in kitchen`} />
          <StatCard label="Tables" value={`${tablesOccupied}/${state.tables.length}`} hint={`${tablesFree} free · ${tablesReserved} reserved`} />
          <StatCard label="Low stock" value={low.length} hint={low.map((l) => l.name).join(", ") || "All above par"} tone={low.length ? "amber" : "green"} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Kitchen coordination" subtitle="Active tickets for this branch">
            {activeTickets.length === 0 ? <p className="text-sm text-muted">Kitchen queue is clear.</p> : (
              <ul className="divide-y divide-line">
                {activeTickets.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-ink-900">KOT #{t.kotNo} · {state.orders.find((o) => o.id === t.orderId)?.tableNumber ?? "Takeaway"}</div>
                      <div className="text-[11px] text-muted">{t.lines.map((l) => `${l.qty} × ${l.name}`).join(", ") || t.notes}</div>
                    </div>
                    <Badge tone={statusTone(t.status)}>{ticketStatusLabel(t.status)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Team on shift">
            <ul className="divide-y divide-line">
              {state.staff.filter((s) => s.branch === state.settings.branchName && s.roleId !== "platform_admin" && s.roleId !== "implementation_specialist").slice(0, 6).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div><div className="text-[13px] font-bold text-ink-900">{s.name}</div><div className="text-[11px] text-muted">{s.roleLabel}</div></div>
                  <Badge tone={s.status === "Present" ? "green" : s.status === "Away" ? "amber" : "neutral"}>{s.status}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    );
  }

  if (persona === "cashier") {
    const unpaid = state.invoices.filter((i) => invoiceDue(i) > 0);
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Orders ready to bill" value={openOrders.filter((o) => !state.invoices.some((i) => i.orderId === o.id)).length} hint="Sent to kitchen or served" tone="brand" />
          <StatCard label="Bills awaiting payment" value={unpaid.length} hint={unpaid.map((i) => i.number).join(", ") || "None"} tone={unpaid.length ? "amber" : "green"} />
          <StatCard label="Collected today" value={inr(sales)} hint="Manual payment records" tone="green" />
          <StatCard label="Payments recorded" value={state.invoices.reduce((s, i) => s + i.payments.filter((p) => p.kind === "PAYMENT").length, 0)} hint="Cash, UPI and card records" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Orders on the floor">
            <ul className="divide-y divide-line">
              {state.orders.filter((o) => !["CANCELLED"].includes(o.status)).slice(0, 5).map((o) => {
                const inv = state.invoices.find((i) => i.orderId === o.id);
                return (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0"><div className="text-[13px] font-bold text-ink-900">{o.number} · {o.tableNumber ?? (o.type === "TAKEAWAY" ? "Takeaway" : "Delivery")}</div><div className="text-[11px] text-muted">{o.lines.reduce((s, l) => s + l.qty, 0)} items · {orderStatusLabel(o.status)}{inv ? ` · ${inv.number}` : ""}</div></div>
                    <Badge tone={statusTone(o.status)}>{orderStatusLabel(o.status)}</Badge>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title="Recent payments">
            <ul className="divide-y divide-line">
              {state.invoices.flatMap((i) => i.payments.map((p) => ({ ...p, invoiceNumber: i.number }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div><div className="text-[13px] font-bold text-ink-900">{p.invoiceNumber} · {p.method}</div><div className="text-[11px] text-muted">{p.kind === "REFUND" ? "Refund record" : `Ref ${p.reference}`} · {fmtTime(p.at)}</div></div>
                  <span className={`text-[13px] font-bold ${p.kind === "REFUND" ? "text-amber-800" : "text-emerald-700"}`}>{p.kind === "REFUND" ? "−" : ""}{inr(p.amountPaise)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    );
  }

  if (persona === "waiter") {
    const myOrders = state.orders.filter((o) => !["PAID", "CANCELLED"].includes(o.status));
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Free tables" value={tablesFree} hint={`${state.tables.length} tables on this floor`} tone="green" />
          <StatCard label="Occupied" value={tablesOccupied} hint={state.tables.filter((t) => t.status === "OCCUPIED").map((t) => t.number).join(", ") || "None"} tone="brand" />
          <StatCard label="Reserved" value={tablesReserved} hint={state.tables.filter((t) => t.status === "RESERVED").map((t) => `${t.number} · ${t.reservation?.time}`).join(", ") || "None"} />
          <StatCard label="My open orders" value={myOrders.length} hint={myOrders.map((o) => o.tableNumber ?? o.number).join(", ") || "None"} />
        </div>
        <Panel title="Orders in progress" subtitle="Kitchen status is visible to every waiter.">
          {myOrders.length === 0 ? <p className="text-sm text-muted">No open orders.</p> : (
            <ul className="divide-y divide-line">
              {myOrders.map((o) => {
                const tk = state.tickets.find((t) => t.orderId === o.id);
                return (
                  <li key={o.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[13px] font-bold text-ink-900">{o.number} · {o.tableNumber ? `Table ${o.tableNumber}` : o.type === "TAKEAWAY" ? "Takeaway" : "Delivery"}</div>
                      <div className="flex gap-2"><Badge tone={statusTone(o.status)}>{orderStatusLabel(o.status)}</Badge>{tk && <Badge tone={statusTone(tk.status)}>KOT #{tk.kotNo} · {ticketStatusLabel(tk.status)}</Badge>}</div>
                    </div>
                    <div className="mt-1 text-[11.5px] text-muted">{o.lines.map((l) => `${l.qty} × ${l.name}${l.modifiers.length ? ` (${l.modifiers.map((m) => m.name).join(", ")})` : ""}`).join(" · ")}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    );
  }

  if (persona === "kitchen") {
    const byStatus = (s: TicketStatus) => state.tickets.filter((t) => t.status === s && t.ticketType !== "MODIFICATION");
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="New tickets" value={byStatus("NEW").length} hint="Accept to start" tone="brand" />
          <StatCard label="Preparing" value={byStatus("ACCEPTED").length + byStatus("PREPARING").length} hint="Accepted or cooking" tone="amber" />
          <StatCard label="Ready to serve" value={byStatus("READY").length} hint="Call the waiter" tone="green" />
        </div>
        <Panel title="Tickets on the board" subtitle="Large text, no prices, no payment details.">
          {state.tickets.filter((t) => t.status !== "SERVED").length === 0 ? <p className="text-sm text-muted">No active tickets. The board is clear.</p> : (
            <ul className="divide-y divide-line">
              {state.tickets.filter((t) => t.status !== "SERVED").slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><div className="text-[13.5px] font-bold text-ink-900">KOT #{t.kotNo} · {state.orders.find((o) => o.id === t.orderId)?.tableNumber ?? "Takeaway"}</div><div className="text-[11px] text-muted">{t.lines.map((l) => `${l.qty} × ${l.name}`).join(", ") || t.notes}</div></div>
                  <div className="flex shrink-0 gap-2"><Badge tone={t.ticketType === "NEW" ? "teal" : t.ticketType === "ADDITION" ? "violet" : "red"}>{ticketTypeLabel(t.ticketType)}</Badge><Badge tone={statusTone(t.status)}>{ticketStatusLabel(t.status)}</Badge></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    );
  }

  // inventory_manager
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Stock value" value={inr(stockValue(state.stock))} hint="On-hand quantity × sample cost" tone="brand" />
        <StatCard label="Low stock" value={low.length} hint={low.map((l) => l.name).join(", ") || "All above par"} tone={low.length ? "amber" : "green"} />
        <StatCard label="Stock movements" value={state.movements.length} hint="Each logged with a reason" />
        <StatCard label="Purchase orders" value={state.purchaseOrders.length} hint={`${pendingPos.length} awaiting delivery`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Low stock items" subtitle="Below the par level">
          {low.length === 0 ? <p className="text-sm text-muted">Everything is above par.</p> : (
            <ul className="divide-y divide-line">
              {low.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div><div className="text-[13px] font-bold text-ink-900">{s.name}</div><div className="text-[11px] text-muted">Par {s.par} {s.unit}</div></div>
                  <span className="text-[13px] font-extrabold text-amber-800">{s.qty} {s.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Open purchase orders">
          <ul className="divide-y divide-line">
            {state.purchaseOrders.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                <div><div className="text-[13px] font-bold text-ink-900">{p.number} · {p.ingredientName}</div><div className="text-[11px] text-muted">{p.supplierName} · {p.qty} {p.unit}</div></div>
                <Badge tone={p.status === "RECEIVED" ? "green" : "amber"}>{p.status === "RECEIVED" ? `Received${p.grnNumber ? ` · ${p.grnNumber}` : ""}` : "Ordered"}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

export function TablesScreen({
  selectable = false,
  selectedTableId,
  onSelect,
  allowManage = false,
  actor = "Priya Reddy",
  actorRole = "Branch Manager",
}: {
  selectable?: boolean;
  selectedTableId?: string | null;
  onSelect?: (id: string) => void;
  allowManage?: boolean;
  actor?: string;
  actorRole?: string;
}) {
  const { state, dispatch } = useDemo();
  const [area, setArea] = useState("All");
  const [newNumber, setNewNumber] = useState("");
  const [newSeats, setNewSeats] = useState("4");
  const [newArea, setNewArea] = useState<"Ground floor" | "Terrace">("Ground floor");
  const [guestName, setGuestName] = useState("");
  const [guestTime, setGuestTime] = useState("7:30 PM");
  const [guests, setGuests] = useState("4");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manageSelectedId, setManageSelectedId] = useState<string | null>(null);
  const areas = ["All", "Ground floor", "Terrace"];
  const shown = state.tables.filter((t) => area === "All" || t.area === area);
  const clickable = selectable || allowManage;
  const activeSelectedId = selectable ? selectedTableId : manageSelectedId;
  const selected = state.tables.find((t) => t.id === activeSelectedId) ?? null;
  const activeOrder = (tableId: string) => state.orders.find((o) => o.tableId === tableId && !["PAID", "CANCELLED"].includes(o.status));

  const addTable = () => {
    setError(null); setMessage(null);
    const num = newNumber.trim().toUpperCase();
    if (!num) { setError("Enter a table number."); return; }
    if (state.tables.some((t) => t.number.toUpperCase() === num)) { setError(`Table ${num} already exists. Choose another number.`); return; }
    const seats = Number(newSeats);
    if (!Number.isFinite(seats) || seats < 1 || seats > 30) { setError("Seats must be between 1 and 30."); return; }
    dispatch({ type: "ADD_TABLE", number: num, seats, area: newArea, actor, actorRole });
    setMessage(`Table ${num} added to ${newArea}. Soft-deleted numbers can be reused in the live app.`);
    setNewNumber("");
  };
  const reserve = () => {
    setError(null); setMessage(null);
    if (!selected) { setError("Select a free table first."); return; }
    if (selected.status === "OCCUPIED") { setError("This table is occupied. Free it or choose another table."); return; }
    if (!guestName.trim()) { setError("Enter the guest name for the reservation."); return; }
    dispatch({ type: "RESERVE_TABLE", tableId: selected.id, guestName, time: guestTime, guests: Math.max(1, Number(guests) || 1), actor, actorRole });
    setMessage(`Table ${selected.number} reserved for ${guestName.trim()} at ${guestTime}.`);
    setGuestName("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {areas.map((a) => (
          <button key={a} type="button" aria-pressed={area === a} onClick={() => setArea(a)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${area === a ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{a}</button>
        ))}
        <span className="ml-auto text-[11.5px] text-muted">{state.tables.filter((t) => t.status === "FREE").length} free · {state.tables.filter((t) => t.status === "OCCUPIED").length} occupied · {state.tables.filter((t) => t.status === "RESERVED").length} reserved</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4" data-tour="tables-grid">
        {shown.map((t) => {
          const isSelected = activeSelectedId === t.id;
          const order = activeOrder(t.id);
          const tone = t.status === "FREE" ? "border-emerald-200 bg-emerald-50/60" : t.status === "OCCUPIED" ? "border-brand-300 bg-brand-50/70" : "border-amber-200 bg-amber-50/60";
          const inner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span className="font-display text-xl font-semibold text-ink-900">{t.number}</span>
                <Badge tone={t.status === "FREE" ? "green" : t.status === "OCCUPIED" ? "amber" : "blue"}>{t.status === "FREE" ? "Free" : t.status === "OCCUPIED" ? "Occupied" : "Reserved"}</Badge>
              </div>
              <div className="mt-1 text-[11px] text-ink-600">{t.seats} seats · {t.area}</div>
              {t.reservation && <div className="mt-1.5 text-[11px] font-semibold text-ink-800">{t.reservation.guestName} · {t.reservation.time} · {t.reservation.guests} guests</div>}
              {order && <div className="mt-1.5 text-[11px] text-ink-700">Open order {order.number}</div>}
              {clickable && <div className="mt-2 text-[11px] font-bold text-brand-700">{isSelected ? "Selected" : selectable ? (t.status === "OCCUPIED" ? "Tap to add items" : "Tap to start an order") : (t.status === "FREE" ? "Tap to select for reservation" : "Tap to select")}</div>}
            </>
          );
          return clickable ? (
            <button
              key={t.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => { if (selectable) onSelect?.(t.id); else { setManageSelectedId(t.id); setError(null); setMessage(null); } }}
              className={`min-h-[112px] rounded-[12px] border p-3 text-left transition-all hover:shadow-[0_2px_8px_rgba(41,37,33,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${tone} ${isSelected ? "ring-2 ring-brand-500 ring-offset-2" : ""}`}
            >
              {inner}
            </button>
          ) : (
            <div key={t.id} className={`min-h-[100px] rounded-[12px] border p-3 ${tone}`}>{inner}</div>
          );
        })}
      </div>

      {allowManage && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Add a table" subtitle="New tables are available immediately for service.">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Table number"><input value={newNumber} onChange={(e) => setNewNumber(e.target.value)} placeholder="e.g. T-13" className={inputCls} /></Field>
              <Field label="Seats"><input type="number" min={1} max={30} value={newSeats} onChange={(e) => setNewSeats(e.target.value)} className={inputCls} /></Field>
              <Field label="Area"><select value={newArea} onChange={(e) => setNewArea(e.target.value as "Ground floor" | "Terrace")} className={inputCls}><option>Ground floor</option><option>Terrace</option></select></Field>
            </div>
            <button type="button" onClick={addTable} className={`${btnSecondary} mt-3`}><Plus className="h-4 w-4" aria-hidden="true" /> Add table</button>
          </Panel>
          <Panel title="Reserve a table" subtitle={selected ? `Selected: ${selected.number} (${selected.status})` : "Select a free table above to reserve it."}>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Guest name"><input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="e.g. Meera Rao" className={inputCls} /></Field>
              <Field label="Time"><input value={guestTime} onChange={(e) => setGuestTime(e.target.value)} placeholder="7:30 PM" className={inputCls} /></Field>
              <Field label="Guests"><input type="number" min={1} max={30} value={guests} onChange={(e) => setGuests(e.target.value)} className={inputCls} /></Field>
            </div>
            <button type="button" onClick={reserve} disabled={!selected} data-tour="table-reserve" className={`${btnSecondary} mt-3`}><Clock3 className="h-4 w-4" aria-hidden="true" /> Reserve table</button>
          </Panel>
        </div>
      )}
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <Callout tone="good">{message}</Callout>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kitchen board and ticket card
// ---------------------------------------------------------------------------

export function KitchenTicketCard({
  ticket,
  actor,
  actorRole,
  focused = false,
  onPreview,
}: {
  ticket: KitchenTicket;
  actor: string;
  actorRole: string;
  focused?: boolean;
  onPreview?: (id: string) => void;
}) {
  const { state, dispatch } = useDemo();
  const order = state.orders.find((o) => o.id === ticket.orderId);
  const action = nextTicketAction(ticket);
  const typeTone = ticket.ticketType === "NEW" ? "teal" : ticket.ticketType === "ADDITION" ? "violet" : "red";
  return (
    <article data-tour="kitchen-ticket" className={`rounded-[14px] border bg-white ${focused ? "border-brand-400 shadow-[0_4px_16px_rgba(41,37,33,0.10)]" : "border-line"}`} aria-label={`Kitchen ticket KOT ${ticket.kotNo}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-[22px] font-semibold leading-none text-ink-900">KOT #{ticket.kotNo}</span>
            <Badge tone={typeTone}>{ticketTypeLabel(ticket.ticketType)}</Badge>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-600">
            <span className="font-bold text-ink-900">{order?.tableNumber ? `Table ${order.tableNumber}` : order?.type === "TAKEAWAY" ? "Takeaway" : "Delivery"}</span>
            <span>{order?.number}</span>
            <span>{order?.waiterName ?? order?.channel === "COUNTER" ? (order?.waiterName ?? "Counter") : ""}</span>
            <span>{fmtTime(ticket.createdAt)}</span>
          </div>
        </div>
        <Badge tone={statusTone(ticket.status)}>{ticketStatusLabel(ticket.status)}</Badge>
      </div>
      {ticket.ticketType === "MODIFICATION" && ticket.lines.length === 0 ? (
        <div className="px-4 py-5 sm:px-5">
          <p className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-3 text-[15px] font-bold text-red-900">{ticket.notes || "Order changed"}</p>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-600">A change ticket needs only acknowledgement. Acknowledge it so the floor knows the kitchen has seen the change.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line px-4 sm:px-5">
          {ticket.lines.map((l) => (
            <li key={l.id} className="py-3">
              <div className="flex items-start gap-3">
                <span className="flex h-8 min-w-[34px] shrink-0 items-center justify-center rounded-[7px] bg-ink-900 px-2 text-sm font-extrabold text-white">{l.qty}</span>
                <div className="min-w-0">
                  <div className="text-[15px] font-extrabold leading-snug text-ink-900">{l.name}</div>
                  {l.modifiers.length > 0 && <div className="mt-0.5 text-[12.5px] font-semibold text-brand-800">{l.modifiers.map((m) => `+ ${m.name}`).join(" · ")}</div>}
                  {l.notes && <div className="mt-1 inline-block rounded-[6px] border border-amber-200 bg-amber-50 px-2 py-0.5 text-[12.5px] font-bold text-amber-900">Note: {l.notes}</div>}
                  <div className="mt-0.5 text-[10.5px] uppercase tracking-wide text-muted">{l.station}</div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ticket.notes && ticket.lines.length > 0 && <div className="mx-4 mb-3 rounded-[8px] border border-line bg-canvas px-3 py-2 text-[12px] font-semibold text-ink-700 sm:mx-5">Order note: {ticket.notes}</div>}
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        {action ? (
          <button type="button" onClick={() => dispatch({ type: "ADVANCE_TICKET", ticketId: ticket.id, actor, actorRole })} data-tour="kitchen-action" className={btnPrimary}>
            {action.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Ticket complete</span>
        )}
        <button type="button" onClick={() => onPreview?.(ticket.id)} data-tour="kot-open" className={btnSecondary}><Printer className="h-4 w-4" aria-hidden="true" /> Preview KOT</button>
        <span className="ml-auto text-[11px] text-muted">No prices or payment details on a KOT</span>
      </div>
    </article>
  );
}

export function KitchenBoardScreen({
  actor,
  actorRole,
  focusTicketId,
  compact = false,
  showFilter = true,
}: {
  actor: string;
  actorRole: string;
  focusTicketId?: string;
  compact?: boolean;
  showFilter?: boolean;
}) {
  const { state } = useDemo();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ACTIVE" | "ALL" | "NEW" | "PREPARING" | "READY" | "SERVED">("ACTIVE");
  const focus = focusTicketId ? state.tickets.find((t) => t.id === focusTicketId) : undefined;
  const active = state.tickets.filter((t) => t.status !== "SERVED");
  if (focus && focus.status === "SERVED") {
    // keep the focused ticket visible even after completion so the last action is clear
  }
  const filtered = state.tickets.filter((t) => {
    if (focusTicketId && t.id === focusTicketId) return false;
    if (filter === "ACTIVE") return t.status !== "SERVED";
    if (filter === "ALL") return true;
    if (filter === "PREPARING") return t.status === "ACCEPTED" || t.status === "PREPARING";
    return t.status === filter;
  });
  useEffect(() => {
    if (!previewId) return;
    if (!state.tickets.some((t) => t.id === previewId)) setPreviewId(null);
  }, [previewId, state.tickets]);

  return (
    <div className="space-y-4">
      {focus && <KitchenTicketCard ticket={focus} actor={actor} actorRole={actorRole} focused onPreview={setPreviewId} />}
      {!focus && active.length === 0 && <Callout tone="good" title="Kitchen queue is clear">Send an order to the kitchen to see a new ticket here.</Callout>}
      {showFilter && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Kitchen ticket filter">
          {([["ACTIVE", "Active"], ["NEW", "New"], ["PREPARING", "Preparing"], ["READY", "Ready"], ["ALL", "All (incl. served)"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${filter === id ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{label}</button>
          ))}
          <span className="ml-auto text-[11.5px] text-muted">{active.length} active · {state.tickets.length - active.length} served</span>
        </div>
      )}
      {!compact && (
        <div className="space-y-3">
          {filtered.length === 0 && <p className="rounded-[10px] border border-dashed border-line-strong bg-white p-4 text-xs text-muted">No tickets in this filter.</p>}
          {filtered.map((t) => <KitchenTicketCard key={t.id} ticket={t} actor={actor} actorRole={actorRole} onPreview={setPreviewId} />)}
        </div>
      )}
      {compact && active.length > 0 && (
        <div className="space-y-3">{active.slice(0, 3).map((t) => <KitchenTicketCard key={t.id} ticket={t} actor={actor} actorRole={actorRole} onPreview={setPreviewId} />)}</div>
      )}
      {previewId && (
        <Panel title="Kitchen order ticket preview" subtitle="58mm and 80mm layouts · same code as the live app" right={<button type="button" onClick={() => setPreviewId(null)} className={btnGhost}>Close preview</button>}>
          <PrintPreviewPanel kind="kot" ticketId={previewId} actor={actor} actorRole={actorRole} />
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Billing workspace, invoice detail and payments
// ---------------------------------------------------------------------------

const METHOD_LABEL: Record<PaymentMethod, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card" };

export function InvoicePaymentPanel({
  invoice,
  actor,
  actorRole,
  allowPayment = true,
  allowRefund = false,
  compact = false,
}: {
  invoice: DemoInvoice;
  actor: string;
  actorRole: string;
  allowPayment?: boolean;
  allowRefund?: boolean;
  compact?: boolean;
}) {
  const { state, dispatch } = useDemo();
  const due = invoiceDue(invoice);
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>("UPI");
  const [refundMessage, setRefundMessage] = useState<string | null>(null);
  const [refundError, setRefundError] = useState<string | null>(null);
  const refundable = Math.max(0, invoice.paidPaise - invoice.refundedPaise);
  const quickRefs: Record<PaymentMethod, string> = { CASH: "Cash counter receipt", UPI: "UPI ref on phone", CARD: "Card machine slip no." };

  const pay = () => {
    setError(null); setMessage(null);
    if (due <= 0) { setError("This bill is already paid in full."); return; }
    const rupees = amount.trim() ? Number(amount) : due / 100;
    if (!Number.isFinite(rupees) || rupees <= 0) { setError("Enter a payment amount greater than zero."); return; }
    const paise = Math.round(rupees * 100);
    if (paise > due) { setError(`Amount cannot be more than the balance due (${inr(due)}).`); return; }
    dispatch({ type: "RECORD_PAYMENT", invoiceId: invoice.id, method, reference, amountPaise: paise, actor, actorRole });
    setMessage(`${METHOD_LABEL[method]} payment record saved${paise < due ? ". The rest stays outstanding." : ". The bill is now paid in full."} No payment gateway was contacted.`);
    setAmount(""); setReference("");
  };

  const refund = () => {
    setRefundError(null); setRefundMessage(null);
    if (refundable <= 0) { setRefundError("This invoice has no refundable amount."); return; }
    const rupees = Number(refundAmount);
    if (!Number.isFinite(rupees) || rupees <= 0) { setRefundError("Enter a refund amount greater than zero."); return; }
    const paise = Math.round(rupees * 100);
    if (paise > refundable) { setRefundError(`Refund cannot be more than the refundable amount (${inr(refundable)}).`); return; }
    if (!refundReason.trim()) { setRefundError("Enter a reason for the refund record."); return; }
    dispatch({ type: "RECORD_REFUND", invoiceId: invoice.id, amountPaise: paise, reason: refundReason, method: refundMethod, actor, actorRole });
    setRefundMessage(`Refund record of ${inr(paise)} saved. This demo moves no money and contacts no bank or gateway.`);
    setRefundAmount(""); setRefundReason("");
  };

  return (
    <div className={compact ? "space-y-3" : "grid gap-4 lg:grid-cols-[1.02fr_0.98fr]"}>
      <Panel pad={!compact} className={compact ? "!p-0" : "!p-0"} title={undefined}>
        <div className="border-b border-line bg-canvas/70 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-brand-700">Bill · synthetic sample</div>
              <h3 className="mt-0.5 font-display text-[21px] font-semibold text-ink-900">{invoice.number}</h3>
              <div className="mt-0.5 text-[11.5px] text-muted">{invoice.orderNumber} · {invoice.tableNumber ? `Table ${invoice.tableNumber}` : invoice.orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"} · {fmtDateTime(invoice.createdAt)}</div>
            </div>
            <Badge tone={statusTone(invoice.status)}>{invoice.status === "PAID" ? "Paid" : invoice.status === "PARTIAL" ? "Partially paid" : invoice.status === "CANCELLED" ? "Cancelled" : "Payment pending"}</Badge>
          </div>
        </div>
        <div className="px-4 py-3 sm:px-5"><BillLines invoice={invoice} /></div>
      </Panel>

      <div className="space-y-4">
        {allowPayment && due > 0 && (
          <Panel title="Record payment" subtitle="Record money your staff already collected. This is not a gateway charge.">
            <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Payment method" data-tour="bill-method">
              {(["CASH", "UPI", "CARD"] as PaymentMethod[]).map((m) => (
                <button key={m} type="button" aria-pressed={method === m} onClick={() => { setMethod(m); setError(null); }} className={`min-h-[56px] rounded-[10px] border px-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${method === m ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:bg-brand-50/60"}`}>
                  <span className="block text-[13px] font-bold text-ink-900">{METHOD_LABEL[m]}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted">{m === "CASH" ? "Cash at counter" : m === "UPI" ? "UPI on guest phone" : "Card machine"}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Amount received (₹)" hint="Leave blank to receive the full balance">
                <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={(due / 100).toFixed(2)} className={inputCls} />
              </Field>
              <Field label="Reference (optional)">
                <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder={quickRefs[method]} data-tour="bill-ref" className={inputCls} />
              </Field>
            </div>
            <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-muted">Balance due now</dt><dd className="font-bold text-ink-900">{inr(due)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">After this payment</dt><dd className="font-semibold text-emerald-700">{inr(Math.max(0, due - Math.round((amount.trim() ? Number(amount) : due / 100) * 100)))}</dd></div>
            </dl>
            {error && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
            {message && <p role="status" className="mt-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800">{message}</p>}
            <button type="button" onClick={pay} data-tour="bill-record" className={`${btnPrimary} mt-3 w-full`}><CreditCard className="h-4 w-4" aria-hidden="true" /> Record {METHOD_LABEL[method]} payment</button>
          </Panel>
        )}
        {due <= 0 && (
          <Callout tone="good" title="Paid in full">No balance is due. A reprint preview is available below in the printing step; every reprint is recorded.</Callout>
        )}

        {invoice.payments.length > 0 && (
          <Panel title="Payment records">
            <ul className="divide-y divide-line">
              {invoice.payments.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-ink-900">{p.kind === "REFUND" ? "Refund record" : `${METHOD_LABEL[p.method]} payment`}</div>
                    <div className="mt-0.5 break-words text-[11px] text-muted">{p.kind === "REFUND" ? p.reference : `Ref ${p.reference}`} · {fmtDateTime(p.at)}</div>
                  </div>
                  <span className={`shrink-0 text-[13px] font-bold ${p.kind === "REFUND" ? "text-amber-800" : "text-emerald-700"}`}>{p.kind === "REFUND" ? "−" : ""}{inr(p.amountPaise)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-2.5 text-[12.5px]"><span className="text-muted">Net collected</span><span className="font-bold text-ink-900">{inr(invoiceNetPaid(invoice))}</span></div>
          </Panel>
        )}

        {allowRefund && (
          <Panel title="Record a refund" subtitle="Refund records are for money returned outside KAROBIX. No gateway or bank is contacted.">
            {refundable <= 0 ? <Callout tone="info">No refundable amount is available on this invoice.</Callout> : (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Refund amount (₹)"><input type="number" min="0.01" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder={(refundable / 100).toFixed(2)} className={inputCls} /></Field>
                  <Field label="Refund method"><select value={refundMethod} onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)} className={inputCls}><option value="UPI">UPI</option><option value="CASH">Cash</option><option value="CARD">Card</option></select></Field>
                  <Field label="Refundable now"><div className="flex min-h-[44px] items-center font-bold text-ink-900">{inr(refundable)}</div></Field>
                </div>
                <div className="mt-3"><Field label="Reason (required)"><input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="e.g. Wrong dish served (sample)" className={inputCls} /></Field></div>
                {refundError && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{refundError}</p>}
                {refundMessage && <p role="status" className="mt-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800">{refundMessage}</p>}
                <button type="button" onClick={refund} className={`${btnSecondary} mt-3`}>Record refund <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
              </>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

export function BillWorkspace({
  actor,
  actorRole,
  orderId,
  allowOrderSelect = true,
  allowPayment = true,
  maxDiscountPercent,
  compact = false,
}: {
  actor: string;
  actorRole: string;
  orderId?: string | null;
  allowOrderSelect?: boolean;
  allowPayment?: boolean;
  maxDiscountPercent?: number;
  compact?: boolean;
}) {
  const { state, dispatch } = useDemo();
  const candidates = state.orders.filter((o) => !["PAID", "CANCELLED"].includes(o.status) && o.lines.length > 0);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(orderId ?? candidates[0]?.id ?? null);
  const [discountPct, setDiscountPct] = useState("0");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (orderId && orderId !== selectedOrderId) { setSelectedOrderId(orderId); setDiscountPct("0"); setReason(""); setError(null); setMessage(null); }
  }, [orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  const order = state.orders.find((o) => o.id === (orderId ?? selectedOrderId));
  const invoice = order ? state.invoices.find((i) => i.orderId === order.id && i.status !== "CANCELLED") : undefined;
  const maxPct = maxDiscountPercent ?? state.settings.discountApprovalAt;
  const lines = order?.lines ?? [];
  const subtotal = lines.reduce((s, l) => s + lineTotal(l), 0);
  const pct = Math.max(0, Math.min(100, Number(discountPct) || 0));
  const preview = computeBill(lines, Math.round((subtotal * pct) / 100), state.settings.gstRateBps);

  const prepare = () => {
    setError(null); setMessage(null);
    if (!order) { setError("Select an order first."); return; }
    if (pct > maxPct) { setError(`${actorRole} can allow up to ${maxPct}% discount without approval. Ask the owner or manager for a larger discount.`); return; }
    if (pct > 0 && !reason.trim()) { setError("Enter a reason for the discount before preparing the bill."); return; }
    dispatch({ type: "GENERATE_BILL", orderId: order.id, discountPaise: preview.discountPaise, discountReason: pct > 0 ? `${pct}% · ${reason.trim()}` : "", actor, actorRole });
    setMessage(`Bill prepared for ${order.number}. Review the tax breakdown, then record the guest's payment.`);
  };

  return (
    <div className="space-y-4">
      {allowOrderSelect && !orderId && (
        <Panel title="Choose an order" subtitle="Orders sent to the kitchen or served and not yet paid.">
          {candidates.length === 0 ? <p className="text-sm text-muted">No orders are waiting for billing. Send an order to the kitchen first.</p> : (
            <div className="grid gap-2 sm:grid-cols-2" data-tour="bill-orders">
              {candidates.map((o) => {
                const inv = state.invoices.find((i) => i.orderId === o.id && i.status !== "CANCELLED");
                const active = o.id === selectedOrderId;
                return (
                  <button key={o.id} type="button" aria-pressed={active} onClick={() => { setSelectedOrderId(o.id); setError(null); setMessage(null); }} className={`rounded-[10px] border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${active ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:bg-brand-50/60"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold text-ink-900">{o.number} · {o.tableNumber ? `Table ${o.tableNumber}` : o.type === "TAKEAWAY" ? "Takeaway" : "Delivery"}</span>
                      <Badge tone={inv ? (invoiceDue(inv) > 0 ? "amber" : "green") : statusTone(o.status)}>{inv ? `${inv.number} · ${invoiceDue(inv) > 0 ? "unpaid" : "paid"}` : orderStatusLabel(o.status)}</Badge>
                    </div>
                    <div className="mt-1 text-[11.5px] text-muted">{o.lines.reduce((s, l) => s + l.qty, 0)} items · {inr(o.lines.reduce((s, l) => s + lineTotal(l), 0))} before tax</div>
                  </button>
                );
              })}
            </div>
          )}
        </Panel>
      )}

      {!order && <Callout tone="info" title="No order selected">Choose an order above, or send an order to the kitchen first.</Callout>}

      {order && invoice && (
        <>
          {message && <Callout tone="good">{message}</Callout>}
          <InvoicePaymentPanel invoice={invoice} actor={actor} actorRole={actorRole} allowPayment={allowPayment} compact={compact} />
        </>
      )}

      {order && !invoice && (
        <div className={compact ? "space-y-4" : "grid gap-4 lg:grid-cols-[1.05fr_0.95fr]"}>
          <Panel className="!p-0">
            <div className="border-b border-line bg-canvas/70 px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.15em] text-brand-700">Review before billing</div>
                  <h3 className="mt-0.5 font-display text-[21px] font-semibold text-ink-900">{order.number} · {order.tableNumber ? `Table ${order.tableNumber}` : order.type === "TAKEAWAY" ? "Takeaway" : "Delivery"}</h3>
                  <div className="mt-0.5 text-[11.5px] text-muted">{order.lines.reduce((s, l) => s + l.qty, 0)} items · {order.waiterName ? `Served by ${order.waiterName}` : "Counter order"}</div>
                </div>
                <Badge tone={statusTone(order.status)}>{orderStatusLabel(order.status)}</Badge>
              </div>
            </div>
            <div className="px-4 py-3 sm:px-5">
              <table className="w-full text-left text-[12.5px]">
                <thead><tr className="border-b border-line text-[10px] uppercase tracking-wide text-muted"><th className="py-2 pr-2 font-semibold">Item</th><th className="py-2 px-2 text-center font-semibold">Qty</th><th className="py-2 text-right font-semibold">Amount</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {order.lines.map((l) => (
                    <tr key={l.id} className="align-top">
                      <td className="py-2.5 pr-2"><span className="font-semibold text-ink-900">{l.name}</span>{l.modifiers.length > 0 && <span className="mt-0.5 block text-[11px] text-ink-600">{l.modifiers.map((m) => m.name).join(" · ")}</span>}{l.notes && <span className="mt-0.5 block text-[11px] italic text-muted">{l.notes}</span>}</td>
                      <td className="py-2.5 px-2 text-center">{l.qty}</td>
                      <td className="py-2.5 text-right font-semibold">{inr(lineTotal(l))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="Discount, tax and total" subtitle={`GST ${state.settings.gstRateBps / 100}% (sample, configurable) · max discount for ${actorRole}: ${maxPct}%`}>
            <div className="flex flex-wrap items-center gap-2">
              {[0, 5, 10, maxPct].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
                <button key={v} type="button" aria-pressed={pct === v} onClick={() => setDiscountPct(String(v))} className={`min-h-[40px] rounded-[8px] border px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${pct === v ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-700 hover:bg-brand-50"}`}>{v}%</button>
              ))}
              <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-ink-700">Custom <input type="number" min={0} max={100} value={discountPct} onChange={(e) => { setDiscountPct(e.target.value); setError(null); }} aria-label="Discount percent" className="h-10 w-20 rounded-[8px] border border-line-strong px-2 text-sm" /> %</label>
            </div>
            {pct > 0 && (
              <div className="mt-3"><Field label="Discount reason (required)"><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100} placeholder="e.g. Regular guest, service delay" className={inputCls} /></Field></div>
            )}
            <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="font-medium text-ink-900">{inr(preview.subtotalPaise)}</dd></div>
              {preview.discountPaise > 0 && <div className="flex justify-between"><dt className="text-muted">Discount ({pct}%)</dt><dd className="font-medium text-emerald-700">−{inr(preview.discountPaise)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">CGST</dt><dd className="font-medium text-ink-900">{inr(preview.cgstPaise)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">SGST</dt><dd className="font-medium text-ink-900">{inr(preview.sgstPaise)}</dd></div>
              {preview.roundOffPaise !== 0 && <div className="flex justify-between"><dt className="text-muted">Round off</dt><dd className="font-medium text-ink-900">{preview.roundOffPaise > 0 ? "+" : "−"}{inr(Math.abs(preview.roundOffPaise))}</dd></div>}
              <div className="flex justify-between border-t border-line pt-2 text-[16px] font-extrabold text-ink-900"><dt>Grand total</dt><dd>{inr(preview.totalPaise)}</dd></div>
            </dl>
            {error && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
            {message && <p role="status" className="mt-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800">{message}</p>}
            <button type="button" onClick={prepare} data-tour="bill-prepare" className={`${btnPrimary} mt-4 w-full`}><ReceiptText className="h-4 w-4" aria-hidden="true" /> Prepare bill</button>
            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">Preparing the bill saves it as payment pending. The kitchen ticket and order stay unchanged.</p>
          </Panel>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Invoice list, payment history, orders, audit
// ---------------------------------------------------------------------------

export function InvoiceListScreen({
  readOnly = false,
  allowRefund = false,
  actor = "Neha Menon",
  actorRole = "Accountant",
  initialSelectedId,
  limit,
}: {
  readOnly?: boolean;
  allowRefund?: boolean;
  actor?: string;
  actorRole?: string;
  initialSelectedId?: string;
  limit?: number;
}) {
  const { state } = useDemo();
  const [filter, setFilter] = useState<"ALL" | "UNPAID" | "PAID">("ALL");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId ?? state.invoices[0]?.id ?? null);
  const invoices = [...state.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((i) => {
    if (filter === "UNPAID" && invoiceDue(i) <= 0) return false;
    if (filter === "PAID" && invoiceDue(i) > 0) return false;
    const q = query.trim().toLowerCase();
    return !q || i.number.toLowerCase().includes(q) || i.orderNumber.toLowerCase().includes(q) || (i.tableNumber ?? "").toLowerCase().includes(q) || (i.customerName ?? "").toLowerCase().includes(q);
  });
  const shown = limit ? invoices.slice(0, limit) : invoices;
  const selected = state.invoices.find((i) => i.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([["ALL", "All"], ["UNPAID", "Unpaid"], ["PAID", "Paid"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${filter === id ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{label}</button>
        ))}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search bill, order or table" aria-label="Search invoices" className={`${inputCls} pl-9`} />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
        <Panel title={`Invoices (${invoices.length})`} subtitle={readOnly ? "Read-only view" : "Select an invoice to review its tax breakdown and payments."} pad={false}>
          <ul className="divide-y divide-line">
            {shown.length === 0 && <li className="px-4 py-5 text-xs text-muted">No invoice matches this filter.</li>}
            {shown.map((i) => {
              const active = i.id === selectedId;
              return (
                <li key={i.id}>
                  <button type="button" onClick={() => setSelectedId(i.id)} aria-pressed={active} className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 sm:px-5 ${active ? "bg-brand-50" : "hover:bg-brand-50/50"}`}>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-ink-900">{i.number}</div>
                      <div className="mt-0.5 text-[11px] text-muted">{i.tableNumber ? `Table ${i.tableNumber}` : i.orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"} · {i.orderNumber} · {fmtTime(i.createdAt)}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[13px] font-extrabold text-ink-900">{inr(i.totalPaise)}</div>
                      <Badge tone={statusTone(i.status)}>{i.status === "PAID" ? "Paid" : i.status === "PARTIAL" ? "Partial" : "Unpaid"}</Badge>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
        <div className="min-w-0">
          {selected ? (
            <div className="space-y-3">
              {readOnly && <Callout tone="readonly"><strong>Read-only:</strong> you can inspect this invoice and its payment records, but cannot change or record anything.</Callout>}
              <InvoicePaymentPanel invoice={selected} actor={actor} actorRole={actorRole} allowPayment={!readOnly} allowRefund={allowRefund && !readOnly} />
              {!readOnly && (
                <Panel title="Customer receipt preview" subtitle="58mm and 80mm · same layout as the live app">
                  <PrintPreviewPanel kind="receipt" invoiceId={selected.id} defaultWidth={state.settings.printerWidth} actor={actor} actorRole={actorRole} compact />
                </Panel>
              )}
            </div>
          ) : (
            <Callout tone="info">Select an invoice to see its detail.</Callout>
          )}
        </div>
      </div>
    </div>
  );
}

export function PaymentHistoryScreen({ readOnly = false }: { readOnly?: boolean }) {
  const { state } = useDemo();
  const [method, setMethod] = useState<"ALL" | PaymentMethod>("ALL");
  const [kind, setKind] = useState<"ALL" | "PAYMENT" | "REFUND">("ALL");
  const rows = state.invoices.flatMap((inv) => inv.payments.map((p) => ({ ...p, invoiceNumber: inv.number, invoiceId: inv.id, orderNumber: inv.orderNumber })))
    .filter((p) => (method === "ALL" || p.method === method) && (kind === "ALL" || p.kind === kind))
    .sort((a, b) => b.at.localeCompare(a.at));
  const totals: Record<PaymentMethod, number> = { CASH: 0, UPI: 0, CARD: 0 };
  for (const inv of state.invoices) for (const p of inv.payments) if (p.kind === "PAYMENT") totals[p.method] += p.amountPaise;
  const refunds = state.invoices.reduce((s, i) => s + i.refundedPaise, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Cash records" value={inr(totals.CASH)} />
        <StatCard label="UPI records" value={inr(totals.UPI)} />
        <StatCard label="Card records" value={inr(totals.CARD)} />
        <StatCard label="Refund records" value={inr(refunds)} hint="Records only · no money moved" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["ALL", "CASH", "UPI", "CARD"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${method === m ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{m === "ALL" ? "All methods" : METHOD_LABEL[m]}</button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        {([["ALL", "All records"], ["PAYMENT", "Payments"], ["REFUND", "Refunds"]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${kind === k ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{label}</button>
        ))}
      </div>
      <Panel title="Payment records" subtitle={readOnly ? "Read-only view" : "Manual records of money collected or returned outside KAROBIX. No gateway confirmation is implied."} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[12.5px]">
            <thead><tr className="border-b border-line bg-canvas text-[10px] uppercase tracking-wide text-muted"><th className="px-4 py-2.5 font-semibold sm:px-5">Record</th><th className="px-3 py-2.5 font-semibold">Invoice</th><th className="px-3 py-2.5 font-semibold">Method</th><th className="px-3 py-2.5 font-semibold">Reference</th><th className="px-3 py-2.5 font-semibold">Time</th><th className="px-4 py-2.5 text-right font-semibold sm:px-5">Amount</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-5 text-xs text-muted">No payment records match this filter.</td></tr>}
              {rows.map((p) => (
                <tr key={p.id} className="align-top">
                  <td className="px-4 py-3 sm:px-5"><Badge tone={p.kind === "REFUND" ? "amber" : "green"}>{p.kind === "REFUND" ? "Refund" : "Payment"}</Badge></td>
                  <td className="px-3 py-3 font-bold text-ink-900">{p.invoiceNumber}<div className="text-[10.5px] font-normal text-muted">{p.orderNumber}</div></td>
                  <td className="px-3 py-3 text-ink-700">{METHOD_LABEL[p.method]}</td>
                  <td className="max-w-[220px] break-words px-3 py-3 text-ink-600">{p.reference}</td>
                  <td className="px-3 py-3 text-ink-600">{fmtDateTime(p.at)}</td>
                  <td className={`px-4 py-3 text-right font-bold sm:px-5 ${p.kind === "REFUND" ? "text-amber-800" : "text-ink-900"}`}>{p.kind === "REFUND" ? "−" : ""}{inr(p.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export function OrdersListScreen({
  actor,
  actorRole,
  readOnly = false,
  activeOnly = false,
  historyOnly = false,
  allowKitchenAdvance = false,
}: {
  actor: string;
  actorRole: string;
  readOnly?: boolean;
  activeOnly?: boolean;
  historyOnly?: boolean;
  allowKitchenAdvance?: boolean;
}) {
  const { state, dispatch } = useDemo();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const orders = state.orders.filter((o) => {
    if (activeOnly) return !["PAID", "CANCELLED"].includes(o.status);
    if (historyOnly) return ["PAID", "CANCELLED"].includes(o.status);
    return true;
  });
  const selected = state.orders.find((o) => o.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      {readOnly && <Callout tone="readonly"><strong>Read-only:</strong> order history is visible, but no order or kitchen status can be changed.</Callout>}
      <Panel title={historyOnly ? "Completed and cancelled orders" : activeOnly ? "Active orders" : "Orders"} subtitle={`${orders.length} order${orders.length === 1 ? "" : "s"} · tap an order to see its items and kitchen ticket.`} pad={false}>
        <ul className="divide-y divide-line">
          {orders.length === 0 && <li className="px-4 py-5 text-xs text-muted">No orders in this view.</li>}
          {orders.map((o) => {
            const ticket = state.tickets.find((t) => t.orderId === o.id);
            const inv = state.invoices.find((i) => i.orderId === o.id);
            const active = o.id === selectedId;
            return (
              <li key={o.id}>
                <button type="button" onClick={() => setSelectedId(active ? null : o.id)} aria-expanded={active} className={`flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-brand-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 sm:px-5 ${active ? "bg-brand-50" : ""}`}>
                  <div>
                    <div className="text-[13px] font-bold text-ink-900">{o.number} · {o.tableNumber ? `Table ${o.tableNumber}` : o.type === "TAKEAWAY" ? "Takeaway" : "Delivery"}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{o.lines.reduce((s, l) => s + l.qty, 0)} items · {o.waiterName ? `Waiter ${o.waiterName}` : "Counter"} · {fmtTime(o.createdAt)}{inv ? ` · ${inv.number}` : ""}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ticket && <Badge tone={ticket.ticketType === "NEW" ? "teal" : ticket.ticketType === "ADDITION" ? "violet" : "red"}>KOT #{ticket.kotNo} {ticketTypeLabel(ticket.ticketType)}</Badge>}
                    <Badge tone={statusTone(o.status)}>{orderStatusLabel(o.status)}</Badge>
                  </div>
                </button>
                {active && (
                  <div className="border-t border-line bg-canvas/60 px-4 py-3 sm:px-5">
                    <ul className="space-y-1.5 text-[12.5px]">
                      {o.lines.map((l) => (
                        <li key={l.id} className="flex justify-between gap-3"><span className="min-w-0 text-ink-800"><strong>{l.qty} ×</strong> {l.name}{l.modifiers.length > 0 ? ` (${l.modifiers.map((m) => m.name).join(", ")})` : ""}{l.notes ? ` · note: ${l.notes}` : ""}</span><span className="shrink-0 font-semibold text-ink-900">{inr(lineTotal(l))}</span></li>
                      ))}
                    </ul>
                    {o.cancelReason && <p className="mt-2 text-[11.5px] text-red-700">Cancelled: {o.cancelReason}</p>}
                    {!readOnly && allowKitchenAdvance && ticket && nextTicketAction(ticket) && (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => dispatch({ type: "ADVANCE_TICKET", ticketId: ticket.id, actor, actorRole })} className={btnSecondary}>{nextTicketAction(ticket)?.label} <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
                        <span className="text-[11px] text-muted">Kitchen ticket KOT #{ticket.kotNo} is {ticketStatusLabel(ticket.status).toLowerCase()}</span>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

export function AuditTrailScreen({ limit, readOnly = true }: { limit?: number; readOnly?: boolean }) {
  const { state } = useDemo();
  const [query, setQuery] = useState("");
  const [actionFilter, setActionFilter] = useState("ALL");
  const actions = Array.from(new Set(state.audit.map((a) => a.action)));
  const entries = state.audit.filter((a) => {
    const q = query.trim().toLowerCase();
    const qOk = !q || a.actor.toLowerCase().includes(q) || a.action.toLowerCase().includes(q) || a.entity.toLowerCase().includes(q) || a.detail.toLowerCase().includes(q);
    return qOk && (actionFilter === "ALL" || a.action === actionFilter);
  }).slice(0, limit ?? 60);

  return (
    <div className="space-y-3">
      {readOnly && <Callout tone="readonly"><strong>Read-only audit trail.</strong> Entries show who did what, to which record and when. They cannot be edited or deleted from here.</Callout>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search actor, action, record or detail" data-tour="audit-search" aria-label="Search audit trail" className={`${inputCls} pl-9`} />
        </div>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} aria-label="Filter audit action" className={`${inputCls} sm:w-64`}>
          <option value="ALL">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a.replaceAll("_", " ")}</option>)}
        </select>
      </div>
      <Panel pad={false}>
        <ul className="divide-y divide-line">
          {entries.length === 0 && <li className="px-4 py-5 text-xs text-muted">No audit entry matches this filter.</li>}
          {entries.map((a) => (
            <li key={a.id} className="px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{a.action.replaceAll("_", " ")}</Badge>
                  <span className="text-[12px] font-bold text-ink-900">{a.actor}</span>
                  <span className="text-[11px] text-muted">({a.role})</span>
                </div>
                <span className="text-[11px] text-muted">{fmtDateTime(a.at)}</span>
              </div>
              <div className="mt-1 text-[12px] leading-relaxed text-ink-700"><strong>{a.entity}</strong> · {a.detail}</div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
