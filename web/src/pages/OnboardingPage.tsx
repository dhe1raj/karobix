import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Check, Headset, MapPin, Percent, Rocket, Store, UserRound } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { BRAND } from "../config";
import { Brand } from "../components/Brand";
import { Button, Card, Field, InfoNote, Input, Select, Toggle, cx } from "../components/ui";

const STATES: [string, string][] = [
  ["Telangana", "36"], ["Andhra Pradesh", "37"], ["Karnataka", "29"], ["Tamil Nadu", "33"], ["Maharashtra", "27"], ["Delhi", "07"], ["Kerala", "32"],
  ["West Bengal", "19"], ["Gujarat", "24"], ["Rajasthan", "08"], ["Uttar Pradesh", "09"], ["Madhya Pradesh", "23"], ["Punjab", "03"], ["Haryana", "06"],
  ["Odisha", "21"], ["Bihar", "10"], ["Goa", "30"], ["Assam", "18"], ["Jharkhand", "20"], ["Chhattisgarh", "22"], ["Uttarakhand", "05"], ["Himachal Pradesh", "02"],
  ["Jammu & Kashmir", "01"], ["Chandigarh", "04"], ["Puducherry", "34"],
];
const CATEGORIES = [
  ["restaurant", "Restaurant (full service)"], ["qsr", "Quick service restaurant"], ["cafe", "Café"], ["bakery", "Bakery"], ["cloud_kitchen", "Cloud kitchen"],
  ["bar_kitchen", "Bar & kitchen"], ["food_court", "Food court"], ["other", "Other"],
];
const STEPS = [
  { id: 1, title: "Business profile", icon: Building2 },
  { id: 2, title: "Location & tax", icon: Percent },
  { id: 3, title: "First branch", icon: Store },
];

