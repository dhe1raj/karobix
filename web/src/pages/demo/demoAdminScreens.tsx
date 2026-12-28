import { useMemo, useState } from "react";
import { Check, CheckCircle2, Minus, Package, Plus, Truck } from "lucide-react";
import {
  KITCHEN_STATIONS,
  ROLES,
  ROLE_BY_ID,
  RECIPES,
  fmtDateTime,
  inr,
  lineTotal,
  type PaymentMethod,
  type RoleId,
} from "./demoData";
import { lowStockItems, outstandingTotal, paidSales, stockValue, useDemo } from "./demoStore";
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
  labelCls,
  Panel,
  PrintPreviewPanel,
  SampleBadge,
  StatCard,
  Toggle,
  WidthSwitch,
} from "./demoWidgets";

const TENANT_ROLE_IDS: RoleId[] = ["owner", "admin", "accountant", "auditor", "branch_manager", "cashier", "waiter", "kitchen", "inventory_manager"];

// ---------------------------------------------------------------------------
// Menu manager
// ---------------------------------------------------------------------------

export function MenuManager({ actor, actorRole, allowAdd = true }: { actor: string; actorRole: string; allowAdd?: boolean }) {
  const { state, dispatch } = useDemo();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [editId, setEditId] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState(state.categories[0] ?? "Starters");
  const [newPrice, setNewPrice] = useState("");
  const [newVeg, setNewVeg] = useState(true);
  const [newStation, setNewStation] = useState(KITCHEN_STATIONS[0]);
  const [newDesc, setNewDesc] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items = state.menu.filter((m) => {
    const q = query.trim().toLowerCase();
    return (category === "All" || m.category === category) && (!q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q));
  });

  const startEdit = (id: string, current: number) => { setEditId(id); setPrice((current / 100).toFixed(2)); setError(null); setMessage(null); };
  const savePrice = (id: string, name: string) => {
    setError(null);
    const rupees = Number(price);
    if (!Number.isFinite(rupees) || rupees <= 0) { setError("Enter a price greater than zero."); return; }
    dispatch({ type: "UPDATE_PRICE", productId: id, pricePaise: Math.round(rupees * 100), actor, actorRole });
    setMessage(`${name} price updated to ${inr(Math.round(rupees * 100))}. New orders use the new price.`);
    setEditId(null);
  };

  const addItem = () => {
    setError(null); setMessage(null);
    if (!newName.trim()) { setError("Enter a dish name."); return; }
    const rupees = Number(newPrice);
    if (!Number.isFinite(rupees) || rupees <= 0) { setError("Enter a price greater than zero."); return; }
    dispatch({ type: "ADD_MENU_ITEM", item: { name: newName.trim(), category: newCategory, pricePaise: Math.round(rupees * 100), veg: newVeg, station: newStation, description: newDesc.trim() || "New dish" }, actor, actorRole });
    setMessage(`${newName.trim()} added to ${newCategory} at ${inr(Math.round(rupees * 100))}.`);
    setNewName(""); setNewPrice(""); setNewDesc("");
  };

  const addCategory = () => {
    setError(null); setMessage(null);
    const name = newCatName.trim();
    if (!name) { setError("Enter a category name."); return; }
    if (state.categories.includes(name)) { setError("That category already exists."); return; }
    dispatch({ type: "ADD_CATEGORY", name, actor, actorRole });
    setNewCategory(name); setNewCatName("");
    setMessage(`Category "${name}" added.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter menu category" className={`${inputCls} sm:w-48`}>
          <option value="All">All categories</option>
          {state.categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search dishes" aria-label="Search menu" className={`${inputCls} sm:max-w-xs`} />
        <span className="ml-auto text-[11.5px] text-muted">{items.length} of {state.menu.length} dishes · {state.categories.length} categories</span>
      </div>
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <Callout tone="good">{message}</Callout>}
      <div className="grid gap-2.5 lg:grid-cols-2">
        {items.map((m) => (
          <div key={m.id} className={`rounded-[12px] border border-line bg-white p-3.5 ${m.available ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13.5px] font-bold text-ink-900">{m.name}</div>
                <div className="mt-0.5 text-[11.5px] text-muted">{m.category} · {m.station} · {m.veg ? "Veg" : "Non-veg"}</div>
                <div className="mt-0.5 text-[11px] text-muted">{m.description}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[14px] font-extrabold text-ink-900">{inr(m.pricePaise)}</div>
                <Badge tone={m.available ? "green" : "neutral"}>{m.available ? "Available" : "Unavailable"}</Badge>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {editId === m.id ? (
                <>
                  <label className="flex items-center gap-2 text-xs font-semibold text-ink-700">₹ <input type="number" min="0.01" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`New price for ${m.name}`} className="h-10 w-24 rounded-[8px] border border-line-strong px-2 text-sm" /></label>
                  <button type="button" onClick={() => savePrice(m.id, m.name)} className={btnSmall}><Check className="h-3.5 w-3.5" aria-hidden="true" /> Save price</button>
                  <button type="button" onClick={() => setEditId(null)} className={btnGhost}>Cancel</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => startEdit(m.id, m.pricePaise)} className={btnSmall}>Edit price</button>
                  <button type="button" onClick={() => dispatch({ type: "TOGGLE_AVAILABILITY", productId: m.id, actor, actorRole })} className={btnSmall}>{m.available ? "Mark unavailable" : "Make available"}</button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {allowAdd && (
        <div className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
          <Panel title="Add a dish" subtitle="New dishes appear in the menu and can be ordered immediately.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Dish name"><input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Mirchi Ka Salan" className={inputCls} /></Field>
              <Field label="Price (₹)"><input type="number" min="0.01" step="0.01" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="e.g. 240" className={inputCls} /></Field>
              <Field label="Category"><select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} className={inputCls}>{state.categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Kitchen station"><select value={newStation} onChange={(e) => setNewStation(e.target.value)} className={inputCls}>{KITCHEN_STATIONS.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Short description"><input value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="What is in the dish?" className={inputCls} /></Field>
              <div className="flex items-end">
                <label className="flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-canvas px-3 text-xs font-semibold text-ink-700"><input type="checkbox" checked={newVeg} onChange={(e) => setNewVeg(e.target.checked)} /> Vegetarian</label>
              </div>
            </div>
            <button type="button" onClick={addItem} data-tour="menu-add" className={`${btnPrimary} mt-3`}><Plus className="h-4 w-4" aria-hidden="true" /> Add dish</button>
          </Panel>
          <Panel title="Add a category">
            <Field label="Category name"><input value={newCatName} onChange={(e) => setNewCatName(e.target.value)} placeholder="e.g. Soups" className={inputCls} /></Field>
            <button type="button" onClick={addCategory} className={`${btnSecondary} mt-3`}><Plus className="h-4 w-4" aria-hidden="true" /> Add category</button>
            <div className="mt-4 border-t border-line pt-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Categories now</div>
              <div className="mt-2 flex flex-wrap gap-1.5">{state.categories.map((c) => <span key={c} className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-semibold text-ink-700">{c}</span>)}</div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Team and permissions
// ---------------------------------------------------------------------------

export function TeamPanel({ actor, actorRole, allowAdd = true, showPermissions = true }: { actor: string; actorRole: string; allowAdd?: boolean; showPermissions?: boolean }) {
  const { state, dispatch } = useDemo();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState<RoleId>("waiter");
  const [branch, setBranch] = useState(state.settings.branchName);
  const [selectedRole, setSelectedRole] = useState<RoleId>("cashier");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tenantStaff = state.staff.filter((s) => !s.roleId.startsWith("platform") && s.roleId !== "implementation_specialist");
  const selected = ROLE_BY_ID[selectedRole];

  const add = () => {
    setError(null); setMessage(null);
    if (!name.trim()) { setError("Enter the staff member's name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError("Enter a valid work email for the staff member."); return; }
    const role = ROLE_BY_ID[roleId];
    dispatch({ type: "ADD_STAFF", name, email, roleId, roleLabel: role.name, branch: role.scope === "All branches" ? "All branches" : branch, actor, actorRole });
    setMessage(`${name.trim()} added as ${role.name}. In the live app, the staff member sets their own password through an invitation link.`);
    setName(""); setEmail("");
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <Callout tone="good">{message}</Callout>}
      <Panel title={`Staff (${tenantStaff.length})`} subtitle="Roles decide what each person can see and do." pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[12.5px]">
            <thead><tr className="border-b border-line bg-canvas text-[10px] uppercase tracking-wide text-muted"><th className="px-4 py-2.5 font-semibold sm:px-5">Name</th><th className="px-3 py-2.5 font-semibold">Role</th><th className="px-3 py-2.5 font-semibold">Branch</th><th className="px-3 py-2.5 font-semibold">Attendance</th><th className="px-4 py-2.5 text-right font-semibold sm:px-5">Action</th></tr></thead>
            <tbody className="divide-y divide-line">
              {tenantStaff.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 sm:px-5"><div className="font-bold text-ink-900">{s.name}</div><div className="text-[11px] text-muted">{s.email}</div></td>
                  <td className="px-3 py-2.5">
                    <select
                      aria-label={`Role for ${s.name}`}
                      value={s.roleId}
                      onChange={(e) => {
                        const rid = e.target.value as RoleId;
                        if (rid.startsWith("platform")) return;
                        dispatch({ type: "UPDATE_STAFF_ROLE", staffId: s.id, roleId: rid, roleLabel: ROLE_BY_ID[rid].name, actor, actorRole });
                      }}
                      className="h-10 min-w-[150px] rounded-[8px] border border-line-strong bg-white px-2 text-xs font-semibold text-ink-800"
                    >
                      {TENANT_ROLE_IDS.map((r) => <option key={r} value={r}>{ROLE_BY_ID[r].name}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-ink-600">{s.branch}</td>
                  <td className="px-3 py-2.5"><Badge tone={s.status === "Present" ? "green" : s.status === "Away" ? "amber" : "neutral"}>{s.status}</Badge></td>
                  <td className="px-4 py-2.5 text-right sm:px-5">
                    {s.branch !== "All branches" && (
                      <button type="button" onClick={() => dispatch({ type: "TOGGLE_ATTENDANCE", staffId: s.id, actor, actorRole })} className={btnSmall}>{s.status === "Present" ? "Mark away" : "Mark present"}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {allowAdd && (
        <Panel title="Add a staff member" subtitle="Cashier is optional. An owner or manager can bill without a separate cashier.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Full name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Divya Rao" className={inputCls} /></Field>
            <Field label="Work email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@restaurant.in" className={inputCls} /></Field>
            <Field label="Role"><select value={roleId} onChange={(e) => setRoleId(e.target.value as RoleId)} className={inputCls}>{TENANT_ROLE_IDS.map((r) => <option key={r} value={r}>{ROLE_BY_ID[r].name}</option>)}</select></Field>
            <Field label="Branch"><select value={branch} onChange={(e) => setBranch(e.target.value)} disabled={ROLE_BY_ID[roleId].scope === "All branches"} className={inputCls}>{state.branches.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}</select></Field>
          </div>
          <button type="button" onClick={add} data-tour="team-add" className={`${btnPrimary} mt-3`}><Plus className="h-4 w-4" aria-hidden="true" /> Add staff member</button>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">No invitation email is sent from this demo. In the live app, email delivery requires SMTP settings; otherwise an owner shares the invitation link manually.</p>
        </Panel>
      )}

      {showPermissions && (
        <Panel title="Permission catalogue" subtitle="Pick a role to see what the live permission file allows.">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose a role">
            {ROLES.filter((r) => TENANT_ROLE_IDS.includes(r.id)).map((r) => (
              <button key={r.id} type="button" aria-pressed={selectedRole === r.id} onClick={() => setSelectedRole(r.id)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${selectedRole === r.id ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{r.name}</button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-[10px] border border-line bg-canvas p-3.5">
              <div className="flex items-center gap-2"><Badge tone={selected.scope === "One branch" ? "amber" : "blue"}>{selected.scope}</Badge><span className="text-[13px] font-bold text-ink-900">{selected.name}</span></div>
              <p className="mt-2 text-[12px] leading-relaxed text-ink-700">{selected.who} {selected.responsible}</p>
              <p className="mt-2 text-[11px] text-muted">Default landing in the live app: <code>{selected.landing}</code></p>
            </div>
            <div className="rounded-[10px] border border-line p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Can do in this role</div>
              <ul className="mt-2 space-y-1.5 text-[12px] text-ink-700">{selected.canDo.map((c) => <li key={c} className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" /> {c}</li>)}</ul>
            </div>
          </div>
          <Callout tone="info" title="Cashier is optional">In the live app, the owner can bill at the counter without creating a cashier role. Add a dedicated cashier only if the restaurant wants one person to settle bills all day.</Callout>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Service model and preferences
// ---------------------------------------------------------------------------

export function ServiceModelChooser({ actor, actorRole, allowEdit = true }: { actor: string; actorRole: string; allowEdit?: boolean }) {
  const { state, dispatch } = useDemo();
  const models: Array<{ id: "COUNTER" | "WAITER" | "MIXED"; title: string; text: string }> = [
    { id: "COUNTER", title: "Counter ordering", text: "Guests order and pay at the counter. Staff use the POS take-order screen. Good for quick service and takeaway." },
    { id: "WAITER", title: "Waiter ordering", text: "Waiters take orders at tables using KAROBIX Go. The owner or manager usually prepares the bill." },
    { id: "MIXED", title: "Mixed: waiter + counter", text: "Waiters serve tables while the counter also takes walk-up and takeaway orders. Both channels share one kitchen queue." },
  ];
  return (
    <div>
      <div className="grid gap-2.5 md:grid-cols-3" role="group" aria-label="Service model">
        {models.map((m) => {
          const active = state.settings.serviceModel === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              disabled={!allowEdit}
              onClick={() => dispatch({ type: "UPDATE_SETTINGS", patch: { serviceModel: m.id }, actor, actorRole, note: `Service model set to ${m.title}` })}
              className={`rounded-[11px] border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-default ${active ? "border-brand-500 bg-brand-50" : "border-line bg-white hover:bg-brand-50/50"}`}
            >
              <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-bold text-ink-900">{m.title}</span>{active && <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />}</div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">{m.text}</p>
            </button>
          );
        })}
      </div>
      <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">The restaurant's preferred operating model decides the setup. KAROBIX does not impose one universal model. Guest QR self-ordering is <strong>not offered</strong>.</p>
    </div>
  );
}

export function PreferencesPanel({ actor, actorRole, allowEdit = true, showBusiness = true }: { actor: string; actorRole: string; allowEdit?: boolean; showBusiness?: boolean }) {
  const { state, dispatch } = useDemo();
  const s = state.settings;
  const [draft, setDraft] = useState({
    restaurantName: s.restaurantName, legalName: s.legalName, address: s.address, city: s.city, state: s.state, pincode: s.pincode,
    phone: s.phone, gstin: s.gstin, invoicePrefix: s.invoicePrefix, gstRateBps: String(s.gstRateBps), discountApprovalAt: String(s.discountApprovalAt),
  });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const saveBusiness = () => {
    setError(null); setMessage(null);
    if (!draft.restaurantName.trim()) { setError("Restaurant name is required."); return; }
    const rate = Number(draft.gstRateBps);
    if (!Number.isFinite(rate) || rate < 0 || rate > 28) { setError("GST rate must be between 0 and 28 percent (sample)."); return; }
    const prefix = draft.invoicePrefix.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,10}$/.test(prefix)) { setError("Invoice prefix must be 2–10 letters, numbers or hyphens."); return; }
    const disc = Number(draft.discountApprovalAt);
    if (!Number.isFinite(disc) || disc < 0 || disc > 100) { setError("Discount approval limit must be 0–100%."); return; }
    dispatch({
      type: "UPDATE_SETTINGS",
      patch: {
        restaurantName: draft.restaurantName.trim(), legalName: draft.legalName.trim(), address: draft.address.trim(), city: draft.city.trim(), state: draft.state.trim(), pincode: draft.pincode.trim(),
        phone: draft.phone.trim(), gstin: draft.gstin.trim().toUpperCase(), invoicePrefix: prefix, gstRateBps: Math.round(rate * 100), discountApprovalAt: Math.round(disc),
      },
      actor, actorRole, note: `Business details, GST ${rate}% and invoice prefix ${prefix} updated`,
    });
    setMessage("Business settings saved. New bills use the updated GST rate, invoice prefix and business details.");
  };

  return (
    <div className="space-y-4">
      {message && <Callout tone="good">{message}</Callout>}
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      <Panel title="Service model" subtitle="Choose how guests order. This sets which staff screens are needed.">
        <ServiceModelChooser actor={actor} actorRole={actorRole} allowEdit={allowEdit} />
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Fulfilment types" subtitle="Order channel (waiter/counter), fulfilment (dine-in/takeaway/delivery) and order lifecycle are separate concepts.">
          <div className="space-y-2.5">
            <Toggle label="Dine-in" description="Guests eat at a table. Waiter floor and table map are used." checked={s.fulfilment.dineIn} disabled={!allowEdit} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { fulfilment: { ...s.fulfilment, dineIn: v } }, actor, actorRole, note: `Dine-in fulfilment ${v ? "enabled" : "disabled"}` })} />
            <Toggle label="Takeaway / parcel" description="Counter orders packed to go. No table is needed." checked={s.fulfilment.takeaway} disabled={!allowEdit} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { fulfilment: { ...s.fulfilment, takeaway: v } }, actor, actorRole, note: `Takeaway fulfilment ${v ? "enabled" : "disabled"}` })} />
            <Toggle label="Delivery" description="Delivery is a supported fulfilment type in preferences. Customer details are recorded manually; no delivery-partner integration is verified." checked={s.fulfilment.delivery} disabled={!allowEdit} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { fulfilment: { ...s.fulfilment, delivery: v } }, actor, actorRole, note: `Delivery fulfilment ${v ? "enabled" : "disabled"}` })} />
          </div>
        </Panel>
        <Panel title="Counter, cashier and billing rules">
          <div className="space-y-2.5">
            <Toggle label="Dedicated cashier role" description="Optional. Turn off when the owner or manager prepares bills without a separate cashier." checked={s.dedicatedCashier} disabled={!allowEdit} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { dedicatedCashier: v }, actor, actorRole, note: `Dedicated cashier ${v ? "enabled" : "disabled"}` })} />
            <Toggle label="Kitchen order ticket (KOT)" description="Send a separate ticket to the kitchen. A KOT never shows prices, tax or payment details." checked={s.kitchenTicket} disabled={!allowEdit} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { kitchenTicket: v }, actor, actorRole, note: `Kitchen ticket ${v ? "enabled" : "disabled"}` })} />
            <Toggle label="Recipe stock deduction on paid bill" description="When a dish has a recipe, paying its bill deducts the linked ingredients once. Mirrors the live app." checked={s.inventoryRecipeDeduction} disabled={!allowEdit} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { inventoryRecipeDeduction: v }, actor, actorRole, note: `Recipe stock deduction ${v ? "enabled" : "disabled"}` })} />
          </div>
        </Panel>
      </div>
      <Panel title="Receipt and KOT paper width" subtitle="58mm and 80mm layouts are different, not a squeezed A4 page.">
        <div className="flex flex-wrap items-center gap-3">
          <WidthSwitch width={s.printerWidth} onChange={(w) => { if (allowEdit) dispatch({ type: "UPDATE_SETTINGS", patch: { printerWidth: w }, actor, actorRole, note: `Default print width set to ${w}mm` }); }} />
          <span className="text-[12.5px] text-ink-700">Default paper: <strong>{s.printerWidth}mm</strong> · {s.printerWidth === 58 ? "about 48mm printable width, 32 characters per line" : "about 72mm printable width, 42 characters per line"}</span>
        </div>
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">Browser print is the verified path. Direct ESC/POS over USB, Bluetooth or LAN needs a local print bridge and is not included. Physical printer output is NOT VERIFIED in this release.</p>
      </Panel>
      {showBusiness && (
        <Panel title="Business details, tax and invoice settings" subtitle="Used on customer bills. These are sample values; no legal or GST compliance claim is made.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Restaurant name"><input value={draft.restaurantName} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, restaurantName: e.target.value })} className={inputCls} /></Field>
            <Field label="Legal name"><input value={draft.legalName} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, legalName: e.target.value })} className={inputCls} /></Field>
            <Field label="Phone"><input value={draft.phone} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className={inputCls} /></Field>
            <Field label="Address"><input value={draft.address} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, address: e.target.value })} className={inputCls} /></Field>
            <Field label="City"><input value={draft.city} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, city: e.target.value })} className={inputCls} /></Field>
            <Field label="State"><input value={draft.state} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, state: e.target.value })} className={inputCls} /></Field>
            <Field label="PIN code"><input value={draft.pincode} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, pincode: e.target.value })} className={inputCls} /></Field>
            <Field label="GSTIN (sample)"><input value={draft.gstin} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, gstin: e.target.value })} className={inputCls} /></Field>
            <Field label="Invoice prefix"><input value={draft.invoicePrefix} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, invoicePrefix: e.target.value })} className={inputCls} /></Field>
            <Field label="GST rate (sample)"><select value={draft.gstRateBps} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, gstRateBps: e.target.value })} className={inputCls}>{[["0", "0%"], ["500", "5% (2.5% CGST + 2.5% SGST)"], ["1200", "12%"], ["1800", "18%"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Discount approval limit (%)" hint="Cashier can give up to this percent without owner/manager approval."><input type="number" min={0} max={100} value={draft.discountApprovalAt} disabled={!allowEdit} onChange={(e) => setDraft({ ...draft, discountApprovalAt: e.target.value })} className={inputCls} /></Field>
            <div className="flex items-end"><button type="button" onClick={saveBusiness} disabled={!allowEdit} className={`${btnPrimary} w-full`}>Save business settings</button></div>
          </div>
          <Callout tone="warn" title="Tax note">GST rates and invoice fields are configurable. This demo does not give tax or legal advice; confirm your GST treatment with your accountant.</Callout>
        </Panel>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Branches
// ---------------------------------------------------------------------------

export function BranchesPanel({ actor, actorRole, allowAdd = true }: { actor: string; actorRole: string; allowAdd?: boolean }) {
  const { state, dispatch } = useDemo();
  const [name, setName] = useState("");
  const [city, setCity] = useState("Hyderabad");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    setError(null); setMessage(null);
    if (!name.trim()) { setError("Enter a branch name."); return; }
    if (state.branches.some((b) => b.name.toLowerCase() === name.trim().toLowerCase())) { setError("A branch with that name already exists."); return; }
    dispatch({ type: "ADD_BRANCH", name, city, actor, actorRole });
    setMessage(`${name.trim()} added in setup stage. Add tables, staff and stock before going live.`);
    setName("");
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {state.branches.map((b) => (
          <div key={b.id} className="rounded-[12px] border border-line bg-white p-4">
            <div className="flex items-start justify-between gap-2"><div><div className="text-[14px] font-bold text-ink-900">{b.name}</div><div className="mt-0.5 text-[11.5px] text-muted">{b.city}</div></div><Badge tone={b.status === "Live" ? "green" : "amber"}>{b.status}</Badge></div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
              <div className="rounded-[8px] border border-line bg-canvas p-2"><dt className="text-[10.5px] uppercase tracking-wide text-muted">Tables</dt><dd className="font-bold text-ink-900">{b.tables}</dd></div>
              <div className="rounded-[8px] border border-line bg-canvas p-2"><dt className="text-[10.5px] uppercase tracking-wide text-muted">Scope</dt><dd className="font-bold text-ink-900">{b.name === state.settings.branchName ? "Current sample branch" : "Setup"}</dd></div>
            </dl>
          </div>
        ))}
      </div>
      {allowAdd && (
        <Panel title="Add a branch" subtitle="Company owners and administrators can add branches. Branch managers stay inside their assigned branch.">
          <div className="grid gap-3 sm:grid-cols-[1.3fr_0.7fr_auto] sm:items-end">
            <Field label="Branch name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Banjara Hills" className={inputCls} /></Field>
            <Field label="City"><input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} /></Field>
            <button type="button" onClick={add} className={btnPrimary}>Add branch</button>
          </div>
        </Panel>
      )}
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <Callout tone="good">{message}</Callout>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export function ReportsScreen({ readOnly = false, roleLabel = "Reports" }: { readOnly?: boolean; roleLabel?: string }) {
  const { state } = useDemo();
  const sales = paidSales(state);
  const due = outstandingTotal(state);
  const expenses = state.expenses.reduce((s, e) => s + e.amountPaise, 0);
  const billed = state.invoices.filter((i) => i.status !== "CANCELLED").reduce((s, i) => s + i.totalPaise, 0);
  const discounts = state.invoices.reduce((s, i) => s + i.discountPaise, 0);
  const refunds = state.invoices.reduce((s, i) => s + i.refundedPaise, 0);
  const payMix: Record<PaymentMethod, number> = { CASH: 0, UPI: 0, CARD: 0 };
  for (const i of state.invoices) for (const p of i.payments) if (p.kind === "PAYMENT") payMix[p.method] += p.amountPaise;
  const mixTotal = Math.max(1, payMix.CASH + payMix.UPI + payMix.CARD);
  const dishQty = new Map<string, { qty: number; amount: number }>();
  const typeMix: Record<string, number> = { DINE_IN: 0, TAKEAWAY: 0, DELIVERY: 0 };
  for (const inv of state.invoices.filter((i) => i.status !== "CANCELLED")) {
    typeMix[inv.orderType] += inv.totalPaise;
    for (const l of inv.lines) {
      const cur = dishQty.get(l.name) ?? { qty: 0, amount: 0 };
      dishQty.set(l.name, { qty: cur.qty + l.qty, amount: cur.amount + lineTotal(l) });
    }
  }
  const topDishes = Array.from(dishQty.entries()).sort((a, b) => b[1].amount - a[1].amount).slice(0, 5);
  const paidCount = state.invoices.filter((i) => i.status === "PAID").length;
  const low = lowStockItems(state.stock);

  return (
    <div className="space-y-4">
      {readOnly && <Callout tone="readonly"><strong>Read-only report view.</strong> You can inspect and understand these numbers but cannot change records.</Callout>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><Eyebrow>Reports · {roleLabel}</Eyebrow><h3 className="mt-0.5 font-display text-xl font-semibold text-ink-900">Sample service summary</h3></div>
        <SampleBadge>Computed from this demo's synthetic state</SampleBadge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Collected (net)" value={inr(sales)} hint={`${paidCount} paid bill${paidCount === 1 ? "" : "s"} · ${inr(refunds)} refunds recorded`} tone="green" />
        <StatCard label="Total billed" value={inr(billed)} hint={`Includes ${inr(due)} still outstanding`} tone="brand" />
        <StatCard label="Expenses recorded" value={inr(expenses)} hint={`${state.expenses.length} entries · sample`} />
        <StatCard label="Discounts given" value={inr(discounts)} hint="Every discount needs a reason and is audited" tone={discounts ? "amber" : "neutral"} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Payment mix" subtitle="Recorded manual payments by method.">
          <div className="space-y-3">
            {(["CASH", "UPI", "CARD"] as PaymentMethod[]).map((m) => (
              <div key={m} className="grid grid-cols-[62px_1fr_92px] items-center gap-3">
                <span className="text-xs font-semibold text-ink-700">{m === "CASH" ? "Cash" : m === "UPI" ? "UPI" : "Card"}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-canvas ring-1 ring-line"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.round((payMix[m] / mixTotal) * 100)}%` }} /></span>
                <span className="text-right text-xs font-bold text-ink-900">{inr(payMix[m])}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
            {(["DINE_IN", "TAKEAWAY", "DELIVERY"] as const).map((t) => (
              <div key={t} className="rounded-[8px] border border-line bg-canvas p-2.5"><div className="text-[10px] font-bold uppercase tracking-wide text-muted">{t === "DINE_IN" ? "Dine-in" : t === "TAKEAWAY" ? "Takeaway" : "Delivery"}</div><div className="mt-0.5 text-[13px] font-extrabold text-ink-900">{inr(typeMix[t])}</div></div>
            ))}
          </div>
        </Panel>
        <Panel title="Top dishes" subtitle="By billed value across sample invoices.">
          <ul className="divide-y divide-line">
            {topDishes.map(([name, v], i) => (
              <li key={name} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 items-center gap-2.5 text-[12.5px] font-semibold text-ink-800"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800">{i + 1}</span><span className="min-w-0">{name}</span></span>
                <span className="shrink-0 text-[12px] font-bold text-ink-900">{inr(v.amount)} <span className="font-normal text-muted">· {v.qty} sold</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Recent sales" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-[12px]">
              <thead><tr className="border-b border-line bg-canvas text-[10px] uppercase tracking-wide text-muted"><th className="px-4 py-2.5 font-semibold">Bill</th><th className="px-3 py-2.5 font-semibold">Type</th><th className="px-3 py-2.5 font-semibold">Status</th><th className="px-4 py-2.5 text-right font-semibold">Total</th></tr></thead>
              <tbody className="divide-y divide-line">
                {state.invoices.slice(0, 5).map((i) => (
                  <tr key={i.id}><td className="px-4 py-2.5 font-bold text-ink-900">{i.number}<div className="text-[10.5px] font-normal text-muted">{i.orderNumber}</div></td><td className="px-3 py-2.5 text-ink-600">{i.orderType === "DINE_IN" ? "Dine-in" : i.orderType === "TAKEAWAY" ? "Takeaway" : "Delivery"}</td><td className="px-3 py-2.5"><Badge tone={i.status === "PAID" ? "green" : i.status === "PARTIAL" ? "amber" : "blue"}>{i.status === "PAID" ? "Paid" : i.status === "PARTIAL" ? "Partial" : "Unpaid"}</Badge></td><td className="px-4 py-2.5 text-right font-bold text-ink-900">{inr(i.totalPaise)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="Stock watch">
          <div className="grid grid-cols-2 gap-2.5 text-[12px]">
            <div className="rounded-[9px] border border-line bg-canvas p-3"><div className="text-[10.5px] uppercase tracking-wide text-muted">Stock value (sample cost)</div><div className="mt-1 text-lg font-extrabold text-ink-900">{inr(stockValue(state.stock))}</div></div>
            <div className="rounded-[9px] border border-line bg-canvas p-3"><div className="text-[10.5px] uppercase tracking-wide text-muted">Low-stock items</div><div className="mt-1 text-lg font-extrabold text-ink-900">{low.length}</div></div>
          </div>
          {low.length > 0 ? <ul className="mt-3 space-y-1.5 text-[12px] text-ink-700">{low.map((x) => <li key={x.id} className="flex justify-between rounded-[7px] border border-amber-200 bg-amber-50 px-2.5 py-1.5"><span className="font-semibold">{x.name}</span><span>{x.qty} {x.unit} · par {x.par}</span></li>)}</ul> : <p className="mt-3 text-xs text-muted">All ingredients are above par.</p>}
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stock and purchasing
// ---------------------------------------------------------------------------

export function StockOverview({ actor, actorRole, allowAdjust = true, lowOnly = false }: { actor: string; actorRole: string; allowAdjust?: boolean; lowOnly?: boolean }) {
  const { state, dispatch } = useDemo();
  const [onlyLow, setOnlyLow] = useState(lowOnly);
  const [message, setMessage] = useState<string | null>(null);
  const items = state.stock.filter((s) => !onlyLow || s.qty < s.par);
  const low = lowStockItems(state.stock);
  const adjust = (id: string, delta: number, reason: string) => {
    const ing = state.stock.find((s) => s.id === id);
    if (!ing) return;
    dispatch({ type: "ADJUST_STOCK", ingredientId: id, delta, reason, actor, actorRole });
    const nextQty = Math.round(Math.max(0, ing.qty + delta) * 1000) / 1000;
    setMessage(`${ing.name}: ${delta > 0 ? "+" : ""}${delta} ${ing.unit} → ${nextQty} ${ing.unit}. ${nextQty < ing.par ? "Still below par." : "Movement logged."}`);
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={onlyLow} onClick={() => setOnlyLow((v) => !v)} className={`min-h-[38px] rounded-full border px-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${onlyLow ? "border-amber-500 bg-amber-50 text-amber-900" : "border-line bg-white text-ink-600 hover:bg-brand-50"}`}>{onlyLow ? "Showing low stock only" : "Show low stock only"}</button>
        {low.length > 0 ? <Badge tone="amber">{low.length} low stock · {low.map((l) => l.name).join(", ")}</Badge> : <Badge tone="green">All above par</Badge>}
      </div>
      {message && <Callout tone="good">{message}</Callout>}
      <Panel pad={false}>
        <ul className="divide-y divide-line">
          {items.map((s) => {
            const isLow = s.qty < s.par;
            const pct = Math.min(100, Math.round((s.qty / Math.max(s.par * 2, 0.001)) * 100));
            return (
              <li key={s.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="text-[13.5px] font-bold text-ink-900">{s.name}</span><Badge tone={isLow ? "amber" : "green"}>{isLow ? "Low stock" : "In stock"}</Badge></div>
                  <div className="mt-1 flex items-baseline gap-2"><span className="text-lg font-extrabold text-ink-900">{s.qty.toLocaleString("en-IN")} {s.unit}</span><span className="text-[11px] text-muted">par {s.par} {s.unit} · step {s.step} {s.unit}</span></div>
                  <div className="mt-2 h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-canvas ring-1 ring-line" aria-hidden="true"><span className={`block h-full rounded-full ${isLow ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} /></div>
                </div>
                {allowAdjust && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button type="button" onClick={() => adjust(s.id, -s.step, "Kitchen use")} disabled={s.qty <= 0} className={btnSmall}><Minus className="h-3.5 w-3.5" aria-hidden="true" /> Use {s.step} {s.unit}</button>
                    <button type="button" onClick={() => adjust(s.id, s.step, "Stock added")} className={btnSmall}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Restock {s.step} {s.unit}</button>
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

export function StockAdjustmentPanel({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state, dispatch } = useDemo();
  const [ingredientId, setIngredientId] = useState(state.stock[0]?.id ?? "");
  const [direction, setDirection] = useState<"add" | "deduct">("deduct");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("Kitchen use");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ing = state.stock.find((s) => s.id === ingredientId);
  const submit = () => {
    setError(null); setMessage(null);
    if (!ing) { setError("Choose an ingredient."); return; }
    const n = Number(qty);
    if (!Number.isFinite(n) || n <= 0) { setError("Enter a quantity greater than zero."); return; }
    if (!reason.trim()) { setError("Enter a reason for the stock movement."); return; }
    if (direction === "deduct" && n > ing.qty) { setError(`Only ${ing.qty} ${ing.unit} of ${ing.name} is in stock.`); return; }
    const delta = direction === "add" ? n : -n;
    dispatch({ type: "ADJUST_STOCK", ingredientId: ing.id, delta, reason: `${direction === "add" ? "Added" : "Deducted"} · ${reason.trim()}`, actor, actorRole });
    const after = Math.round((ing.qty + delta) * 1000) / 1000;
    setMessage(`${ing.name} ${direction === "add" ? "increased" : "reduced"} by ${n} ${ing.unit}. New balance ${after} ${ing.unit}.${after < ing.par ? " This item is now below par." : ""}`);
    setQty("");
  };
  return (
    <Panel title="Record a stock movement" subtitle="Every addition or deduction needs a quantity and a reason.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ingredient"><select value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} data-tour="stock-ingredient" className={inputCls}>{state.stock.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.qty} {s.unit}</option>)}</select></Field>
        <Field label="Movement"><select value={direction} onChange={(e) => setDirection(e.target.value as "add" | "deduct")} data-tour="stock-direction" className={inputCls}><option value="add">Add stock</option><option value="deduct">Deduct stock</option></select></Field>
        <Field label={`Quantity (${ing?.unit ?? ""})`}><input type="number" min="0.001" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={ing ? `e.g. ${ing.step}` : "1"} className={inputCls} /></Field>
        <Field label="Reason"><select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}>{["Kitchen use", "Wastage", "Stock count correction", "Supplier delivery", "Transfer", "Other"].map((r) => <option key={r}>{r}</option>)}</select></Field>
      </div>
      {error && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <p role="status" className="mt-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium leading-relaxed text-emerald-800">{message}</p>}
      <button type="button" onClick={submit} data-tour="stock-submit" className={`${btnPrimary} mt-3`}><Package className="h-4 w-4" aria-hidden="true" /> Record stock movement</button>
    </Panel>
  );
}

export function StockMovements({ limit = 30 }: { limit?: number }) {
  const { state } = useDemo();
  const [ingredient, setIngredient] = useState("ALL");
  const rows = state.movements.filter((m) => ingredient === "ALL" || m.ingredientId === ingredient).slice(0, limit);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select value={ingredient} onChange={(e) => setIngredient(e.target.value)} aria-label="Filter stock movements by ingredient" className={`${inputCls} sm:w-56`}><option value="ALL">All ingredients</option>{state.stock.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <span className="ml-auto text-[11.5px] text-muted">{state.movements.length} movements recorded · newest first</span>
      </div>
      <Panel pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[12px]">
            <thead><tr className="border-b border-line bg-canvas text-[10px] uppercase tracking-wide text-muted"><th className="px-4 py-2.5 font-semibold">Time</th><th className="px-3 py-2.5 font-semibold">Ingredient</th><th className="px-3 py-2.5 text-right font-semibold">Change</th><th className="px-3 py-2.5 text-right font-semibold">Balance</th><th className="px-3 py-2.5 font-semibold">Reason</th><th className="px-4 py-2.5 font-semibold">Reference / by</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-5 text-xs text-muted">No stock movements for this ingredient yet.</td></tr>}
              {rows.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 text-ink-600">{fmtDateTime(m.at)}</td>
                  <td className="px-3 py-2.5 font-bold text-ink-900">{m.ingredientName}</td>
                  <td className={`px-3 py-2.5 text-right font-bold ${m.delta >= 0 ? "text-emerald-700" : "text-red-700"}`}>{m.delta > 0 ? "+" : ""}{m.delta} {m.unit}</td>
                  <td className="px-3 py-2.5 text-right text-ink-700">{m.balanceAfter} {m.unit}</td>
                  <td className="px-3 py-2.5 text-ink-700">{m.reason}</td>
                  <td className="px-4 py-2.5 text-ink-600">{m.reference}<div className="text-[10.5px] text-muted">{m.by}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

export function SupplierPurchases({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state, dispatch } = useDemo();
  const [supName, setSupName] = useState("");
  const [supContact, setSupContact] = useState("");
  const [supPhone, setSupPhone] = useState("");
  const [supSupplies, setSupSupplies] = useState("");
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id ?? "");
  const [ingredientId, setIngredientId] = useState(state.stock[0]?.id ?? "");
  const [qty, setQty] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ingredient = state.stock.find((s) => s.id === ingredientId);

  const addSupplier = () => {
    setError(null); setMessage(null);
    if (!supName.trim()) { setError("Enter the supplier name."); return; }
    dispatch({ type: "ADD_SUPPLIER", name: supName, contact: supContact, phone: supPhone, supplies: supSupplies, actor, actorRole });
    setMessage(`${supName.trim()} added to the supplier list.`);
    setSupName(""); setSupContact(""); setSupPhone(""); setSupSupplies("");
  };
  const createPo = () => {
    setError(null); setMessage(null);
    const n = Number(qty);
    if (!supplierId) { setError("Choose a supplier."); return; }
    if (!ingredient) { setError("Choose an ingredient."); return; }
    if (!Number.isFinite(n) || n <= 0) { setError("Enter a quantity greater than zero."); return; }
    dispatch({ type: "CREATE_PO", supplierId, ingredientId, qty: n, actor, actorRole });
    setMessage(`Purchase order created for ${n} ${ingredient.unit} of ${ingredient.name}. Receive it when the goods arrive to add stock.`);
    setQty("");
  };
  const receive = (poId: string, poNumber: string) => {
    setMessage(null); setError(null);
    dispatch({ type: "RECEIVE_PO", poId, actor, actorRole });
    setMessage(`${poNumber} received. Stock increased and a goods receipt was recorded.`);
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
      {message && <Callout tone="good">{message}</Callout>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Purchase orders" subtitle="Order from a supplier, then receive goods into stock.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier"><select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputCls}>{state.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Ingredient"><select value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} className={inputCls}>{state.stock.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label={`Quantity (${ingredient?.unit ?? ""})`}><input type="number" min="0.001" step="0.01" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 10" className={inputCls} /></Field>
            <div className="flex items-end"><button type="button" onClick={createPo} className={`${btnPrimary} w-full`}><Truck className="h-4 w-4" aria-hidden="true" /> Create purchase order</button></div>
          </div>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {state.purchaseOrders.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div><div className="text-[13px] font-bold text-ink-900">{p.number} · {p.ingredientName} {p.qty} {p.unit}</div><div className="text-[11px] text-muted">{p.supplierName} · {fmtDateTime(p.createdAt)}{p.grnNumber ? ` · ${p.grnNumber}` : ""}</div></div>
                {p.status === "RECEIVED" ? <Badge tone="green">Received</Badge> : <button type="button" onClick={() => receive(p.id, p.number)} className={btnSmall}>Receive goods</button>}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Add a supplier">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier name"><input value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="e.g. Sri Fresh Farms" className={inputCls} /></Field>
            <Field label="Contact person"><input value={supContact} onChange={(e) => setSupContact(e.target.value)} placeholder="Name" className={inputCls} /></Field>
            <Field label="Phone"><input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Phone number" className={inputCls} /></Field>
            <Field label="Supplies"><input value={supSupplies} onChange={(e) => setSupSupplies(e.target.value)} placeholder="e.g. Vegetables, paneer" className={inputCls} /></Field>
          </div>
          <button type="button" onClick={addSupplier} className={`${btnSecondary} mt-3`}><Plus className="h-4 w-4" aria-hidden="true" /> Add supplier</button>
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {state.suppliers.map((s) => (
              <li key={s.id} className="py-2.5"><div className="text-[12.5px] font-bold text-ink-900">{s.name}</div><div className="text-[11px] text-muted">{s.contact} · {s.phone} · {s.supplies}</div></li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Goods receipts" subtitle="Receiving a purchase order adds stock and records a GRN.">
        <ul className="divide-y divide-line">
          {state.purchaseOrders.filter((p) => p.status === "RECEIVED").map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><div><div className="text-[12.5px] font-bold text-ink-900">{p.grnNumber} · {p.ingredientName} {p.qty} {p.unit}</div><div className="text-[11px] text-muted">{p.number} · {p.supplierName}</div></div><span className="text-[11px] text-muted">{fmtDateTime(p.receivedAt)}</span></li>
          ))}
          {state.purchaseOrders.filter((p) => p.status === "RECEIVED").length === 0 && <li className="py-3 text-xs text-muted">No goods received yet.</li>}
        </ul>
      </Panel>
    </div>
  );
}

export function RecipeImpact({ actor, actorRole, allowToggle = true }: { actor: string; actorRole: string; allowToggle?: boolean }) {
  const { state, dispatch } = useDemo();
  const mapped = state.menu.filter((m) => RECIPES[m.id]);
  const deductions = state.movements.filter((m) => m.reason.includes("Paid bill deduction"));
  return (
    <div className="space-y-4">
      <Panel title="Recipe linking" subtitle="A dish with a linked recipe deducts ingredients from stock when its bill receives a payment.">
        <Toggle label="Recipe stock deduction on paid bill" description="On: paying a bill deducts linked ingredients once. Off: stock only changes from manual movements and goods receipts." checked={state.settings.inventoryRecipeDeduction} disabled={!allowToggle} onChange={(v) => dispatch({ type: "UPDATE_SETTINGS", patch: { inventoryRecipeDeduction: v }, actor, actorRole, note: `Recipe stock deduction ${v ? "enabled" : "disabled"}` })} />
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">In the live app, recipe deduction runs once when the first payment is confirmed. Stock is not deducted when an order is only sent to the kitchen. Refunds and cancellations are recorded in the audit trail.</p>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Linked recipes (${mapped.length})`} pad={false}>
          <ul className="divide-y divide-line">
            {mapped.map((m) => (
              <li key={m.id} className="px-4 py-3 sm:px-5">
                <div className="text-[13px] font-bold text-ink-900">{m.name}</div>
                <div className="mt-1 text-[11.5px] leading-relaxed text-ink-600">{RECIPES[m.id].map((r) => { const ing = state.stock.find((s) => s.id === r.ingredientId); return `${ing?.name ?? r.ingredientId} ${r.qty} ${ing?.unit ?? ""}`; }).join(" · ")} <span className="text-muted">per serving</span></div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Recent automatic deductions" pad={false}>
          <ul className="divide-y divide-line">
            {deductions.length === 0 && <li className="px-4 py-4 text-xs text-muted">No recipe deduction has run yet. Record payment on a bill with linked dishes to see it here.</li>}
            {deductions.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px] sm:px-5"><div><div className="font-bold text-ink-900">{m.ingredientName}</div><div className="text-[11px] text-muted">{m.reference} · {fmtDateTime(m.at)}</div></div><span className="font-bold text-red-700">{m.delta} {m.unit}</span></li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Expenses and refunds (accountant / manager)
// ---------------------------------------------------------------------------

export function ExpensesPanel({ actor, actorRole }: { actor: string; actorRole: string }) {
  const { state, dispatch } = useDemo();
  const [category, setCategory] = useState("Utilities");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const total = state.expenses.reduce((s, e) => s + e.amountPaise, 0);
  const submit = () => {
    setError(null); setMessage(null);
    const rupees = Number(amount);
    if (!Number.isFinite(rupees) || rupees <= 0) { setError("Enter an expense amount greater than zero."); return; }
    if (!note.trim()) { setError("Enter a short note for the expense."); return; }
    dispatch({ type: "ADD_EXPENSE", category, amountPaise: Math.round(rupees * 100), note, actor, actorRole });
    setMessage(`Expense of ${inr(Math.round(rupees * 100))} recorded under ${category}.`);
    setAmount(""); setNote("");
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <Panel title="Record an expense" subtitle="Rent, utilities, supplies and other business costs.">
        <div className="space-y-3">
          <Field label="Category"><select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>{["Utilities", "Supplies", "Rent", "Salaries", "Repairs", "Marketing", "Other"].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Amount (₹)"><input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 2500" className={inputCls} /></Field>
          <Field label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Gas cylinder refill (sample)" className={inputCls} /></Field>
        </div>
        {error && <p role="alert" className="mt-3 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{error}</p>}
        {message && <p role="status" className="mt-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">{message}</p>}
        <button type="button" onClick={submit} data-tour="expense-submit" className={`${btnPrimary} mt-3 w-full`}>Record expense</button>
      </Panel>
      <Panel title={`Expense list (${state.expenses.length})`} right={<Badge tone="neutral">Total {inr(total)}</Badge>} pad={false}>
        <ul className="divide-y divide-line">
          {state.expenses.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
              <div><div className="text-[12.5px] font-bold text-ink-900">{e.category}</div><div className="mt-0.5 text-[11.5px] text-muted">{e.note} · {e.by} · {fmtDateTime(e.at)}</div></div>
              <span className="shrink-0 text-[13px] font-bold text-ink-900">{inr(e.amountPaise)}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
