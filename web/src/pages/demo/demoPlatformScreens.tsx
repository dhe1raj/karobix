import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, Copy, Mail, PlayCircle, ShieldCheck, UserPlus } from "lucide-react";
import { ROLE_BY_ID, inr, type OnboardingLead, type PaymentMethod, type PlatformTenant } from "./demoData";
import { findInvoiceForOrder, findTicketForOrder, useDemo } from "./demoStore";
import {
  Badge,
  btnGhost,
  btnPrimary,
  btnSecondary,
  btnSmall,
  Callout,
  Eyebrow,
  Field,
  inputCls,
  Panel,
  PrintPreviewPanel,
  SampleBadge,
  StatCard,
  Toggle,
} from "./demoWidgets";
import { ServiceModelChooser } from "./demoAdminScreens";

const LEAD_STAGES: OnboardingLead["stage"][] = ["Enquiry", "Requirements", "Proposal", "Provisioning", "Handover"];
const SPECIALISTS = ["Kiran Desai", "Meera Joshi", "Unassigned"];
const TENANT_STAGES: PlatformTenant["stage"][] = ["Provisioning", "Configuration", "Rehearsal", "Handover", "Live"];
const TRAINING_ITEMS = [
  "Owner: daily open and close",
  "Waiter: take and send an order",
  "Kitchen: accept, prepare and mark ready",
  "Cashier: bill, record payment and reprint",
  "Inventory: stock count and purchase order",
  "Manager: discounts, staff and reports",
];
const HANDOVER_ITEMS: Array<{ key: "staff" | "rehearsal" | "training" | "handover"; label: string; text: string }> = [
  { key: "staff", label: "Staff accounts created", text: "Each staff member has the right role and branch." },
  { key: "rehearsal", label: "Rehearsal order completed", text: "A sample order went from table to kitchen to paid bill." },
  { key: "training", label: "Training recorded", text: "The team completed role-based training." },
  { key: "handover", label: "Handover signed off", text: "The restaurant confirms it is ready to go live." },
];

// ---------------------------------------------------------------------------
// Onboarding pipeline
// ---------------------------------------------------------------------------