export default function OnboardingPage() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"choose" | "self" | "assist">("choose");
  const [myRequest, setMyRequest] = useState<any>(null);
  const [requestChecked, setRequestChecked] = useState(false);
  const [rqBusy, setRqBusy] = useState(false);
  const [rqError, setRqError] = useState<string | null>(null);
  const [rq, setRq] = useState({ businessName: "", contactName: "", contactEmail: "", contactPhone: "", city: "", category: "restaurant", preferredTime: "", notes: "" });
  const [rqInit, setRqInit] = useState(false);
  const [f, setF] = useState({
    businessName: "", legalName: "", category: "restaurant", gstin: "", phone: "", email: "",
    addressLine1: "", city: "", state: "Telangana", stateCode: "36", pincode: "",
    taxRatePct: "5", serviceChargeEnabled: false, serviceChargePct: "5", loyaltyEnabled: true,
    branchName: "", branchCity: "", branchCode: "", openTime: "10:00", closeTime: "23:00", invoicePrefix: "INV",
  });
  const upd = (k: keyof typeof f, v: any) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (me?.tenant) navigate("/dashboard", { replace: true });
  }, [me, navigate]);

  useEffect(() => {
    get("/api/onboarding-requests/mine")
      .then((res) => {
        if (res.request && !["CANCELLED", "LAUNCHED"].includes(res.request.status)) setMyRequest(res.request);
      })
      .catch(() => {})
      .finally(() => setRequestChecked(true));
  }, []);

  useEffect(() => {
    if (!me || rqInit) return;
    setRq((p) => ({ ...p, contactName: me.user?.name ?? "", contactEmail: me.user?.email ?? "" }));
    setRqInit(true);
  }, [me, rqInit]);

  const submitRequest = async () => {
    if (rq.businessName.trim().length < 2) return setRqError("Enter your business name.");
    if (!/^\S+@\S+\.\S+$/.test(rq.contactEmail.trim())) return setRqError("Enter a valid contact email.");
    setRqError(null);
    setRqBusy(true);
    try {
      await post("/api/onboarding-requests", { ...rq, businessName: rq.businessName.trim(), contactEmail: rq.contactEmail.trim() });
      toast.success("Request sent. A KAROBIX implementation specialist will be assigned to you.");
      navigate("/onboarding-tracker");
    } catch (e) {
      setRqError(errorMessage(e));
    } finally {
      setRqBusy(false);
    }
  };

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (f.businessName.trim().length < 2) return "Enter your business name.";
      if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return "Enter a valid business email.";
      if (f.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(f.gstin.toUpperCase())) return "GSTIN should be 15 characters, e.g. 36AABCD1234F1Z5.";
    }
    if (s === 2) {
      if (f.addressLine1.trim().length < 3) return "Enter your street address.";
      if (f.city.trim().length < 2) return "Enter your city.";
      if (!/^[1-9][0-9]{5}$/.test(f.pincode)) return "Enter a valid 6-digit PIN code.";
    }
    if (s === 3) {
      if (f.branchName.trim().length < 2) return "Enter a name for your first branch.";
    }
    return null;
  };

  const next = () => {
    const err = validateStep(step);
    if (err) return setError(err);
    setError(null);
    setStep((s) => Math.min(3, s + 1));
  };

  const submit = async () => {
    for (const s of [1, 2, 3]) {
      const err = validateStep(s);
      if (err) { setStep(s); return setError(err); }
    }
    setError(null);
    setBusy(true);
    try {
      await post("/api/onboarding", {
        businessName: f.businessName.trim(), legalName: f.legalName.trim() || f.businessName.trim(), category: f.category, gstin: f.gstin.trim() || undefined,
        phone: f.phone.trim() || undefined, email: f.email.trim() || undefined, addressLine1: f.addressLine1.trim(), city: f.city.trim(), state: f.state, stateCode: f.stateCode, pincode: f.pincode.trim(),
        currency: "INR", timezone: "Asia/Kolkata", taxRateBps: Math.round(Number(f.taxRatePct) * 100),
        serviceChargeEnabled: f.serviceChargeEnabled, serviceChargeBps: f.serviceChargeEnabled ? Math.round(Number(f.serviceChargePct) * 100) : 0,
        loyaltyEnabled: f.loyaltyEnabled, branchName: f.branchName.trim(), branchCity: f.branchCity.trim() || f.city.trim(), branchCode: f.branchCode.trim() || undefined,
        openTime: f.openTime, closeTime: f.closeTime, invoicePrefix: f.invoicePrefix.trim() || "INV",
      });
      await refresh();
      toast.success("Your workspace is ready. Welcome to " + BRAND.name + "!");
      navigate("/dashboard", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Brand subtitle="Business setup" />
          <button
            onClick={async () => { await post("/api/auth/logout").catch(() => {}); await refresh(); navigate("/login"); }}
            className="text-xs font-medium text-muted hover:text-ink-800"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <p className="text-xs font-semibold text-brand-700">Welcome{me?.user?.name ? `, ${me.user.name.split(" ")[0]}` : ""}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-900">Set up your business in three short steps</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted">
            This creates your organisation, default tax settings and first branch. Indian defaults are pre-filled: INR (₹), Asia/Kolkata, GST. You can change everything later in Settings.
          </p>
        </div>

        {requestChecked && myRequest && (
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-brand-700">White-glove setup in progress</p>
                <h2 className="mt-1 text-lg font-bold text-ink-900">{myRequest.business_name}</h2>
                <p className="mt-1 max-w-xl text-sm text-muted">You asked KAROBIX to set up everything for you. Track progress, authorise your specialist and see the 18-point launch checklist in your onboarding tracker.</p>
              </div>
              <Link to="/onboarding-tracker"><Button icon={<Rocket className="h-4 w-4" />}>Open onboarding tracker</Button></Link>
            </div>
          </Card>
        )}

        {requestChecked && !myRequest && mode === "choose" && (
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-brand-100 text-brand-700"><UserRound className="h-5 w-5" /></span>
              <h2 className="mt-4 text-lg font-bold text-ink-900">Set up myself</h2>
              <p className="mt-1.5 flex-1 text-sm text-muted">Three short steps: business profile, location and tax, first branch. You can import your menu and staff right after.</p>
              <Button className="mt-4" onClick={() => setMode("self")}>Set up myself</Button>
            </Card>
            <Card className="flex flex-col border-brand-200 bg-brand-50/40 p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-ink-900 text-white"><Headset className="h-5 w-5" /></span>
              <h2 className="mt-4 text-lg font-bold text-ink-900">Let KAROBIX set up everything for me</h2>
              <p className="mt-1.5 flex-1 text-sm text-muted">A KAROBIX Implementation Specialist sets up your menu, staff, stock, suppliers and devices with you. You authorise access, choose its scope and can revoke it at any time.</p>
              <Button className="mt-4" onClick={() => setMode("assist")} icon={<Rocket className="h-4 w-4" />}>Request white-glove setup</Button>
            </Card>
          </div>
        )}

        {requestChecked && !myRequest && mode === "assist" && (
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink-900">Request white-glove setup</h2>
                <p className="mt-1 text-xs text-muted">Tell us about your business. A specialist is assigned to your request. You stay in control: nothing is accessed until you authorise it.</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setMode("choose")}>Back</Button>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Business / restaurant name" required><Input value={rq.businessName} onChange={(e) => setRq((p) => ({ ...p, businessName: e.target.value }))} placeholder="e.g. Spice Route Kitchen" /></Field>
              <Field label="Category"><Select value={rq.category} onChange={(e) => setRq((p) => ({ ...p, category: e.target.value }))}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
              <Field label="Contact name" required><Input value={rq.contactName} onChange={(e) => setRq((p) => ({ ...p, contactName: e.target.value }))} /></Field>
              <Field label="Contact email" required><Input type="email" value={rq.contactEmail} onChange={(e) => setRq((p) => ({ ...p, contactEmail: e.target.value }))} /></Field>
              <Field label="Phone"><Input value={rq.contactPhone} onChange={(e) => setRq((p) => ({ ...p, contactPhone: e.target.value }))} placeholder="+91 40 xxxx xxxx" /></Field>
              <Field label="City"><Input value={rq.city} onChange={(e) => setRq((p) => ({ ...p, city: e.target.value }))} placeholder="Hyderabad" /></Field>
              <Field label="Best time to call"><Input value={rq.preferredTime} onChange={(e) => setRq((p) => ({ ...p, preferredTime: e.target.value }))} placeholder="e.g. Weekdays 3–6 pm" /></Field>
              <Field label="Anything we should know" className="sm:col-span-2"><Input value={rq.notes} onChange={(e) => setRq((p) => ({ ...p, notes: e.target.value }))} placeholder="Branches, number of staff, go-live date, menu size…" /></Field>
            </div>
            <InfoNote>
              What happens next: a KAROBIX Implementation Specialist claims your request. You then authorise access for a chosen number of days and choose whether they may see financial and employee data. Every session is visible in your tracker and you can revoke access at any time.
            </InfoNote>
            {rqError && <div className="mt-3"><InfoNote tone="warning">{rqError}</InfoNote></div>}
            <div className="mt-5 flex justify-end gap-2 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => setMode("choose")} disabled={rqBusy}>Back</Button>
              <Button onClick={submitRequest} loading={rqBusy} icon={<Rocket className="h-4 w-4" />}>Send request</Button>
            </div>
          </Card>
        )}

        {requestChecked && !myRequest && mode === "self" && (
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <ol className="space-y-2">
            {STEPS.map((s) => {
              const done = step > s.id;
              const active = step === s.id;
              return (
                <li key={s.id}>
                  <button onClick={() => s.id < step && setStep(s.id)} className={cx("flex w-full items-center gap-3 rounded-[10px] border px-3.5 py-3 text-left transition-colors", active ? "border-brand-200 bg-brand-50" : "border-line bg-white", done && "cursor-pointer hover:border-brand-200")}>
                    <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold", done ? "bg-brand-600 text-white" : active ? "bg-ink-900 text-white" : "bg-canvas text-muted")}>
                      {done ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
                    </span>
                    <span>
                      <span className="block text-[10px] font-semibold text-muted">Step {s.id}</span>
                      <span className={cx("block text-sm font-medium", active ? "text-brand-800" : "text-ink-700")}>{s.title}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="kb-panel/60 px-3.5 py-3 text-[11px] leading-relaxed text-muted">
              After setup you get default kitchen stations (Main Kitchen, Beverages, Desserts, Bakery), a main dining area and a billing counter device.
            </li>
          </ol>

          <Card className="p-5 sm:p-6">
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-ink-900">Business profile</h2>
                  <p className="text-xs text-muted">How your business appears on invoices and receipts.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Business / restaurant name" required><Input value={f.businessName} onChange={(e) => upd("businessName", e.target.value)} placeholder="e.g. Spice Route Kitchen" /></Field>
                  <Field label="Registered legal name" hint="Optional - defaults to the business name."><Input value={f.legalName} onChange={(e) => upd("legalName", e.target.value)} /></Field>
                  <Field label="Business category">
                    <Select value={f.category} onChange={(e) => upd("category", e.target.value)}>
                      {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </Select>
                  </Field>
                  <Field label="GSTIN" hint="Optional - 15 characters. Add it later if you are not registered yet."><Input value={f.gstin} onChange={(e) => upd("gstin", e.target.value.toUpperCase())} placeholder="36AABCD1234F1Z5" maxLength={15} /></Field>
                  <Field label="Business phone"><Input value={f.phone} onChange={(e) => upd("phone", e.target.value)} placeholder="+91 40 xxxx xxxx" /></Field>
                  <Field label="Business email"><Input type="email" value={f.email} onChange={(e) => upd("email", e.target.value)} placeholder="hello@restaurant.in" /></Field>
                </div>
                <InfoNote>Country is set to India, currency INR (₹) and timezone Asia/Kolkata. Tax rates below are defaults - confirm them with your accountant before production billing.</InfoNote>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-ink-900">Location & tax</h2>
                  <p className="text-xs text-muted">Your registered address and default billing settings.</p>
                </div>
                <Field label="Street address" required><Input value={f.addressLine1} onChange={(e) => upd("addressLine1", e.target.value)} placeholder="Shop no., building, street, area" /></Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="City" required><Input value={f.city} onChange={(e) => upd("city", e.target.value)} placeholder="Hyderabad" /></Field>
                  <Field label="State / UT">
                    <Select value={f.state} onChange={(e) => { const pair = STATES.find((s) => s[0] === e.target.value); upd("state", e.target.value); if (pair) upd("stateCode", pair[1]); }}>
                      {STATES.map(([name, code]) => <option key={code} value={name}>{name} ({code})</option>)}
                    </Select>
                  </Field>
                  <Field label="PIN code" required><Input value={f.pincode} onChange={(e) => upd("pincode", e.target.value.replace(/[^0-9]/g, "").slice(0, 6))} placeholder="500001" inputMode="numeric" /></Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Default GST rate on menu items" hint="Applied to new products. Add more slabs (e.g. 0%, 12%, 18%) later in Settings.">
                    <Select value={f.taxRatePct} onChange={(e) => upd("taxRatePct", e.target.value)}>
                      <option value="0">0% - GST exempt</option>
                      <option value="5">5% - GST</option>
                      <option value="12">12% - GST</option>
                      <option value="18">18% - GST</option>
                    </Select>
                  </Field>
                  <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                    <Toggle checked={f.serviceChargeEnabled} onChange={(v) => upd("serviceChargeEnabled", v)} label="Apply service charge" hint="Added to dine-in bills as a separate line." />
                    {f.serviceChargeEnabled && (
                      <div className="mt-3 flex items-center gap-2">
                        <Input type="number" min={0} max={20} step={0.5} value={f.serviceChargePct} onChange={(e) => upd("serviceChargePct", e.target.value)} className="h-9 w-24" />
                        <span className="text-xs text-muted">% of taxable value</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="rounded-[10px] border border-line bg-canvas p-3.5">
                  <Toggle checked={f.loyaltyEnabled} onChange={(v) => upd("loyaltyEnabled", v)} label="Enable customer loyalty points" hint="Default: 5 points for every ₹100 spent; 1 point = ₹1. Configurable in Settings." />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-ink-900">First branch</h2>
                  <p className="text-xs text-muted">Your main outlet. Add more branches later from the Branches page.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Branch name" required><Input value={f.branchName} onChange={(e) => upd("branchName", e.target.value)} placeholder="e.g. Jubilee Hills - Main Branch" /></Field>
                  <Field label="Short branch code" hint="2–6 letters/digits, used on KOTs and device codes."><Input value={f.branchCode} onChange={(e) => upd("branchCode", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} placeholder="HYD" /></Field>
                  <Field label="Branch city"><Input value={f.branchCity} onChange={(e) => upd("branchCity", e.target.value)} placeholder={f.city || "Hyderabad"} /></Field>
                  <Field label="Invoice number prefix" hint="Invoices look like INV-0001, INV-0002 …"><Input value={f.invoicePrefix} onChange={(e) => upd("invoicePrefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} placeholder="INV" /></Field>
                  <Field label="Opening time"><Input type="time" value={f.openTime} onChange={(e) => upd("openTime", e.target.value)} /></Field>
                  <Field label="Closing time"><Input type="time" value={f.closeTime} onChange={(e) => upd("closeTime", e.target.value)} /></Field>
                </div>
                <InfoNote tone="success">
                  Ready to create <strong>{f.businessName || "your business"}</strong> with branch <strong>{f.branchName || "-"}</strong> in {f.city || "-"}, {f.state}. You will be the owner with access to every branch.
                </InfoNote>
              </div>
            )}

            {error && <div className="mt-4"><InfoNote tone="warning">{error}</InfoNote></div>}

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-4">
              <Button variant="ghost" onClick={() => setStep((s) => Math.max(1, s - 1))} disabled={step === 1 || busy}>Back</Button>
              {step < 3 ? (
                <Button onClick={next} icon={<MapPin className="h-4 w-4" />}>Continue</Button>
              ) : (
                <Button onClick={submit} loading={busy}>Create workspace</Button>
              )}
            </div>
          </Card>
        </div>
        )}
      </main>
    </div>
  );
}
