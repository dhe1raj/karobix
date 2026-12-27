import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Building2, CreditCard, Crown, Gift, Info, KeyRound, Plus, RefreshCw, RotateCcw, Save, ShieldAlert } from "lucide-react";
import { errorMessage, get, post, put } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { bpsLabel, fmtDate, humanize, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SectionCard, Select, Tabs, Toggle, cx, toneForStatus,
} from "../components/ui";
import { BRAND } from "../config";

const CATEGORIES = [["restaurant", "Restaurant (full service)"], ["qsr", "Quick service restaurant"], ["cafe", "Café"], ["bakery", "Bakery"], ["cloud_kitchen", "Cloud kitchen"], ["bar_kitchen", "Bar & kitchen"], ["food_court", "Food court"], ["other", "Other"]];
const METHODS: [string, string][] = [["CASH", "Cash"], ["UPI", "UPI"], ["CARD", "Card"], ["OTHER", "Other"]];
const PLAN_FEATURE_LABEL: Record<string, string> = { reports: "Reports", kitchen_display: "Kitchen display", inventory: "Inventory", loyalty: "Loyalty", multi_branch_consolidation: "Multi-branch consolidation" };

export default function SettingsPage() {
  const { me, can, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [org, setOrg] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const [tab, setTab] = useState(() => (requestedTab && ["business", "billing", "pos", "loyalty", "plan", "account"].includes(requestedTab) ? requestedTab : "business"));
  const [p, setP] = useState<any>({});
  const [scPct, setScPct] = useState("0");
  const [loyaltyRate, setLoyaltyRate] = useState("0");
  const [loyaltyValue, setLoyaltyValue] = useState("0");
  const [busy, setBusy] = useState<string | null>(null);

  const [taxModal, setTaxModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [taxForm, setTaxForm] = useState({ name: "", ratePct: "", isDefault: false, isActive: true });
  const [pwForm, setPwForm] = useState({ current: "", next: "", confirm: "" });
  const [resetOpen, setResetOpen] = useState(false);
  const [posPrefs, setPosPrefs] = useState<any | null>(null);
  const [posLoading, setPosLoading] = useState(false);
  const [posError, setPosError] = useState<string | null>(null);

  const canManage = can("settings.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await get("/api/organisation");
      setOrg(res);
      const prof = res.profile ?? {};
      setP({ ...prof, payment_methods: prof.payment_methods ?? ["CASH", "UPI", "CARD"], service_modes: prof.service_modes ?? ["TABLE", "COUNTER"] });
      setScPct(String((prof.service_charge_bps ?? 0) / 100));
      setLoyaltyRate(String(prof.loyalty_points_per_100_paise ?? 0));
      setLoyaltyValue(paiseToRupeeString(prof.loyalty_point_value_paise ?? 0) || "0");
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const loadPosPrefs = useCallback(async () => {
    setPosLoading(true);
    setPosError(null);
    try {
      const res = await get("/api/pos/preferences");
      setPosPrefs(res.preferences);
    } catch (e) { setPosError(errorMessage(e)); } finally { setPosLoading(false); }
  }, []);

  useEffect(() => { if (tab === "pos") loadPosPrefs(); }, [tab, loadPosPrefs]);

  const updPos = (fn: (draft: any) => void) => setPosPrefs((cur: any) => {
    if (!cur) return cur;
    const next = JSON.parse(JSON.stringify(cur));
    fn(next);
    return next;
  });

  const togglePosList = (key: "orderChannels" | "fulfilment", value: string) => updPos((d) => {
    const list: string[] = Array.isArray(d[key]) ? d[key] : [];
    d[key] = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  });

  const savePosPrefs = async () => {
    if (!posPrefs) return;
    if (!posPrefs.orderChannels?.length) return toast.warning("Choose at least one order channel: waiter or counter.");
    if (!posPrefs.fulfilment?.length) return toast.warning("Choose at least one fulfilment type.");
    setBusy("pos");
    try {
      const res = await put("/api/pos/preferences", { preferences: posPrefs });
      setPosPrefs(res.preferences);
      toast.success("POS and printing preferences saved. Order channels are synced.");
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const upd = (k: string, v: any) => setP((prev: any) => ({ ...prev, [k]: v }));

  const saveProfile = async () => {
    if (!p.trade_name || String(p.trade_name).trim().length < 2) return toast.warning("Enter your business / trade name.");
    if (p.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(String(p.gstin).toUpperCase())) return toast.warning("GSTIN should be 15 characters, e.g. 36AABCD1234F1Z5.");
    if (!Array.isArray(p.payment_methods) || p.payment_methods.length === 0) return toast.warning("Enable at least one payment method.");
    if (!Array.isArray(p.service_modes) || p.service_modes.length === 0) return toast.warning("Keep at least one service mode enabled: table service or counter service.");
    if (p.service_charge_enabled && (Number(scPct) < 0 || Number(scPct) > 20)) return toast.warning("Service charge must be between 0% and 20%.");
    if (p.service_charge_enabled && !Number.isFinite(Number(scPct))) return toast.warning("Enter a valid service charge percentage.");
    setBusy("profile");
    try {
      await put("/api/organisation", {
        trade_name: String(p.trade_name).trim(), legal_name: String(p.legal_name ?? p.trade_name).trim(), gstin: p.gstin ? String(p.gstin).trim() : null, pan: p.pan || undefined,
        category: p.category, currency: "INR", timezone: "Asia/Kolkata", state_code: p.state_code || undefined, address_line1: p.address_line1 || undefined, address_line2: p.address_line2 || undefined,
        city: p.city || undefined, state: p.state || undefined, pincode: p.pincode || undefined, phone: p.phone || undefined, email: p.email || undefined,
        invoice_prefix: p.invoice_prefix || "INV", tax_inclusive: !!p.tax_inclusive, service_charge_enabled: !!p.service_charge_enabled,
        service_charge_bps: p.service_charge_enabled ? Math.round(Number(scPct) * 100) : 0, loyalty_enabled: !!p.loyalty_enabled,
        loyalty_points_per_100_paise: Math.max(0, Math.round(Number(loyaltyRate) || 0)), loyalty_point_value_paise: Math.max(0, rupeesToPaise(loyaltyValue || "0")), payment_methods_json: p.payment_methods, service_modes: p.service_modes,
      });
      toast.success("Settings saved");
      await load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const toggleMethod = (m: string) => {
    const cur: string[] = p.payment_methods ?? [];
    upd("payment_methods", cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]);
  };

  const toggleServiceMode = (mode: "TABLE" | "COUNTER") => {
    const cur: string[] = p.service_modes ?? ["TABLE", "COUNTER"];
    upd("service_modes", cur.includes(mode) ? cur.filter((x) => x !== mode) : [...cur, mode]);
  };

  const openAddTax = () => { setTaxForm({ name: "", ratePct: "", isDefault: false, isActive: true }); setTaxModal({ open: true, editing: null }); };
  const openEditTax = (t: any) => { setTaxForm({ name: t.name, ratePct: String(t.rate_bps / 100), isDefault: !!t.is_default, isActive: !!t.is_active }); setTaxModal({ open: true, editing: t }); };
  const saveTax = async () => {
    if (taxForm.name.trim().length < 2) return toast.warning("Enter a tax name.");
    const rate = Number(taxForm.ratePct);
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) return toast.warning("Enter a GST rate between 0% and 50%.");
    const rateBps = Math.round(rate * 100);
    setBusy("tax");
    try {
      if (taxModal.editing) { await put(`/api/tax-components/${taxModal.editing.id}`, { name: taxForm.name.trim(), rateBps, isDefault: taxForm.isDefault, isActive: taxForm.isActive }); toast.success("Tax component updated"); }
      else { await post("/api/tax-components", { name: taxForm.name.trim(), rateBps, isDefault: taxForm.isDefault }); toast.success("Tax component added"); }
      setTaxModal({ open: false, editing: null });
      await load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const changePassword = async () => {
    if (!pwForm.current) return toast.warning("Enter your current password.");
    if (pwForm.next.length < 8 || !/[A-Za-z]/.test(pwForm.next) || !/[0-9]/.test(pwForm.next)) return toast.warning("New password needs 8+ characters with a letter and a number.");
    if (pwForm.next !== pwForm.confirm) return toast.warning("The new passwords do not match.");
    setBusy("pw");
    try {
      await post("/api/auth/change-password", { currentPassword: pwForm.current, newPassword: pwForm.next });
      toast.success("Password changed. Your other sessions were signed out.");
      setPwForm({ current: "", next: "", confirm: "" });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const resetDemo = async () => {
    setBusy("reset");
    try {
      await post("/api/demo/reset", { confirm: "RESET_DEMO_DATABASE" });
      toast.success("Demo data reset. Please sign in again.");
      try { await logout(); } catch {}
      navigate("/login", { replace: true });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const tabs = [
    { id: "business", label: "Business profile" },
    { id: "billing", label: "Billing & tax" },
    { id: "pos", label: "POS & printing" },
    { id: "loyalty", label: "Loyalty" },
    { id: "plan", label: "Plan" },
    { id: "account", label: "Account" },
    ...(org?.demoResetEnabled && me?.isPlatformAdmin ? [{ id: "demo", label: "Demo data" }] : []),
  ];

  const subscription = org?.subscription;
  const plans: any[] = org?.plans ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        subtitle="Business profile, tax and billing preferences, loyalty, plan and your account."
        actions={<Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      {loading && !org ? <LoadingBlock /> : org && (
        <>
          <div className="kb-panel px-2 pt-1 sm:px-3">
            <Tabs tabs={tabs} active={tab} onChange={setTab} />
          </div>
          {!canManage && tab !== "plan" && tab !== "account" && <InfoNote>You can view these settings, but only owners and company administrators can change them.</InfoNote>}

          {tab === "business" && (
            <SectionCard title="Business profile" subtitle="Appears on invoices, receipts and reports" bodyClassName="p-4 sm:p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Trade / display name" required><Input value={p.trade_name ?? ""} disabled={!canManage} onChange={(e) => upd("trade_name", e.target.value)} /></Field>
                <Field label="Legal name"><Input value={p.legal_name ?? ""} disabled={!canManage} onChange={(e) => upd("legal_name", e.target.value)} /></Field>
                <Field label="GSTIN" hint="15 characters. Leave empty if not registered."><Input value={p.gstin ?? ""} disabled={!canManage} maxLength={15} onChange={(e) => upd("gstin", e.target.value.toUpperCase())} placeholder="36AABCD1234F1Z5" /></Field>
                <Field label="PAN"><Input value={p.pan ?? ""} disabled={!canManage} maxLength={10} onChange={(e) => upd("pan", e.target.value.toUpperCase())} placeholder="AABCD1234F" /></Field>
                <Field label="Business category">
                  <Select value={p.category ?? "restaurant"} disabled={!canManage} onChange={(e) => upd("category", e.target.value)}>
                    {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </Field>
                <Field label="Phone"><Input value={p.phone ?? ""} disabled={!canManage} onChange={(e) => upd("phone", e.target.value)} /></Field>
                <Field label="Email"><Input value={p.email ?? ""} disabled={!canManage} onChange={(e) => upd("email", e.target.value)} /></Field>
                <Field label="Currency & timezone" hint="Indian defaults: INR (₹), Asia/Kolkata, country India."><Input value="INR (₹) · Asia/Kolkata · India" disabled /></Field>
                <Field label="Address line 1" className="sm:col-span-2"><Input value={p.address_line1 ?? ""} disabled={!canManage} onChange={(e) => upd("address_line1", e.target.value)} /></Field>
                <Field label="Address line 2" className="sm:col-span-2"><Input value={p.address_line2 ?? ""} disabled={!canManage} onChange={(e) => upd("address_line2", e.target.value)} /></Field>
                <Field label="City"><Input value={p.city ?? ""} disabled={!canManage} onChange={(e) => upd("city", e.target.value)} /></Field>
                <Field label="State"><Input value={p.state ?? ""} disabled={!canManage} onChange={(e) => upd("state", e.target.value)} /></Field>
                <Field label="State code (GST)"><Input value={p.state_code ?? ""} disabled={!canManage} maxLength={2} onChange={(e) => upd("state_code", e.target.value.replace(/[^0-9]/g, ""))} placeholder="36" /></Field>
                <Field label="PIN code"><Input value={p.pincode ?? ""} disabled={!canManage} maxLength={6} onChange={(e) => upd("pincode", e.target.value.replace(/[^0-9]/g, ""))} /></Field>
              </div>
              {canManage && <div className="mt-5 flex justify-end"><Button loading={busy === "profile"} onClick={saveProfile} icon={<Save className="h-4 w-4" />}>Save business profile</Button></div>}
            </SectionCard>
          )}

          {tab === "billing" && (
            <div className="space-y-4">
              <SectionCard title="Billing preferences" subtitle="Invoice numbering, service charge, tax display and accepted payment methods" bodyClassName="p-4 sm:p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Invoice number prefix" hint="Prefix joins the branch code, e.g. INV → INV-HYD-00150."><Input value={p.invoice_prefix ?? "INV"} disabled={!canManage} onChange={(e) => upd("invoice_prefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} /></Field>
                  <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                    <Toggle checked={!!p.service_charge_enabled} disabled={!canManage} onChange={(v) => upd("service_charge_enabled", v)} label="Apply service charge" hint="Added to dine-in bills as a separate, taxable-base line." />
                    {p.service_charge_enabled && (
                      <div className="mt-3 flex items-center gap-2">
                        <Input type="number" min={0} max={20} step={0.5} value={scPct} disabled={!canManage} onChange={(e) => setScPct(e.target.value)} className="h-9 w-24" />
                        <span className="text-xs text-muted">% of taxable value</span>
                      </div>
                    )}
                  </div>
                  <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                    <Toggle checked={!!p.tax_inclusive} disabled={!canManage} onChange={(v) => upd("tax_inclusive", v)} label="Menu prices include tax" hint="Off (default): GST is added on top of the listed price." />
                  </div>
                  <div className="rounded-[10px] border border-line bg-canvas p-3.5 sm:col-span-2">
                    <p className="mb-1 text-sm text-ink-700">How orders are taken</p>
                    <p className="mb-3 text-[11px] text-muted">Choose the channels this restaurant uses. You can change them later.</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="flex items-start gap-2 text-xs text-ink-600">
                        <input type="checkbox" disabled={!canManage} checked={(p.service_modes ?? []).includes("TABLE")} onChange={() => toggleServiceMode("TABLE")} className="mt-0.5 h-3.5 w-3.5" />
                        <span><strong className="font-semibold text-ink-800">Table service</strong><br />Waiters take orders at tables on KAROBIX Go.</span>
                      </label>
                      <label className="flex items-start gap-2 text-xs text-ink-600">
                        <input type="checkbox" disabled={!canManage} checked={(p.service_modes ?? []).includes("COUNTER")} onChange={() => toggleServiceMode("COUNTER")} className="mt-0.5 h-3.5 w-3.5" />
                        <span><strong className="font-semibold text-ink-800">Counter / walk-up</strong><br />Staff create walk-up or takeaway orders without a table.</span>
                      </label>
                    </div>
                    <p className="mt-2 text-[11px] text-muted">Guest QR self-ordering is not available yet. Keep at least one channel enabled.</p>
                  </div>
                  <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                    <p className="mb-2 text-sm text-ink-700">Accepted payment methods</p>
                    <div className="grid grid-cols-2 gap-2">
                      {METHODS.map(([code, label]) => (
                        <label key={code} className="flex items-center gap-2 text-xs text-ink-600"><input type="checkbox" disabled={!canManage} checked={(p.payment_methods ?? []).includes(code)} onChange={() => toggleMethod(code)} className="h-3.5 w-3.5" /> {label}</label>
                      ))}
                    </div>
                  </div>
                </div>
                {canManage && <div className="mt-5 flex justify-end"><Button loading={busy === "profile"} onClick={saveProfile} icon={<Save className="h-4 w-4" />}>Save billing preferences</Button></div>}
              </SectionCard>

              <SectionCard
                title="Tax components"
                subtitle="GST slabs available for products. Tax is calculated per product at its configured rate."
                actions={canManage ? <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAddTax}>Add tax rate</Button> : undefined}
                bodyClassName="p-0 sm:p-0"
              >
                {(org.taxComponents ?? []).length === 0 ? <EmptyState title="No tax components" /> : (
                  <ul className="divide-y divide-line">
                    {org.taxComponents.map((t: any) => (
                      <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                        <div>
                          <p className="text-sm font-medium text-ink-800">{t.name} <span className="ml-1 text-xs font-normal text-muted">{bpsLabel(t.rate_bps)}</span> {t.is_default ? <Badge tone="teal">Default</Badge> : null} {!t.is_active ? <Badge tone="slate">Inactive</Badge> : null}</p>
                        </div>
                        {canManage && <Button size="sm" variant="secondary" onClick={() => openEditTax(t)}>Edit</Button>}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="border-t border-line px-4 py-2.5 text-[11px] text-muted sm:px-5">Do not hardcode tax rates in operations - confirm applicable GST rates and HSN codes with your accountant. Invoices show a rate-wise tax summary.</p>
              </SectionCard>
            </div>
          )}

          {tab === "pos" && (
            <div className="space-y-4">
              {posError && <ErrorBanner message={posError} onRetry={loadPosPrefs} />}
              {posLoading && !posPrefs ? <LoadingBlock label="Loading POS preferences…" /> : posPrefs && (
                <>
                  <SectionCard title="How this restaurant takes orders" subtitle="Only enabled choices appear to staff in Take order and billing." bodyClassName="p-4 sm:p-5">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                        <p className="mb-2 text-sm font-semibold text-ink-800">Order channels</p>
                        <div className="space-y-2">
                          {([["WAITER", "Waiter takes orders at tables"], ["COUNTER", "Counter / walk-up ordering"]] as const).map(([code, label]) => (
                            <label key={code} className="flex items-start gap-2 text-xs text-ink-700">
                              <input type="checkbox" disabled={!canManage} checked={posPrefs.orderChannels?.includes(code)} onChange={() => togglePosList("orderChannels", code)} className="mt-0.5 h-4 w-4" />
                              <span><strong className="font-semibold text-ink-900">{label}</strong></span>
                            </label>
                          ))}
                          <p className="text-[11px] text-muted">Guest QR self-ordering is not implemented and is not offered. Keep at least one channel enabled.</p>
                        </div>
                      </div>
                      <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                        <p className="mb-2 text-sm font-semibold text-ink-800">Fulfilment types</p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                          {([["DINE_IN", "Dine-in"], ["TAKEAWAY", "Takeaway / parcel"], ["DELIVERY", "Delivery"]] as const).map(([code, label]) => (
                            <label key={code} className="flex items-center gap-2 text-xs text-ink-700">
                              <input type="checkbox" disabled={!canManage} checked={posPrefs.fulfilment?.includes(code)} onChange={() => togglePosList("fulfilment", code)} className="h-4 w-4" />
                              <span>{label}</span>
                            </label>
                          ))}
                        </div>
                        <p className="mt-2 text-[11px] text-muted">Dine-in needs a table. Takeaway and delivery go straight to the kitchen and bill.</p>
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard title="Kitchen, billing and staff model" subtitle="Recorded from the owner's preferences. Role permissions are assigned separately in Team." bodyClassName="p-4 sm:p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Kitchen process">
                        <Select value={posPrefs.kitchenProcess} disabled={!canManage} onChange={(e) => updPos((d) => { d.kitchenProcess = e.target.value; })}>
                          <option value="SINGLE">One kitchen</option>
                          <option value="STATIONS">Kitchen stations (routing by product station)</option>
                        </Select>
                      </Field>
                      <Field label="Who creates bills?" hint="Guidance for staff roles; billing permission is enforced by the server.">
                        <Select value={posPrefs.billing?.billCreator} disabled={!canManage} onChange={(e) => updPos((d) => { d.billing.billCreator = e.target.value; })}>
                          <option value="OWNER_MANAGER">Owner or manager</option>
                          <option value="CASHIER">Cashier / counter operator</option>
                          <option value="ANY_STAFF">Any trained staff member</option>
                        </Select>
                      </Field>
                      <Field label="Who collects payment?">
                        <Select value={posPrefs.billing?.paymentCollector} disabled={!canManage} onChange={(e) => updPos((d) => { d.billing.paymentCollector = e.target.value; })}>
                          <option value="COUNTER">At the counter</option>
                          <option value="WAITER">Waiter at the table</option>
                          <option value="OWNER_MANAGER">Owner or manager</option>
                        </Select>
                      </Field>
                      <Field label="Staff model">
                        <Select value={posPrefs.staff?.staffModel} disabled={!canManage} onChange={(e) => updPos((d) => { d.staff.staffModel = e.target.value; })}>
                          <option value="FLEXIBLE">Flexible team · one employee can do several duties</option>
                          <option value="SPECIALIST">Specialist roles · dedicated staff per area</option>
                        </Select>
                      </Field>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-[10px] border border-line bg-canvas p-3"><Toggle checked={!!posPrefs.billing?.waiterHandsBill} disabled={!canManage} onChange={(v) => updPos((d) => { d.billing.waiterHandsBill = v; })} label="Waiter hands the bill to the counter" hint="Default for table service." /></div>
                      <div className="rounded-[10px] border border-line bg-canvas p-3"><Toggle checked={!!posPrefs.billing?.payAtTable} disabled={!canManage} onChange={(v) => updPos((d) => { d.billing.payAtTable = v; })} label="Payment collected at the table" hint="Waiter records the collection; no gateway is implied." /></div>
                      <div className="rounded-[10px] border border-line bg-canvas p-3"><Toggle checked={!!posPrefs.staff?.dedicatedCashier} disabled={!canManage} onChange={(v) => updPos((d) => { d.staff.dedicatedCashier = v; })} label="Dedicated cashier" hint="Optional. Turn off when counter staff also take orders." /></div>
                      <div className="rounded-[10px] border border-line bg-canvas p-3"><Toggle checked={!!posPrefs.staff?.dedicatedManager} disabled={!canManage} onChange={(v) => updPos((d) => { d.staff.dedicatedManager = v; })} label="Dedicated manager" hint="Optional for very small teams." /></div>
                    </div>
                    <Field label="Owner notes / special instructions" className="mt-4" hint="Training notes only. Do not store passwords or secrets here.">
                      <Input value={posPrefs.notes ?? ""} disabled={!canManage} maxLength={400} onChange={(e) => updPos((d) => { d.notes = e.target.value; })} placeholder="e.g. Billing only at the counter; KOT to two kitchen printers" />
                    </Field>
                  </SectionCard>

                  <SectionCard title="Thermal receipt printer" subtitle="Layouts are built for 58mm or 80mm rolls. Browser print is the verified output path; raw ESC/POS needs a local bridge." bodyClassName="p-4 sm:p-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Paper roll width">
                        <div className="flex gap-2">
                          {([58, 80] as const).map((w) => (
                            <button key={w} type="button" disabled={!canManage} aria-pressed={posPrefs.printer?.width === w} onClick={() => updPos((d) => { d.printer.width = w; })} className={cx("min-h-[44px] rounded-lg border px-4 text-sm font-semibold", posPrefs.printer?.width === w ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-700")}>
                              {w}mm <span className="text-[11px] font-normal opacity-80">· {w === 58 ? "32" : "42"} chars</span>
                            </button>
                          ))}
                        </div>
                      </Field>
                      <Field label="Printer connection">
                        <Select value={posPrefs.printer?.connection} disabled={!canManage} onChange={(e) => updPos((d) => { d.printer.connection = e.target.value; })}>
                          <option value="BROWSER">Standard browser print (OS printer driver)</option>
                          <option value="USB">USB thermal printer</option>
                          <option value="BLUETOOTH">Bluetooth thermal printer</option>
                          <option value="LAN">LAN / Wi-Fi thermal printer</option>
                        </Select>
                        {posPrefs.printer?.connection !== "BROWSER" && <p className="mt-1.5 text-[11px] font-medium text-amber-800">This connection is recorded, but silent direct printing needs a local print bridge that is not included. Publishing uses browser print for now.</p>}
                      </Field>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-[10px] border border-line bg-canvas p-3"><Toggle checked={!!posPrefs.printer?.customerReceipt} disabled={!canManage} onChange={(v) => updPos((d) => { d.printer.customerReceipt = v; })} label="Print customer receipt" hint="Bill layout on 58mm or 80mm paper." /></div>
                      <div className="rounded-[10px] border border-line bg-canvas p-3"><Toggle checked={!!posPrefs.printer?.kitchenTicket} disabled={!canManage} onChange={(v) => updPos((d) => { d.printer.kitchenTicket = v; })} label="Print kitchen tickets (KOT)" hint="Separate layout with no prices or payment data." /></div>
                      <Field label="Kitchen printers / stations"><Input type="number" min={1} max={6} disabled={!canManage} value={posPrefs.printer?.kitchenPrinters ?? 1} onChange={(e) => updPos((d) => { d.printer.kitchenPrinters = Math.max(1, Math.min(6, Number(e.target.value) || 1)); })} /></Field>
                    </div>
                    <div className="mt-4"><InfoNote tone="info">Physical printer compatibility is not verified without hardware. Open any bill and choose <strong>Print receipt</strong> to preview 58mm and 80mm layouts, or open the kitchen board and choose <strong>Print KOT</strong>.</InfoNote></div>
                  </SectionCard>

                  {canManage && <div className="flex justify-end"><Button loading={busy === "pos"} onClick={savePosPrefs} icon={<Save className="h-4 w-4" />}>Save POS & printing preferences</Button></div>}
                </>
              )}
            </div>
          )}

          {tab === "loyalty" && (
            <SectionCard title="Loyalty programme" subtitle="Points are credited automatically when an invoice is paid in full and a customer is attached" bodyClassName="p-4 sm:p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-[10px] border border-line bg-canvas p-3.5 sm:col-span-2">
                  <Toggle checked={!!p.loyalty_enabled} disabled={!canManage} onChange={(v) => upd("loyalty_enabled", v)} label="Enable loyalty points" hint="Customers attached to a fully paid invoice earn points." />
                </div>
                <Field label="Points earned per ₹100 spent" hint="e.g. 5 means a ₹1,000 bill earns 50 points."><Input type="number" min={0} step={1} value={loyaltyRate} disabled={!canManage || !p.loyalty_enabled} onChange={(e) => setLoyaltyRate(e.target.value)} /></Field>
                <Field label="Value of 1 point (₹)" hint="Default: 1 point = ₹1. Used for manual adjustments and displayed to staff."><Input type="number" min={0} step="0.01" value={loyaltyValue} disabled={!canManage || !p.loyalty_enabled} onChange={(e) => setLoyaltyValue(e.target.value)} /></Field>
              </div>
              <div className="mt-4"><InfoNote>Points are recorded in the loyalty ledger with the invoice reference. Staff with the customers.manage permission can add or deduct points manually from the customer profile. No marketing messages are sent by this build.</InfoNote></div>
              {canManage && <div className="mt-5 flex justify-end"><Button loading={busy === "profile"} onClick={saveProfile} icon={<Save className="h-4 w-4" />}>Save loyalty settings</Button></div>}
            </SectionCard>
          )}

          {tab === "plan" && (
            <div className="space-y-4">
              <SectionCard title="Current subscription" subtitle="Subscription records exist in the database; billing is not connected to a live payment provider in this build." bodyClassName="p-4 sm:p-5">
                {subscription ? (
                  <div className="grid gap-3 sm:grid-cols-4">
                    {[
                      { l: "Plan", v: subscription.plan_name, icon: Crown },
                      { l: "Status", v: humanize(subscription.status), icon: ShieldAlert },
                      { l: "Price", v: subscription.price_paise ? `${inr(subscription.price_paise)} / month` : "Free", icon: CreditCard },
                      { l: "Renews", v: subscription.renews_at ? fmtDate(subscription.renews_at) : "-", icon: Building2 },
                    ].map((x) => (
                      <div key={x.l} className="rounded-[10px] border border-line bg-canvas p-3.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted"><x.icon className="h-3.5 w-3.5" /> {x.l}</p>
                        <p className="mt-1 text-base font-semibold text-ink-900">{x.v}</p>
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-muted">No subscription record found for this organisation.</p>}
                <div className="mt-3"><InfoNote>Plan limits shown are informational. Upgrades, downgrades and payments are not processed in this build - there is no billing provider connected.</InfoNote></div>
              </SectionCard>
              <div className="grid gap-4 lg:grid-cols-3">
                {plans.map((pl) => {
                  const current = subscription?.plan_code === pl.code;
                  return (
                    <Card key={pl.id} className={cx("flex flex-col p-5", current && "ring-2 ring-brand-500/40")}>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-semibold text-ink-900">{pl.name}</h3>
                        {current && <Badge tone="teal">Current plan</Badge>}
                      </div>
                      <p className="mt-1 text-2xl font-bold tracking-tight text-ink-900">{pl.price_paise ? `${inr(pl.price_paise)}` : "Free"} <span className="text-xs font-normal text-muted">{pl.price_paise ? "/ month" : ""}</span></p>
                      <ul className="mt-3 flex-1 space-y-1.5 text-xs text-ink-600">
                        <li>Up to {pl.max_branches} branch{pl.max_branches === 1 ? "" : "es"}</li>
                        <li>Up to {pl.max_employees} employee logins</li>
                        {Object.entries(pl.features ?? {}).filter(([, v]) => v).map(([k, v]) => (
                          <li key={k}>{PLAN_FEATURE_LABEL[k] ?? k}{k === "reports" ? ` (${v})` : ""}</li>
                        ))}
                      </ul>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "account" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title="Your account" subtitle="Signed-in user" bodyClassName="p-4 sm:p-5 space-y-2.5">
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Name</span><span className="font-medium text-ink-900">{me?.user.name}</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Email</span><span className="font-medium text-ink-900">{me?.user.email}</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Role</span><span className="font-medium text-ink-900">{me?.role?.name ?? "-"} {me?.role?.scope === "tenant" ? "(company-wide)" : "(branch)"}</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Organisation</span><span className="font-medium text-ink-900">{me?.tenant?.trade_name ?? me?.tenant?.name ?? "-"}</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Brand</span><span className="text-right font-medium text-ink-900">{BRAND.name} · {BRAND.tagline}</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Legal entity</span><span className="text-right font-medium text-ink-900">{BRAND.legalName || "Not configured (set VITE_LEGAL_NAME)"}</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Trademark</span><span className="text-right font-medium text-ink-900">No registration claimed</span></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-muted">Session</span><span className="font-medium text-ink-900">HttpOnly cookie · Argon2id passwords</span></div>
              </SectionCard>
              <SectionCard title="Change password" subtitle="Other sessions for your account are signed out after a change" bodyClassName="p-4 sm:p-5 space-y-3">
                <Field label="Current password"><Input type="password" autoComplete="current-password" value={pwForm.current} onChange={(e) => setPwForm((f) => ({ ...f, current: e.target.value }))} /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="New password" hint="8+ characters, letter + number"><Input type="password" autoComplete="new-password" value={pwForm.next} onChange={(e) => setPwForm((f) => ({ ...f, next: e.target.value }))} /></Field>
                  <Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={pwForm.confirm} onChange={(e) => setPwForm((f) => ({ ...f, confirm: e.target.value }))} /></Field>
                </div>
                <Button loading={busy === "pw"} onClick={changePassword} icon={<KeyRound className="h-4 w-4" />}>Update password</Button>
              </SectionCard>
            </div>
          )}

          {tab === "demo" && org.demoResetEnabled && me?.isPlatformAdmin && (
            <SectionCard title="Demo data" subtitle={`Signed in on the sample organisation “${me?.tenant?.name ?? "Demo Restaurant"}”`} bodyClassName="p-4 sm:p-5 space-y-4">
              <div className="flex items-start gap-3 rounded-[10px] border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">All records in this organisation are sample data.</p>
                  <p className="mt-1">Demo accounts are listed on the sign-in page only while demo mode is on (<code className="font-mono">DEMO_MODE</code>). Waiters use <strong>{BRAND.goName}</strong>; kitchen staff use the Kitchen display. The guided workflow is on the dashboard.</p>
                </div>
              </div>
              {canManage ? (
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="danger" onClick={() => setResetOpen(true)} icon={<RotateCcw className="h-4 w-4" />}>Reset demo data</Button>
                  <span className="text-[11px] text-muted">Deletes every organisation and re-creates the sample restaurant, staff, menu and 14 days of history. You will be signed out.</span>
                </div>
              ) : <InfoNote>Only owners and company administrators can reset demo data.</InfoNote>}
            </SectionCard>
          )}
        </>
      )}

      {/* Tax modal */}
      <Modal
        open={taxModal.open}
        onClose={() => setTaxModal({ open: false, editing: null })}
        title={taxModal.editing ? `Edit ${taxModal.editing.name}` : "Add tax rate"}
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setTaxModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "tax"} onClick={saveTax}>{taxModal.editing ? "Save" : "Add tax rate"}</Button></>}
      >
        <div className="space-y-3">
          <Field label="Tax name" required hint="Shown on invoices and GST summaries, e.g. “GST 5%”."><Input value={taxForm.name} onChange={(e) => setTaxForm((f) => ({ ...f, name: e.target.value }))} placeholder="GST 5%" /></Field>
          <Field label="Rate (%)" required><Input type="number" min={0} max={50} step="0.01" value={taxForm.ratePct} onChange={(e) => setTaxForm((f) => ({ ...f, ratePct: e.target.value }))} placeholder="5" /></Field>
          <Toggle checked={taxForm.isDefault} onChange={(v) => setTaxForm((f) => ({ ...f, isDefault: v }))} label="Default rate for new products" />
          {taxModal.editing && <Toggle checked={taxForm.isActive} onChange={(v) => setTaxForm((f) => ({ ...f, isActive: v }))} label="Active (available on new products)" />}
        </div>
      </Modal>

      {/* Reset demo confirm */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset demo data?"
        subtitle="Every organisation, user, order, invoice and payment in this database is deleted and replaced with freshly seeded sample data."
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button><Button variant="danger" loading={busy === "reset"} onClick={resetDemo}>Reset everything</Button></>}
      >
        <InfoNote tone="warning">This cannot be undone. Do not use this button on a database that contains real restaurant data.</InfoNote>
      </Modal>
    </div>
  );
}