export function OnboardingPipeline({ actor }: { actor: string }) {
  const { state, dispatch } = useDemo();
  const [restaurant, setRestaurant] = useState("");
  const [contact, setContact] = useState("");
  const [city, setCity] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const addLead = () => {
    setError(null); setMessage(null);
    if (!restaurant.trim()) { setError("Enter the restaurant name."); return; }
    dispatch({ type: "ADD_LEAD", restaurant, contact, city, owner: actor });
    setMessage(`${restaurant.trim()} added to the pipeline at Enquiry.`);
    setRestaurant(""); setContact(""); setCity("");
  };
  const move = (lead: OnboardingLead) => {
    const idx = LEAD_STAGES.indexOf(lead.stage);
    if (idx < 0 || idx === LEAD_STAGES.length - 1) return;
    const next = LEAD_STAGES[idx + 1];
    dispatch({ type: "MOVE_LEAD", leadId: lead.id, stage: next });
    setMessage(`${lead.restaurant} moved from ${lead.stage} to ${next}.${next === "Provisioning" ? " Create the tenant in the Provisioning step." : ""}`);
  };

  return (
    <div className="space-y-4">
      <Callout tone="synthetic" title="Synthetic platform workspace">These leads are sample records for the Platform Administrator role. No live platform account exists for this role in this release, so live platform writes are NOT VERIFIED.</Callout>
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <Callout tone="good">{message}</Callout>}
      <Panel title="Add an enquiry" subtitle="A new lead starts at Enquiry. Move it stage by stage as the conversation progresses.">
        <div className="grid gap-3 sm:grid-cols-[1.2fr_0.9fr_0.7fr_auto] sm:items-end">
          <Field label="Restaurant"><input value={restaurant} onChange={(e) => setRestaurant(e.target.value)} placeholder="e.g. Konaseema Ruchulu" className={inputCls} /></Field>
          <Field label="Contact person"><input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Name" className={inputCls} /></Field>
          <Field label="City"><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Vijayawada" className={inputCls} /></Field>
          <button type="button" onClick={addLead} className={btnPrimary}><UserPlus className="h-4 w-4" aria-hidden="true" /> Add lead</button>
        </div>
      </Panel>
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {LEAD_STAGES.map((stage) => {
          const items = state.leads.filter((l) => l.stage === stage);
          return (
            <section key={stage} aria-label={`${stage} stage`} className="rounded-[12px] border border-line bg-canvas/70 p-2.5">
              <header className="flex items-center justify-between gap-2 px-1 py-1.5">
                <h4 className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink-700">{stage}</h4>
                <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[10.5px] font-bold text-muted">{items.length}</span>
              </header>
              <ul className="space-y-2">
                {items.map((l) => (
                  <li key={l.id} className={`rounded-[10px] border bg-white p-3 ${l.id === "lead-1" ? "border-brand-300" : "border-line"}`}>
                    <div className="text-[12.5px] font-bold leading-snug text-ink-900">{l.restaurant}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{l.contact} · {l.city}</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {l.id === "lead-1" && <Badge tone="blue">Assigned to {l.owner}</Badge>}
                      {l.id === "lead-2" && <Badge tone="neutral">New enquiry</Badge>}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-ink-600">{l.nextStep}</p>
                    {LEAD_STAGES.indexOf(stage) < LEAD_STAGES.length - 1 && (
                      <button type="button" onClick={() => move(l)} className={`${btnSmall} mt-2.5 w-full`}>Move to {LEAD_STAGES[LEAD_STAGES.indexOf(stage) + 1]} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    )}
                  </li>
                ))}
                {items.length === 0 && <li className="rounded-[9px] border border-dashed border-line px-2.5 py-3 text-[11px] text-muted">No leads at this stage.</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Provisioning
// ---------------------------------------------------------------------------

export function TenantProvisioning({ actor }: { actor: string }) {
  const { state, dispatch } = useDemo();
  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [branch, setBranch] = useState("");
  const [plan, setPlan] = useState("Growth (sample)");
  const [serviceModel, setServiceModel] = useState("Mixed (waiter + counter)");
  const [printerWidth, setPrinterWidth] = useState<58 | 80>(58);
  const [specialist, setSpecialist] = useState("Kiran Desai");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastProvisioned, setLastProvisioned] = useState<string | null>(null);

  const provision = () => {
    setError(null); setMessage(null);
    if (!name.trim()) { setError("Enter the restaurant name."); return; }
    if (!ownerName.trim()) { setError("Enter the owner's name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim())) { setError("Enter a valid owner email."); return; }
    if (!branch.trim()) { setError("Enter the first branch name."); return; }
    if (state.tenants.some((t) => t.name.toLowerCase() === name.trim().toLowerCase())) { setError("A tenant with that restaurant name already exists."); return; }
    dispatch({ type: "PROVISION_TENANT", name, ownerName, ownerEmail, branch, plan, serviceModel, printerWidth, specialist });
    setMessage(`${name.trim()} was provisioned in the Provisioning stage for ${branch.trim()}. An invitation code is ready for the owner. No email is sent (SMTP is not configured).`);
    setLastProvisioned(name.trim());
    setName(""); setOwnerName(""); setOwnerEmail(""); setBranch("");
  };

  return (
    <div className="space-y-4">
      <Callout tone="synthetic" title="Synthetic provisioning">Creating a tenant here changes only this browser's sample data. It does not create a real account, database row or email.</Callout>
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <Panel title="Create a restaurant tenant" subtitle="One record for the restaurant, its owner, first branch and onboarding stage.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Restaurant name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Konaseema Ruchulu" className={inputCls} /></Field>
            <Field label="First branch"><input value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="e.g. Vijayawada" className={inputCls} /></Field>
            <Field label="Owner name"><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Full name" className={inputCls} /></Field>
            <Field label="Owner email"><input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="owner@restaurant.in" className={inputCls} /></Field>
            <Field label="Plan (sample)"><select value={plan} onChange={(e) => setPlan(e.target.value)} className={inputCls}>{["Starter (sample)", "Growth (sample)", "Multi-branch (sample)"].map((p) => <option key={p}>{p}</option>)}</select></Field>
            <Field label="Service model capture"><select value={serviceModel} onChange={(e) => setServiceModel(e.target.value)} className={inputCls}>{["Counter", "Waiter", "Mixed (waiter + counter)"].map((p) => <option key={p}>{p}</option>)}</select></Field>
            <Field label="First printer width"><select value={printerWidth} onChange={(e) => setPrinterWidth(Number(e.target.value) as 58 | 80)} className={inputCls}><option value={58}>58mm</option><option value={80}>80mm</option></select></Field>
            <Field label="Implementation specialist"><select value={specialist} onChange={(e) => setSpecialist(e.target.value)} className={inputCls}>{SPECIALISTS.filter((s) => s !== "Unassigned").map((s) => <option key={s}>{s}</option>)}</select></Field>
          </div>
          {error && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
          <button type="button" onClick={provision} className={`${btnPrimary} mt-3`}>Provision tenant</button>
        </Panel>
        <Panel title="Onboarding stages" subtitle="Provisioning is controlled: each stage is set by the platform team.">
          <ol className="space-y-2">
            {TENANT_STAGES.map((st, i) => (
              <li key={st} className="flex items-center gap-3 rounded-[9px] border border-line bg-canvas px-3 py-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800">{i + 1}</span>
                <div><div className="text-[12.5px] font-bold text-ink-900">{st}</div><div className="text-[11px] text-muted">{st === "Provisioning" ? "Tenant created with a branch and an owner invitation." : st === "Configuration" ? "Implementation specialist sets up menu, staff and printing." : st === "Rehearsal" ? "A sample order is run end to end." : st === "Handover" ? "Training and sign-off are completed." : "The restaurant is ready for daily use."}</div></div>
              </li>
            ))}
          </ol>
          {lastProvisioned && <Callout tone="good" title="Next: send the invitation">Open the Invitation workflow to preview the invitation link for <strong>{lastProvisioned}</strong> and activate the owner.</Callout>}
        </Panel>
      </div>
      <Panel title={`Tenants (${state.tenants.length})`} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <thead><tr className="border-b border-line bg-canvas text-[10px] uppercase tracking-wide text-muted"><th className="px-4 py-2.5 font-semibold">Restaurant</th><th className="px-3 py-2.5 font-semibold">Owner</th><th className="px-3 py-2.5 font-semibold">Stage</th><th className="px-3 py-2.5 font-semibold">Specialist</th><th className="px-3 py-2.5 font-semibold">Setup</th><th className="px-4 py-2.5 font-semibold">Owner activated</th></tr></thead>
            <tbody className="divide-y divide-line">
              {state.tenants.map((t) => (
                <tr key={t.id} className={lastProvisioned === t.name ? "bg-brand-50/60" : ""}>
                  <td className="px-4 py-2.5"><div className="font-bold text-ink-900">{t.name} {lastProvisioned === t.name && <Badge tone="blue">New</Badge>}</div><div className="text-[10.5px] text-muted">{t.branch} · {t.plan}</div></td>
                  <td className="px-3 py-2.5"><div className="text-ink-800">{t.ownerName}</div><div className="text-[10.5px] text-muted">{t.ownerEmail}</div></td>
                  <td className="px-3 py-2.5"><Badge tone={t.stage === "Live" ? "green" : "amber"}>{t.stage}</Badge></td>
                  <td className="px-3 py-2.5 text-ink-700">{t.specialist}</td>
                  <td className="px-3 py-2.5 text-ink-600">{t.serviceModel} · {t.printerWidth}mm</td>
                  <td className="px-4 py-2.5">{t.activated ? <Badge tone="green">Yes</Badge> : <Badge tone="amber">Pending</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Invitation workflow
// ---------------------------------------------------------------------------

export function InvitationWorkflow({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state, dispatch } = useDemo();
  const pending = state.tenants.filter((t) => !t.activated);
  const [tenantId, setTenantId] = useState(pending[0]?.id ?? state.tenants[state.tenants.length - 1]?.id ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const tenant = state.tenants.find((t) => t.id === tenantId) ?? state.tenants[0];
  const code = tenant?.inviteCode ?? "KB-XXXX-XXXX";
  const link = `https://app.karobix.in/activate?code=${code}`;
  const activate = () => {
    if (!tenant || tenant.activated) return;
    dispatch({ type: "ACTIVATE_TENANT", tenantId: tenant.id });
    setMessage(`${tenant.ownerName} activated the owner account for ${tenant.name}. In the real flow they set their own password and accept the invitation; no password is ever emailed.`);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };
  const steps = [
    { key: "created", label: "Tenant created", done: !!tenant, text: "Platform Administrator provisions the restaurant and first branch." },
    { key: "invited", label: "Owner invited", done: !!tenant?.inviteCode, text: "A single-use invitation code is generated for the owner's email." },
    { key: "activated", label: "Owner activated", done: !!tenant?.activated, text: "Owner opens the link, sets a password and accepts." },
    { key: "configured", label: "Restaurant configured", done: !!tenant?.activated, text: "Implementation specialist sets up the workspace around the restaurant." },
  ];
  return (
    <div className="space-y-4">
      <Callout tone="warn" title="Preview only — no email is sent">Email delivery (SMTP) is not configured in this release. The invitation is shown here as a preview; an administrator would share the link through an approved channel. Never share or store real passwords in a demo.</Callout>
      {message && <Callout tone="good">{message}</Callout>}
      <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <Panel title="Invitation status" subtitle="Select a tenant to preview its invitation.">
          <div className="space-y-2" role="group" aria-label="Tenants">
            {state.tenants.map((t) => (
              <button key={t.id} type="button" aria-pressed={tenant?.id === t.id} onClick={() => { setTenantId(t.id); setMessage(null); }} className={`flex w-full items-center justify-between gap-3 rounded-[10px] border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${tenant?.id === t.id ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:bg-brand-50/40"}`}>
                  <span><span className="block text-[12.5px] font-bold text-ink-900">{t.name}</span><span className="block text-[11px] text-muted">{t.ownerName} · {t.ownerEmail}</span></span>
                  <Badge tone={t.activated ? "green" : "amber"}>{t.activated ? "Activated" : "Invite pending"}</Badge>
                </button>
              ))}
          </div>
          <ol className="mt-4 space-y-2.5">
            {steps.map((st, i) => (
              <li key={st.key} className="flex gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${st.done ? "bg-emerald-100 text-emerald-700" : "bg-canvas text-muted ring-1 ring-line"}`}>{st.done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}</span>
                <div><div className={`text-[12.5px] font-bold ${st.done ? "text-ink-900" : "text-ink-600"}`}>{st.label}</div><div className="text-[11px] leading-relaxed text-muted">{st.text}</div></div>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Invitation preview" subtitle="What the owner would receive." right={<SampleBadge>No real email sent</SampleBadge>}>
          {tenant ? (
            <>
              <div className="rounded-[12px] border border-line bg-canvas p-4">
                <div className="flex items-center gap-2 border-b border-line pb-3 text-[11px] font-semibold text-muted"><Mail className="h-4 w-4" aria-hidden="true" /> KAROBIX · Account invitation</div>
                <dl className="mt-3 space-y-2 text-[12.5px]">
                  <div className="grid grid-cols-[92px_1fr] gap-2"><dt className="text-muted">To</dt><dd className="font-semibold text-ink-900">{tenant.ownerName} &lt;{tenant.ownerEmail}&gt;</dd></div>
                  <div className="grid grid-cols-[92px_1fr] gap-2"><dt className="text-muted">Subject</dt><dd className="font-semibold text-ink-900">Set up your KAROBIX owner account for {tenant.name}</dd></div>
                  <div className="grid grid-cols-[92px_1fr] gap-2"><dt className="text-muted">Restaurant</dt><dd className="text-ink-800">{tenant.name} · {tenant.branch}</dd></div>
                  <div className="grid grid-cols-[92px_1fr] gap-2"><dt className="text-muted">Invitation code</dt><dd className="font-mono text-[12px] font-bold text-brand-800">{tenant.inviteCode ?? "Not generated yet"}</dd></div>
                </dl>
                <p className="mt-3 text-[12px] leading-relaxed text-ink-700">Hello {tenant.ownerName.split(" ")[0] || "there"}, your KAROBIX workspace for <strong>{tenant.name}</strong> is ready. Use the button below to create your password and sign in. This invitation is single-use and expires in 72 hours. KAROBIX staff will never ask for your password.</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[9px] border border-brand-200 bg-brand-50 p-2.5">
                  <code className="min-w-0 flex-1 break-all text-[11px] text-brand-900">{link}</code>
                  <button type="button" onClick={copy} className={btnSmall}><Copy className="h-3.5 w-3.5" aria-hidden="true" /> {copied ? "Copied" : "Copy link"}</button>
                </div>
                <button type="button" onClick={activate} disabled={tenant.activated} className={`${btnPrimary} mt-3`}>{tenant.activated ? "Owner account already activated" : "Simulate owner accepting invitation"}</button>
                {tenant.activated && <p className="mt-2 text-[11.5px] text-muted">Activated for this sample. In the live app the owner sets a password; no password is sent by email.</p>}
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted">Live proof of invitation email delivery and expiry is NOT VERIFIED because SMTP is not configured on the live deployment.</p>
            </>
          ) : <p className="text-xs text-muted">No tenant selected.</p>}
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tenant separation and platform personnel
// ---------------------------------------------------------------------------

export function TenantIsolationPanel() {
  const { state } = useDemo();
  return (
    <div className="space-y-4">
      <Callout tone="info" title="Each restaurant is a separate tenant">A tenant has its own menus, orders, bills, stock, staff and settings. Platform staff manage tenants; they do not use a restaurant's operational records.</Callout>
      <div className="grid gap-3 lg:grid-cols-3">
        {state.tenants.map((t) => (
          <article key={t.id} className="rounded-[13px] border border-line bg-white p-4">
            <div className="flex items-start justify-between gap-2"><div><h4 className="font-display text-[15px] font-semibold text-ink-900">{t.name}</h4><p className="text-[11.5px] text-muted">{t.branch} · {t.plan}</p></div><Badge tone={t.stage === "Live" ? "green" : "amber"}>{t.stage}</Badge></div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
              <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Owner</dt><dd className="mt-0.5 font-bold text-ink-900">{t.ownerName}</dd></div>
              <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Specialist</dt><dd className="mt-0.5 font-bold text-ink-900">{t.specialist}</dd></div>
              <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Service model</dt><dd className="mt-0.5 font-bold text-ink-900">{t.serviceModel}</dd></div>
              <div className="rounded-[8px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Printer</dt><dd className="mt-0.5 font-bold text-ink-900">{t.printerWidth}mm</dd></div>
            </dl>
            <div className="mt-3 space-y-1.5 text-[11.5px] text-ink-700">
              <div className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Own menu, tables, staff and bills</div>
              <div className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Own invitation and owner account</div>
              <div className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> No shared operational records</div>
            </div>
          </article>
        ))}
      </div>
      <Panel title="What is proven and what is not">
        <ul className="space-y-2 text-[12.5px] leading-relaxed text-ink-700">
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> Tenant-scoped data access is enforced by the live application's API and checked by its existing tests.</li>
          <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> This demo proves the model visually: each tenant's sample records stay separate in the browser.</li>
          <li className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" /> A full two-tenant live isolation test was <strong>not</strong> run because only one production tenant exists. Do not treat this screen as that test.</li>
        </ul>
      </Panel>
    </div>
  );
}

export function PlatformPeoplePanel({ actor }: { actor: string }) {
  const { state, dispatch } = useDemo();
  const [message, setMessage] = useState<string | null>(null);
  const platformRoles = Object.values(ROLE_BY_ID).filter((r) => r.id === "platform_admin" || r.id === "implementation_specialist");
  const assign = (tenantId: string, specialist: string) => {
    dispatch({ type: "ASSIGN_SPECIALIST", tenantId, specialist });
    const t = state.tenants.find((x) => x.id === tenantId);
    setMessage(`${t?.name ?? "Tenant"} assigned to ${specialist === "Unassigned" ? "no specialist" : specialist}.`);
  };
  return (
    <div className="space-y-4">
      {message && <Callout tone="good">{message}</Callout>}
      <div className="grid gap-3 md:grid-cols-2">
        {platformRoles.map((r) => (
          <article key={r.id} className="rounded-[13px] border border-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-2"><h4 className="font-display text-base font-semibold text-ink-900">{r.name}</h4><SampleBadge>No live account</SampleBadge></div>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-700">{r.who}</p>
            <ul className="mt-2.5 space-y-1.5 text-[12px] text-ink-700">{r.canDo.map((c) => <li key={c} className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> {c}</li>)}</ul>
            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">The live app does not issue this role to customers in this release. This demo shows the intended job, not live access.</p>
          </article>
        ))}
      </div>
      <Panel title="Assign an implementation specialist" subtitle="Every onboarded restaurant has one named specialist for configuration and handover." pad={false}>
        <ul className="divide-y divide-line">
          {state.tenants.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div><div className="text-[13px] font-bold text-ink-900">{t.name}</div><div className="text-[11px] text-muted">{t.branch} · {t.stage}</div></div>
              <label className="flex items-center gap-2 text-[11.5px] font-semibold text-ink-600">Specialist <select aria-label={`Specialist for ${t.name}`} value={t.specialist} onChange={(e) => assign(t.id, e.target.value)} className="h-10 rounded-[8px] border border-line-strong bg-white px-2 text-xs font-semibold">{SPECIALISTS.map((s) => <option key={s}>{s}</option>)}</select></label>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Platform diagnostics (sample status)">
        <ul className="divide-y divide-line text-[12.5px]">
          <li className="flex items-center justify-between gap-3 py-2.5"><span>Invitation email delivery</span><Badge tone="amber">NOT VERIFIED · SMTP not configured</Badge></li>
          <li className="flex items-center justify-between gap-3 py-2.5"><span>Live platform administrator account</span><Badge tone="amber">NOT VERIFIED · synthetic only</Badge></li>
          <li className="flex items-center justify-between gap-3 py-2.5"><span>Invitation code expiry and single-use</span><Badge tone="blue">Implemented in live code · local tests only</Badge></li>
          <li className="flex items-center justify-between gap-3 py-2.5"><span>Cross-tenant live isolation</span><Badge tone="amber">PARTIAL · one production tenant</Badge></li>
          <li className="flex items-center justify-between gap-3 py-2.5"><span>Demo platform actions</span><Badge tone="green">Synthetic local state</Badge></li>
        </ul>
      </Panel>
      <p className="text-[11px] text-muted">Signed-in demo identity: {actor}.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Implementation specialist screens
// ---------------------------------------------------------------------------

export function ImplementationDiscovery({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state } = useDemo();
  const tenant = state.tenants.find((t) => t.id === "tn-1") ?? state.tenants[0];
  return (
    <div className="space-y-4">
      <Callout tone="synthetic" title="Synthetic implementation workspace">This role has no live account in this release. The assigned customer, configuration and checklists below are sample records for the KAROBIX Kitchen tenant.</Callout>
      <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <Panel title="Assigned customer">
          {tenant && (
            <>
              <div className="font-display text-xl font-semibold text-ink-900">{tenant.name}</div>
              <p className="mt-1 text-[12px] text-muted">{tenant.branch} · {tenant.plan}</p>
              <dl className="mt-3 space-y-2 text-[12.5px]">
                <div className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-muted">Owner</dt><dd className="font-semibold text-ink-900">{tenant.ownerName}</dd></div>
                <div className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-muted">Owner activated</dt><dd><Badge tone={tenant.activated ? "green" : "amber"}>{tenant.activated ? "Yes" : "Pending"}</Badge></dd></div>
                <div className="flex justify-between gap-3 border-b border-line pb-2"><dt className="text-muted">Current stage</dt><dd className="font-semibold text-ink-900">{tenant.stage}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted">Specialist</dt><dd className="font-semibold text-ink-900">{tenant.specialist}</dd></div>
              </dl>
            </>
          )}
        </Panel>
        <Panel title="1 · Discovery: capture how this restaurant works" subtitle="Listen first. The restaurant's answers decide the setup.">
          <ServiceModelChooser actor={actor} actorRole={actorRole} />
          <Callout tone="info" title="Discovery questions">How do guests order — at the table, at the counter, or both? Does the kitchen need tickets? Which printer width does each counter use? Who bills, and who can approve a discount? What stock must be tracked?</Callout>
        </Panel>
      </div>
    </div>
  );
}

export function ImplementationKitchenPrint({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state, dispatch } = useDemo();
  const latestInvoice = state.invoices.find((i) => i.status === "PAID") ?? state.invoices[0];
  const openTicket = state.tickets.find((t) => t.status !== "SERVED") ?? state.tickets[0];
  const stationDishes = state.menu.reduce<Record<string, number>>((acc, m) => { acc[m.station] = (acc[m.station] ?? 0) + 1; return acc; }, {});
  return (
    <div className="space-y-4">
      <Panel title="2 · Configure kitchen and printing" subtitle="Set up the kitchen stations and the default paper width.">
        <div className="flex flex-wrap items-center gap-3">
          <Toggle label="Kitchen order ticket" description="Send a separate KOT to the kitchen when an order is sent." checked={state.settings.kitchenTicket} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { kitchenTicket: v }, actor, actorRole, note: `Kitchen ticket ${v ? "enabled" : "disabled"}` })} />
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(stationDishes).map(([station, count]) => (
            <div key={station} className="rounded-[10px] border border-line bg-canvas p-3"><div className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Station</div><div className="mt-0.5 text-[13px] font-bold text-ink-900">{station}</div><div className="text-[11.5px] text-muted">{count} dishes routed here</div></div>
          ))}
        </div>
        <p className="mt-3 text-[12px] leading-relaxed text-ink-700">Dishes are routed to a station by their menu setting. A KOT shows table, order type, quantities, modifiers, notes and time. It never shows prices, tax or payment. A customer receipt shows items, tax, total, payment and business details — and is the only one given to the guest.</p>
      </Panel>
      {latestInvoice && openTicket && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Customer receipt preview" subtitle="Items, GST, total and payment."><PrintPreviewPanel kind="receipt" invoiceId={latestInvoice.id} actor="Kiran Desai" actorRole="Implementation Specialist (synthetic)" defaultWidth={state.settings.printerWidth} compact /></Panel>
          <Panel title="Kitchen order ticket preview" subtitle="Only what the kitchen needs."><PrintPreviewPanel kind="kot" ticketId={openTicket.id} actor="Kiran Desai" actorRole="Implementation Specialist (synthetic)" defaultWidth={state.settings.printerWidth} compact /></Panel>
        </div>
      )}
    </div>
  );
}

export function ImplementationRehearsal({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state, dispatch } = useDemo();
  const order = state.orders.find((o) => o.source === "rehearsal");
  const ticket = order ? findTicketForOrder(state, order.id) : undefined;
  const invoice = order ? findInvoiceForOrder(state, order.id) : undefined;
  const [message, setMessage] = useState<string | null>(null);
  const paid = invoice ? invoice.payments.some((p) => p.kind === "PAYMENT") : false;
  const steps = [
    { label: "Send a sample order", done: !!order, text: "Butter Naan ×2, Butter Chicken ×1 and Mango Lassi ×1 as a takeaway rehearsal ticket." },
    { label: "Kitchen completes the ticket", done: !!ticket && ticket.status === "SERVED", text: "Accept → preparing → ready → served." },
    { label: "Prepare the rehearsal bill", done: !!invoice, text: "GST and total are calculated on the saved bill." },
    { label: "Record a sample payment", done: paid, text: "A payment record — not a real gateway charge." },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  const send = () => {
    dispatch({ type: "SEND_ORDER", tableId: null, tableNumber: null, orderType: "TAKEAWAY", channel: "COUNTER", waiterName: null, notes: "Implementation rehearsal — sample order", actor, actorRole, source: "rehearsal", cart: [{ productId: "butter-naan", qty: 2, modifiers: [], notes: "" }, { productId: "butter-chicken", qty: 1, modifiers: [], notes: "Less spicy" }, { productId: "mango-lassi", qty: 1, modifiers: [], notes: "" }] });
    setMessage("Rehearsal order sent to the kitchen. A KOT was created and stock was not deducted yet.");
  };
  const advance = () => {
    if (!ticket) return;
    dispatch({ type: "ADVANCE_TICKET", ticketId: ticket.id, actor, actorRole });
    setMessage(ticket.status === "NEW" ? "Ticket accepted by the kitchen." : ticket.status === "ACCEPTED" ? "Kitchen started preparing." : "Ticket marked ready. Advance once more to serve it." );
  };
  const bill = () => {
    if (!order) return;
    dispatch({ type: "GENERATE_BILL", orderId: order.id, discountPaise: 0, discountReason: "", actor, actorRole });
    setMessage("Rehearsal bill prepared. The saved bill is independent of printing.");
  };
  const pay = () => {
    if (!invoice) return;
    dispatch({ type: "RECORD_PAYMENT", invoiceId: invoice.id, method: "UPI" as PaymentMethod, reference: "REH-UPI-001", actor, actorRole });
    setMessage("Sample payment recorded. Recipe-linked stock was deducted once.");
  };

  return (
    <div className="space-y-4">
      <Panel title="3 · Pre-launch rehearsal" subtitle="Run one realistic sample order end to end before the restaurant goes live." right={<Badge tone={doneCount === 4 ? "green" : "amber"}>{doneCount} of 4 complete</Badge>}>
        <ol className="space-y-2.5">
          {steps.map((s, i) => (
            <li key={s.label} className="flex gap-3">
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${s.done ? "bg-emerald-100 text-emerald-700" : "bg-canvas text-muted ring-1 ring-line"}`}>{s.done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}</span>
              <div><div className={`text-[12.5px] font-bold ${s.done ? "text-ink-900" : "text-ink-600"}`}>{s.label}</div><div className="text-[11px] leading-relaxed text-muted">{s.text}</div></div>
            </li>
          ))}
        </ol>
        {message && <Callout tone="good">{message}</Callout>}
        <div className="mt-4 flex flex-wrap gap-2">
          {!order && <button type="button" onClick={send} className={btnPrimary}><PlayCircle className="h-4 w-4" aria-hidden="true" /> Send rehearsal order</button>}
          {order && ticket && ticket.status !== "SERVED" && <button type="button" onClick={advance} className={btnPrimary}><ArrowRight className="h-4 w-4" aria-hidden="true" /> Advance kitchen: {ticket.status === "NEW" ? "Accept ticket" : ticket.status === "ACCEPTED" ? "Start preparing" : ticket.status === "PREPARING" ? "Mark ready" : "Mark served"}</button>}
          {order && ticket?.status === "SERVED" && !invoice && <button type="button" onClick={bill} className={btnPrimary}>Prepare rehearsal bill</button>}
          {invoice && !paid && <button type="button" onClick={pay} className={btnPrimary}>Record sample payment (UPI)</button>}
        </div>
        {order && (
          <dl className="mt-4 grid gap-2 text-[12px] sm:grid-cols-4">
            <div className="rounded-[9px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Order</dt><dd className="mt-0.5 font-bold text-ink-900">{order.number}</dd></div>
            <div className="rounded-[9px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Kitchen ticket</dt><dd className="mt-0.5 font-bold text-ink-900">{ticket ? `KOT #${ticket.kotNo} · ${ticket.status}` : "—"}</dd></div>
            <div className="rounded-[9px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Bill</dt><dd className="mt-0.5 font-bold text-ink-900">{invoice ? invoice.number : "—"}</dd></div>
            <div className="rounded-[9px] border border-line bg-canvas p-2.5"><dt className="text-[10px] uppercase tracking-wide text-muted">Total / status</dt><dd className="mt-0.5 font-bold text-ink-900">{invoice ? `${inr(invoice.totalPaise)} · ${invoice.status}` : "—"}</dd></div>
          </dl>
        )}
      </Panel>
      {invoice && ticket && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Rehearsal receipt preview" subtitle="A customer receipt shows prices and payment."><PrintPreviewPanel kind="receipt" invoiceId={invoice.id} actor="Kiran Desai" actorRole="Implementation Specialist (synthetic)" defaultWidth={state.settings.printerWidth} compact /></Panel>
          <Panel title="Rehearsal KOT preview" subtitle="A kitchen ticket never shows prices."><PrintPreviewPanel kind="kot" ticketId={ticket.id} actor="Kiran Desai" actorRole="Implementation Specialist (synthetic)" defaultWidth={state.settings.printerWidth} compact /></Panel>
        </div>
      )}
    </div>
  );
}

export function ImplementationHandover() {
  const { state, dispatch } = useDemo();
  const [message, setMessage] = useState<string | null>(null);
  const doneTraining = state.trainingDone.length;
  const checklistDone = HANDOVER_ITEMS.filter((i) => state.checklist[i.key]).length;
  const ready = doneTraining >= TRAINING_ITEMS.length && checklistDone === HANDOVER_ITEMS.length && state.checklist.rehearsal;
  const tenant = state.tenants.find((t) => t.id === "tn-1") ?? state.tenants[0];
  const complete = () => {
    if (!ready || !tenant) return;
    dispatch({ type: "SET_TENANT_STAGE", tenantId: tenant.id, stage: "Live" });
    setMessage(`${tenant.name} is now marked Live in the demo. Handover is complete.`);
  };
  return (
    <div className="space-y-4">
      {message && <Callout tone="good">{message}</Callout>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="4 · Role-based training" subtitle={`Record each training session. ${doneTraining} of ${TRAINING_ITEMS.length} recorded.`}>
          <ul className="space-y-2">
            {TRAINING_ITEMS.map((item) => {
              const done = state.trainingDone.includes(item);
              return (
                <li key={item} className="flex items-center justify-between gap-3 rounded-[9px] border border-line bg-white px-3 py-2">
                  <span className="flex min-w-0 items-start gap-2 text-[12.5px] font-medium text-ink-800"><CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${done ? "text-emerald-600" : "text-line-strong"}`} aria-hidden="true" /> {item}</span>
                  <button type="button" onClick={() => { if (!done) dispatch({ type: "ADD_TRAINING", item }); }} disabled={done} className={btnSmall}>{done ? "Recorded" : "Mark done"}</button>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => { TRAINING_ITEMS.forEach((item) => { if (!state.trainingDone.includes(item)) dispatch({ type: "ADD_TRAINING", item }); }); }} disabled={doneTraining >= TRAINING_ITEMS.length} className={`${btnGhost} mt-2`}>Mark all training sessions done</button>
        </Panel>
        <Panel title="5 · Handover checklist" subtitle={`${checklistDone} of ${HANDOVER_ITEMS.length} items confirmed.`}>
          <ul className="space-y-2">
            {HANDOVER_ITEMS.map((item) => (
              <li key={item.key} className="rounded-[9px] border border-line bg-white px-3 py-2.5">
                <Toggle label={item.label} description={item.text} checked={state.checklist[item.key]} onChange={() => dispatch({ type: "TOGGLE_CHECKLIST", key: item.key })} />
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-[10px] border border-line bg-canvas p-3 text-[12px] leading-relaxed text-ink-700">
            <strong>Go-live readiness:</strong> {ready ? "All items are confirmed. The restaurant can move to Live." : !state.checklist.rehearsal ? "Complete the rehearsal order in step 3 first (tick “Rehearsal order completed” after running it)." : doneTraining < TRAINING_ITEMS.length ? "Record all training sessions." : "Confirm every handover item above."}
          </div>
          {tenant && tenant.stage === "Live" ? (
            <Callout tone="good" title="Handover complete">{tenant.name} is marked Live in this synthetic workspace.</Callout>
          ) : (
            <button type="button" onClick={complete} disabled={!ready} className={`${btnPrimary} mt-3 w-full`}>Complete handover and mark {tenant?.name ?? "restaurant"} Live</button>
          )}
        </Panel>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Rehearsal order" value={state.checklist.rehearsal ? "Complete" : "Pending"} hint="Run it in step 3, then tick the checklist item." tone={state.checklist.rehearsal ? "green" : "amber"} />
        <StatCard label="Training recorded" value={`${doneTraining} / ${TRAINING_ITEMS.length}`} hint="Role-based sessions" tone={doneTraining >= TRAINING_ITEMS.length ? "green" : "amber"} />
        <StatCard label="Handover items" value={`${checklistDone} / ${HANDOVER_ITEMS.length}`} hint={`Tenant stage: ${tenant?.stage ?? "—"}`} tone={ready ? "green" : "amber"} />
      </div>
      <p className="text-[11px] leading-relaxed text-muted">Printed training sign-off sheets, customer acceptance and live go-live are operational steps. This demo records only synthetic completion; it does not certify a real handover.</p>
    </div>
  );
}

