import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Building2, CheckCircle2, Copy, Mail, Plus, RefreshCw, Send, ShieldCheck } from "lucide-react";
import { errorMessage, get, patch, post } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InfoNote,
  Input,
  LoadingBlock,
  Modal,
  Select,
  TableWrap,
  Td,
  Textarea,
  Th,
  toneForStatus,
} from "../components/ui";

const EMPTY_FORM = {
  ownerName: "",
  ownerEmail: "",
  businessName: "",
  legalName: "",
  phone: "",
  gstin: "",
  addressLine1: "",
  city: "",
  state: "",
  stateCode: "",
  pincode: "",
  branchName: "Main Branch",
  branchCode: "",
  invoicePrefix: "INV",
  taxRatePct: "5",
  serviceChargeEnabled: false,
  serviceChargePct: "0",
  planCode: "starter",
  tableService: true,
  counterService: true,
  initialMenu: "",
  // Owner-preferred POS setup
  fulfilDineIn: true,
  fulfilTakeaway: true,
  fulfilDelivery: true,
  kitchenProcess: "SINGLE",
  billCreator: "CASHIER",
  paymentCollector: "COUNTER",
  waiterHandsBill: true,
  payAtTable: false,
  dedicatedCashier: true,
  dedicatedManager: true,
  staffModel: "FLEXIBLE",
  printerWidth: "80",
  printerConnection: "BROWSER",
  customerReceipt: true,
  kitchenTicket: true,
  kitchenPrinters: "1",
  posNotes: "",
};

const SUMMARY_BILLER: Record<string, string> = { OWNER_MANAGER: "Owner or manager", CASHIER: "Cashier / counter operator", ANY_STAFF: "Any trained staff" };
const SUMMARY_COLLECTOR: Record<string, string> = { COUNTER: "At the counter", WAITER: "Waiter at the table", OWNER_MANAGER: "Owner or manager" };
const SUMMARY_CONNECTION: Record<string, string> = { BROWSER: "Browser print (OS driver)", USB: "USB (bridge needed for direct ESC/POS)", BLUETOOTH: "Bluetooth (bridge needed for direct ESC/POS)", LAN: "LAN / Wi-Fi (bridge needed for direct ESC/POS)" };

const MODE_LABEL: Record<string, string> = { TABLE: "Table service", COUNTER: "Counter / walk-up" };

function inviteLabel(status: string | null | undefined, activated: boolean): string {
  if (activated) return "Activated";
  if (!status) return "Not sent";
  if (status === "PENDING") return "Awaiting owner";
  if (status === "ACCEPTED") return "Accepted";
  if (status === "EXPIRED") return "Expired";
  if (status === "REVOKED") return "Revoked";
  return String(status);
}

function inviteTone(status: string | null | undefined, activated: boolean): "green" | "amber" | "slate" | "red" {
  if (activated || status === "ACCEPTED") return "green";
  if (status === "PENDING") return "amber";
  if (status === "REVOKED") return "red";
  return "slate";
}

export default function PlatformProvisioning() {
  const [tenants, setTenants] = useState<any[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [diagnostics, setDiagnostics] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // ---- Test email ----
  const [testOpen, setTestOpen] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [testBusy, setTestBusy] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ to: string; configured: boolean; sent: boolean; error?: string } | null>(null);

  const openTestEmail = () => {
    setTestTo("");
    setTestError(null);
    setTestResult(null);
    setTestOpen(true);
  };

  const sendTestEmail = async (event?: FormEvent) => {
    event?.preventDefault();
    setTestError(null);
    setTestResult(null);
    const to = testTo.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setTestError("Enter a valid recipient email address.");
      return;
    }
    setTestBusy(true);
    try {
      const res = await post("/api/platform/test-email", { to });
      setTestResult({ to: res.to ?? to, configured: !!res.configured, sent: !!res.sent, error: res.error });
    } catch (e) {
      setTestError(errorMessage(e));
    } finally {
      setTestBusy(false);
    }
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await get("/api/platform/tenants");
      setTenants(res.tenants ?? []);
      setEmailConfigured(!!res.emailConfigured);
      try {
        const diag = await get("/api/platform/diagnostics");
        setDiagnostics(diag.diagnostics ?? null);
      } catch {
        setDiagnostics(null);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ---- Provision restaurant ----
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [copied, setCopied] = useState(false);

  const upd = (key: keyof typeof EMPTY_FORM, value: any) => setForm((f) => ({ ...f, [key]: value }));

  const openForm = () => {
    setForm({ ...EMPTY_FORM });
    setFormError(null);
    setFormOpen(true);
  };

  const submitProvision = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const modes: string[] = [];
    if (form.tableService) modes.push("TABLE");
    if (form.counterService) modes.push("COUNTER");
    if (!form.ownerName.trim() || !/^\S+@\S+\.\S+$/.test(form.ownerEmail.trim())) return setFormError("Enter the owner's full name and a valid email address.");
    if (!form.businessName.trim() || !form.addressLine1.trim() || !form.city.trim() || !form.state.trim() || !form.pincode.trim()) {
      return setFormError("Enter the restaurant name and full address.");
    }
    if (!form.branchName.trim()) return setFormError("Enter the first branch name.");
    if (!modes.length) return setFormError("Choose at least one service mode: table service or counter service.");
    const fulfilment: string[] = [];
    if (form.fulfilDineIn) fulfilment.push("DINE_IN");
    if (form.fulfilTakeaway) fulfilment.push("TAKEAWAY");
    if (form.fulfilDelivery) fulfilment.push("DELIVERY");
    if (!fulfilment.length) return setFormError("Choose at least one fulfilment type: dine-in, takeaway or delivery.");
    const orderChannels = [form.tableService ? "WAITER" : null, form.counterService ? "COUNTER" : null].filter(Boolean);
    const posPreferences = {
      version: 1,
      orderChannels,
      fulfilment,
      kitchenProcess: form.kitchenProcess,
      billing: { billCreator: form.billCreator, paymentCollector: form.paymentCollector, waiterHandsBill: form.waiterHandsBill, payAtTable: form.payAtTable },
      staff: { dedicatedCashier: form.dedicatedCashier, dedicatedManager: form.dedicatedManager, staffModel: form.staffModel },
      printer: { width: Number(form.printerWidth) === 58 ? 58 : 80, connection: form.printerConnection, customerReceipt: form.customerReceipt, kitchenTicket: form.kitchenTicket, kitchenPrinters: Math.max(1, Math.min(6, Number(form.kitchenPrinters) || 1)) },
      notes: form.posNotes.trim(),
    };
    setFormBusy(true);
    try {
      const res = await post("/api/platform/tenants", {
        ownerName: form.ownerName.trim(),
        ownerEmail: form.ownerEmail.trim(),
        businessName: form.businessName.trim(),
        legalName: form.legalName.trim() || undefined,
        phone: form.phone.trim() || undefined,
        gstin: form.gstin.trim().toUpperCase() || undefined,
        addressLine1: form.addressLine1.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        stateCode: form.stateCode.trim() || undefined,
        pincode: form.pincode.trim(),
        branchName: form.branchName.trim(),
        branchCode: form.branchCode.trim().toUpperCase() || undefined,
        invoicePrefix: form.invoicePrefix.trim().toUpperCase() || undefined,
        taxRateBps: Math.round(Number(form.taxRatePct || 0) * 100),
        serviceChargeEnabled: form.serviceChargeEnabled,
        serviceChargeBps: Math.round(Number(form.serviceChargePct || 0) * 100),
        serviceModes: modes,
        planCode: form.planCode,
        initialMenu: form.initialMenu,
        posPreferences,
      });
      setFormOpen(false);
      setCopied(false);
      setResult(res);
      await load();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setFormBusy(false);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed. Select the link and copy it manually.");
    }
  };

  // ---- Tenant actions ----
  const act = async (key: string, fn: () => Promise<any>) => {
    setBusy(key);
    setError(null);
    try {
      const res = await fn();
      await load();
      return res;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const resend = async (tenant: any) => {
    const res = await act(`resend-${tenant.id}`, () => post(`/api/platform/tenants/${tenant.id}/invitations/resend`));
    if (res?.invitation) {
      setCopied(false);
      setResult({ businessName: tenant.name, ownerName: tenant.owner_email, ownerEmail: tenant.owner_email, invitation: res.invitation, resent: true });
    }
  };
  const revoke = (tenant: any) => {
    if (!window.confirm(`Revoke the pending owner invitation for ${tenant.name}? The existing link will stop working.`)) return;
    act(`revoke-${tenant.id}`, () => post(`/api/platform/tenants/${tenant.id}/invitations/revoke`));
  };
  const setStatus = (tenant: any, status: "active" | "suspended" | "trial") => {
    if (status === "suspended" && !window.confirm(`Suspend ${tenant.name}? Staff are signed out at once and cannot use the workspace until you reactivate it.`)) return;
    act(`status-${tenant.id}`, () => post(`/api/platform/tenants/${tenant.id}/status`, { status }));
  };
  const completeOnboarding = (tenant: any) => {
    if (!window.confirm(`Mark onboarding complete for ${tenant.name}? The workspace becomes active for normal operations.`)) return;
    act(`complete-${tenant.id}`, () => post(`/api/platform/tenants/${tenant.id}/complete-onboarding`));
  };

  // ---- Service modes modal ----
  const [modesTenant, setModesTenant] = useState<any | null>(null);
  const [modes, setModes] = useState<string[]>(["TABLE", "COUNTER"]);
  const saveModes = async () => {
    if (!modesTenant) return;
    if (!modes.length) {
      setError("Keep at least one service mode enabled.");
      return;
    }
    const ok = await act(`modes-${modesTenant.id}`, () => patch(`/api/platform/tenants/${modesTenant.id}/settings`, { serviceModes: modes }));
    if (ok) setModesTenant(null);
  };

  // ---- Add branch modal ----
  const [branchTenant, setBranchTenant] = useState<any | null>(null);
  const [branchForm, setBranchForm] = useState({ name: "", city: "", code: "" });
  const saveBranch = async () => {
    if (!branchTenant) return;
    if (branchForm.name.trim().length < 2) {
      setError("Enter a branch name.");
      return;
    }
    const ok = await act(`branch-${branchTenant.id}`, () =>
      post(`/api/platform/tenants/${branchTenant.id}/branches`, {
        name: branchForm.name.trim(),
        city: branchForm.city.trim() || undefined,
        code: branchForm.code.trim().toUpperCase() || undefined,
      }),
    );
    if (ok) setBranchTenant(null);
  };

  return (
    <div className="space-y-5">
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">Restaurant onboarding</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Create each restaurant workspace here, configure its first branch, tax and service modes, and invite the owner.
            The owner activates the workspace from the secure invitation email. There is no public sign-up.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={emailConfigured ? "green" : "amber"}>
            <Mail className="h-3 w-3" /> {emailConfigured ? "Email delivery configured" : "Email delivery not configured"}
          </Badge>
          <Button variant="secondary" size="sm" icon={<Send className="h-3.5 w-3.5" />} onClick={openTestEmail}>Test email</Button>
          <Button variant="secondary" size="sm" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={load} loading={loading}>Refresh</Button>
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openForm}>Provision restaurant</Button>
        </div>
      </div>

      {!emailConfigured && (
        <InfoNote tone="warning">
          Invitation emails cannot be sent until SMTP is configured on the server (<code className="font-mono">SMTP_HOST</code>, <code className="font-mono">SMTP_PORT</code>, <code className="font-mono">SMTP_USER</code>, <code className="font-mono">SMTP_PASS</code>, <code className="font-mono">MAIL_FROM</code>).
          The workspace and invitation are still created. Copy the secure link and share it privately with the owner. KAROBIX does not claim an email was delivered when SMTP is missing.
        </InfoNote>
      )}

      <Card>
        {loading && tenants.length === 0 && <LoadingBlock label="Loading restaurants…" />}
        {!loading && tenants.length === 0 && (
          <EmptyState icon={<Building2 className="h-5 w-5" />} title="No restaurants provisioned yet" description="Use “Provision restaurant” to create the first customer workspace and invite its owner." />
        )}
        {tenants.length > 0 && (
          <TableWrap>
            <thead className="bg-canvas">
              <tr>
                <Th>Restaurant</Th>
                <Th>Owner</Th>
                <Th>Status</Th>
                <Th>Service modes</Th>
                <Th>Branches</Th>
                <Th>Owner invitation</Th>
                <Th>Onboarding</Th>
                <Th><span className="sr-only">Actions</span></Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tenants.map((t) => (
                <tr key={t.id} className="align-top hover:bg-brand-50/40">
                  <Td>
                    <div className="font-semibold text-ink-900">{t.name} {t.is_demo ? <Badge tone="amber" className="ml-1">Demo</Badge> : null}</div>
                    <div className="text-[11px] text-muted">{t.city ?? t.slug}{t.gstin ? ` · GSTIN ${t.gstin}` : ""}</div>
                  </Td>
                  <Td>
                    <div className="text-xs text-ink-800">{t.owner_email ?? "-"}</div>
                    <div className="text-[11px] text-muted">{t.employees} employees</div>
                  </Td>
                  <Td><Badge tone={toneForStatus(t.status)}>{t.status === "trial" ? "Onboarding" : t.status}</Badge></Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {(t.serviceModes ?? []).map((m: string) => <Badge key={m} tone="slate">{MODE_LABEL[m] ?? m}</Badge>)}
                    </div>
                  </Td>
                  <Td className="tabular-nums">{t.branches}</Td>
                  <Td>
                    <Badge tone={inviteTone(t.owner_invite_status, t.owner_activated)}>{inviteLabel(t.owner_invite_status, t.owner_activated)}</Badge>
                    {!t.owner_activated && t.owner_invite_expires_at && t.owner_invite_status === "PENDING" && (
                      <div className="mt-1 text-[10px] text-muted">Expires {fmtDateTime(t.owner_invite_expires_at)}</div>
                    )}
                  </Td>
                  <Td>
                    {t.onboarding_complete ? <Badge tone="green">Complete</Badge> : <Badge tone="slate">In progress</Badge>}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {!t.owner_activated && (
                        <Button size="sm" variant="secondary" loading={busy === `resend-${t.id}`} onClick={() => resend(t)}>
                          {t.owner_invite_status === "PENDING" ? "Resend invite" : "Send invite"}
                        </Button>
                      )}
                      {t.owner_invite_status === "PENDING" && (
                        <Button size="sm" variant="ghost" loading={busy === `revoke-${t.id}`} onClick={() => revoke(t)}>Revoke</Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => { setModesTenant(t); setModes(t.serviceModes ?? ["TABLE", "COUNTER"]); }}>Service modes</Button>
                      <Button size="sm" variant="ghost" onClick={() => { setBranchTenant(t); setBranchForm({ name: "", city: t.city ?? "", code: "" }); }}>Add branch</Button>
                      {!t.onboarding_complete && (
                        <Button size="sm" variant="secondary" loading={busy === `complete-${t.id}`} onClick={() => completeOnboarding(t)}>Complete onboarding</Button>
                      )}
                      {t.status === "suspended" ? (
                        <Button size="sm" variant="secondary" loading={busy === `status-${t.id}`} onClick={() => setStatus(t, "active")}>Reactivate</Button>
                      ) : (
                        <Button size="sm" variant="ghost" loading={busy === `status-${t.id}`} onClick={() => setStatus(t, "suspended")}>Suspend</Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <p className="text-[11px] leading-relaxed text-muted">
        Every provisioning, invitation and status action is recorded in the platform audit trail. Invitation tokens are stored only as SHA-256 hashes, expire after 72 hours by default, work once, and are revoked when resent.
        Platform administrators cannot open a restaurant's operational pages - restaurant data stays isolated.
      </p>

      {/* Runtime identity diagnostics */}
      <Card>
        <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-sm font-semibold text-ink-900">
          <ShieldCheck className="h-4 w-4 text-muted" /> Runtime identity
        </div>
        {!diagnostics ? (
          <div className="p-5 text-xs text-muted">Runtime diagnostics are not available.</div>
        ) : (
          <dl className="grid gap-x-6 gap-y-3 p-5 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Runtime role</dt><dd className="mt-0.5 text-ink-900">{diagnostics.runtimeRole}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Identity guard</dt><dd className="mt-0.5">{diagnostics.configurationMatches ? <Badge tone="green">Matches assigned project</Badge> : <Badge tone="red">Mismatch</Badge>}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Database probe</dt><dd className="mt-0.5">{diagnostics.databaseProbe?.ok ? <Badge tone="green">Connected</Badge> : <Badge tone="red">Failed</Badge>}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Database project ref</dt><dd className="mt-0.5 break-all font-mono text-ink-800">{diagnostics.databaseProjectRef ?? "(local / not Supabase)"}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Storage project ref</dt><dd className="mt-0.5 break-all font-mono text-ink-800">{diagnostics.storageProjectRef ?? "(local / not Supabase)"}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Expected project ref</dt><dd className="mt-0.5 break-all font-mono text-ink-800">{diagnostics.expectedProjectRef ?? "(none for this runtime)"}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Database driver</dt><dd className="mt-0.5 text-ink-900">{diagnostics.databaseDriver}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Storage driver / bucket</dt><dd className="mt-0.5 text-ink-900">{diagnostics.storageDriver}{diagnostics.storageBucket ? ` · ${diagnostics.storageBucket}` : ""}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Demo mode / public demo</dt><dd className="mt-0.5 text-ink-900">{String(diagnostics.demoMode)} / {String(diagnostics.publicDemo)}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Site origin</dt><dd className="mt-0.5 break-all text-ink-900">{diagnostics.siteOrigin ?? "-"}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Mail delivery</dt><dd className="mt-0.5 text-ink-900">{diagnostics.mailConfigured ? "Configured" : "Not configured"}</dd></div>
            <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Checked</dt><dd className="mt-0.5 text-ink-900">{fmtDateTime(diagnostics.checkedAt)}</dd></div>
          </dl>
        )}
      </Card>

      {/* Provision form modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Provision a restaurant"
        subtitle="Creates the isolated workspace, first branch, tax defaults, service modes, optional starter menu and the owner invitation."
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button loading={formBusy} onClick={(e) => submitProvision(e)} icon={<Building2 className="h-4 w-4" />}>Create workspace &amp; invite owner</Button>
          </>
        }
      >
        <form onSubmit={submitProvision} className="space-y-4">
          {formError && <InfoNote tone="warning">{formError}</InfoNote>}
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Owner</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Owner full name" required><Input value={form.ownerName} onChange={(e) => upd("ownerName", e.target.value)} placeholder="e.g. Ananya Rao" autoComplete="off" /></Field>
              <Field label="Owner email" required hint="The secure invitation is sent to this address."><Input type="email" value={form.ownerEmail} onChange={(e) => upd("ownerEmail", e.target.value)} placeholder="owner@restaurant.in" autoComplete="off" /></Field>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Restaurant</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Business / trade name" required><Input value={form.businessName} onChange={(e) => upd("businessName", e.target.value)} placeholder="e.g. Coastal Spice" /></Field>
              <Field label="Legal name" hint="Optional - defaults to the business name."><Input value={form.legalName} onChange={(e) => upd("legalName", e.target.value)} /></Field>
              <Field label="Phone"><Input value={form.phone} onChange={(e) => upd("phone", e.target.value)} placeholder="+91 …" /></Field>
              <Field label="GSTIN" hint="Optional 15-character GST number."><Input value={form.gstin} onChange={(e) => upd("gstin", e.target.value.toUpperCase().slice(0, 15))} placeholder="36AABCD1234F1Z5" /></Field>
              <Field label="Address" required className="sm:col-span-2"><Input value={form.addressLine1} onChange={(e) => upd("addressLine1", e.target.value)} placeholder="Street, building" /></Field>
              <Field label="City" required><Input value={form.city} onChange={(e) => upd("city", e.target.value)} /></Field>
              <Field label="State" required><Input value={form.state} onChange={(e) => upd("state", e.target.value)} /></Field>
              <Field label="State code" hint="GST state code, e.g. 36."><Input value={form.stateCode} onChange={(e) => upd("stateCode", e.target.value.replace(/\D/g, "").slice(0, 2))} /></Field>
              <Field label="PIN code" required><Input value={form.pincode} onChange={(e) => upd("pincode", e.target.value)} /></Field>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Setup</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="First branch name" required><Input value={form.branchName} onChange={(e) => upd("branchName", e.target.value)} /></Field>
              <Field label="Branch code" hint="Short code used in invoice numbers, e.g. HYD."><Input value={form.branchCode} onChange={(e) => upd("branchCode", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} /></Field>
              <Field label="Invoice prefix"><Input value={form.invoicePrefix} onChange={(e) => upd("invoicePrefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))} /></Field>
              <Field label="Default GST rate (%)"><Input type="number" min={0} max={50} step="0.5" value={form.taxRatePct} onChange={(e) => upd("taxRatePct", e.target.value)} /></Field>
              <Field label="Plan">
                <Select value={form.planCode} onChange={(e) => upd("planCode", e.target.value)}>
                  <option value="starter">Starter</option>
                  <option value="growth">Growth</option>
                  <option value="pro">Pro</option>
                </Select>
              </Field>
              <Field label="Service charge (%)" hint="Optional; added to dine-in bills when enabled."><Input type="number" min={0} max={20} step="0.5" value={form.serviceChargePct} onChange={(e) => upd("serviceChargePct", e.target.value)} /></Field>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">A. How are orders taken? (order channels)</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-start gap-2 rounded-[10px] border border-line bg-canvas p-3 text-xs text-ink-700">
                <input type="checkbox" checked={form.tableService} onChange={(e) => upd("tableService", e.target.checked)} className="mt-0.5 h-4 w-4" />
                <span><strong className="block text-sm text-ink-900">Table service</strong>Waiters take orders at tables on KAROBIX Go.</span>
              </label>
              <label className="flex items-start gap-2 rounded-[10px] border border-line bg-canvas p-3 text-xs text-ink-700">
                <input type="checkbox" checked={form.counterService} onChange={(e) => upd("counterService", e.target.checked)} className="mt-0.5 h-4 w-4" />
                <span><strong className="block text-sm text-ink-900">Counter / walk-up</strong>Staff create walk-up or takeaway orders without a table.</span>
              </label>
            </div>
            <p className="mt-2 text-[11px] text-muted">Enable both for mixed service. Guest QR self-ordering is not available and is not offered.</p>
            <label className="mt-2 flex items-center gap-2 text-xs text-ink-700">
              <input type="checkbox" checked={form.serviceChargeEnabled} onChange={(e) => upd("serviceChargeEnabled", e.target.checked)} className="h-4 w-4" /> Apply service charge to dine-in bills
            </label>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">B. What type of service? (fulfilment)</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-sm text-ink-800"><input type="checkbox" checked={form.fulfilDineIn} onChange={(e) => upd("fulfilDineIn", e.target.checked)} className="h-4 w-4" /> Dine-in</label>
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-sm text-ink-800"><input type="checkbox" checked={form.fulfilTakeaway} onChange={(e) => upd("fulfilTakeaway", e.target.checked)} className="h-4 w-4" /> Takeaway / parcel</label>
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-sm text-ink-800"><input type="checkbox" checked={form.fulfilDelivery} onChange={(e) => upd("fulfilDelivery", e.target.checked)} className="h-4 w-4" /> Delivery</label>
            </div>
            <p className="mt-1.5 text-[11px] text-muted">Delivery records the order locally. No Swiggy, Zomato or other aggregator integration is implied.</p>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">C. Kitchen workflow</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kitchen process">
                <Select value={form.kitchenProcess} onChange={(e) => upd("kitchenProcess", e.target.value)}>
                  <option value="SINGLE">One kitchen</option>
                  <option value="STATIONS">Multiple kitchen stations (route by product station)</option>
                </Select>
              </Field>
              <div className="rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs text-ink-700">
                <p className="font-semibold text-ink-900">Kitchen display</p>
                <p className="mt-0.5">The kitchen board is always available to kitchen staff and refreshes every 3 seconds. Kitchen ticket printing is set in section F.</p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">D. Billing behaviour</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Who creates bills?">
                <Select value={form.billCreator} onChange={(e) => upd("billCreator", e.target.value)}>
                  <option value="OWNER_MANAGER">Owner or manager</option>
                  <option value="CASHIER">Cashier / counter operator</option>
                  <option value="ANY_STAFF">Any trained staff</option>
                </Select>
              </Field>
              <Field label="Who collects payment?">
                <Select value={form.paymentCollector} onChange={(e) => upd("paymentCollector", e.target.value)}>
                  <option value="COUNTER">At the counter</option>
                  <option value="WAITER">Waiter at the table</option>
                  <option value="OWNER_MANAGER">Owner or manager</option>
                </Select>
              </Field>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs text-ink-700"><input type="checkbox" checked={form.waiterHandsBill} onChange={(e) => upd("waiterHandsBill", e.target.checked)} className="h-4 w-4" /> Waiter hands the bill to another employee</label>
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs text-ink-700"><input type="checkbox" checked={form.payAtTable} onChange={(e) => upd("payAtTable", e.target.checked)} className="h-4 w-4" /> Payment collected at the table</label>
            </div>
            <p className="mt-1.5 text-[11px] text-muted">Billing is always server-enforced by permission. Assign Billing permissions in Team for the staff the owner chose; the counter operator can bill immediately when they have billing.create.</p>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">E. Staff responsibilities</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Staff model">
                <Select value={form.staffModel} onChange={(e) => upd("staffModel", e.target.value)}>
                  <option value="FLEXIBLE">Flexible team · one employee can do several duties</option>
                  <option value="SPECIALIST">Specialist roles · dedicated staff per area</option>
                </Select>
              </Field>
              <div className="flex flex-col justify-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5">
                <label className="flex items-center gap-2 text-xs text-ink-700"><input type="checkbox" checked={form.dedicatedCashier} onChange={(e) => upd("dedicatedCashier", e.target.checked)} className="h-4 w-4" /> Dedicated cashier (optional)</label>
                <label className="flex items-center gap-2 text-xs text-ink-700"><input type="checkbox" checked={form.dedicatedManager} onChange={(e) => upd("dedicatedManager", e.target.checked)} className="h-4 w-4" /> Dedicated manager (optional)</label>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-muted">Only invite staff the restaurant actually has. A single employee can hold combined duties if their role permissions allow it.</p>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">F. Thermal printer &amp; tickets</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Paper roll width">
                <div className="flex gap-2">
                  {([["58", "58mm"], ["80", "80mm"]] as const).map(([v, l]) => (
                    <button key={v} type="button" aria-pressed={form.printerWidth === v} onClick={() => upd("printerWidth", v)} className={`min-h-[44px] rounded-lg border px-4 text-sm font-semibold ${form.printerWidth === v ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white text-ink-700"}`}>{l}</button>
                  ))}
                </div>
              </Field>
              <Field label="Printer connection">
                <Select value={form.printerConnection} onChange={(e) => upd("printerConnection", e.target.value)}>
                  <option value="BROWSER">Standard browser print (OS driver)</option>
                  <option value="USB">USB thermal printer</option>
                  <option value="BLUETOOTH">Bluetooth thermal printer</option>
                  <option value="LAN">LAN / Wi-Fi thermal printer</option>
                </Select>
              </Field>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs text-ink-700"><input type="checkbox" checked={form.customerReceipt} onChange={(e) => upd("customerReceipt", e.target.checked)} className="h-4 w-4" /> Customer receipt</label>
              <label className="flex items-center gap-2 rounded-[10px] border border-line bg-canvas px-3 py-2.5 text-xs text-ink-700"><input type="checkbox" checked={form.kitchenTicket} onChange={(e) => upd("kitchenTicket", e.target.checked)} className="h-4 w-4" /> Kitchen order tickets (KOT)</label>
              <Field label="Kitchen printers / stations"><Input type="number" min={1} max={6} value={form.kitchenPrinters} onChange={(e) => upd("kitchenPrinters", e.target.value)} /></Field>
            </div>
            {form.printerConnection !== "BROWSER" && <p className="mt-1.5 text-[11px] font-medium text-amber-800">Direct USB / Bluetooth / LAN ESC/POS output needs a local print bridge that KAROBIX does not ship yet. Until then staff use browser print with the 58mm or 80mm preview. No silent direct printing is claimed.</p>}
            <Field label="Owner notes for the implementation team" className="mt-2"><Input value={form.posNotes} onChange={(e) => upd("posNotes", e.target.value)} maxLength={400} placeholder="e.g. One counter operator takes orders and bills; KOT to the kitchen printer" /></Field>
          </div>

          <div className="rounded-[10px] border border-brand-200 bg-brand-50 p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand-800"><CheckCircle2 className="h-4 w-4" /> G. Confirm the owner’s setup with the owner before creating</h3>
            <dl className="grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Order method</dt><dd className="text-right font-semibold text-ink-900">{[form.tableService ? "Waiter at tables" : null, form.counterService ? "Counter / walk-up" : null].filter(Boolean).join(" + ") || "None selected"}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Fulfilment</dt><dd className="text-right font-semibold text-ink-900">{[form.fulfilDineIn ? "Dine-in" : null, form.fulfilTakeaway ? "Takeaway" : null, form.fulfilDelivery ? "Delivery" : null].filter(Boolean).join(", ") || "None selected"}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Kitchen workflow</dt><dd className="text-right font-semibold text-ink-900">{form.kitchenProcess === "STATIONS" ? "Kitchen stations + kitchen display" : "One kitchen + kitchen display"}{form.kitchenTicket ? " + KOT" : ""}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Billing responsibility</dt><dd className="text-right font-semibold text-ink-900">{SUMMARY_BILLER[form.billCreator]} · {SUMMARY_COLLECTOR[form.paymentCollector]}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Staff roles</dt><dd className="text-right font-semibold text-ink-900">{form.staffModel === "FLEXIBLE" ? "Flexible team" : "Specialist roles"}{form.dedicatedCashier ? " · cashier" : " · no dedicated cashier"}{form.dedicatedManager ? " · manager" : " · no dedicated manager"}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Receipt printing</dt><dd className="text-right font-semibold text-ink-900">{form.customerReceipt ? `${form.printerWidth}mm receipt` : "No customer receipt"} · {SUMMARY_CONNECTION[form.printerConnection]}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Kitchen ticket printing</dt><dd className="text-right font-semibold text-ink-900">{form.kitchenTicket ? `${form.printerWidth}mm KOT · ${form.kitchenPrinters || 1} printer(s)` : "KOT printing off"}</dd></div>
              <div className="flex justify-between gap-2 border-b border-brand-100 pb-1.5"><dt className="text-muted">Tax configuration</dt><dd className="text-right font-semibold text-ink-900">Product GST {form.taxRatePct || "0"}% default · {form.serviceChargeEnabled ? `service charge ${form.serviceChargePct || "0"}%` : "no service charge"}</dd></div>
            </dl>
            <p className="mt-2 text-[11px] text-brand-900">QR ordering is not offered. Staff permissions for these duties are assigned in Team and enforced by the server.</p>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Initial menu (optional)</h3>
            <Field label="Menu lines" hint="One item per line: Category, Name, Price, Tax %, Veg. The header row is optional. Maximum 200 items. Leave empty to let the owner add the menu later.">
              <Textarea
                rows={4}
                value={form.initialMenu}
                onChange={(e) => upd("initialMenu", e.target.value)}
                placeholder={"Category,Name,Price,Tax %,Veg\nStarters,Paneer Tikka,280,5,yes\nBeverages,Masala Chai,40,5,yes"}
                className="font-mono text-xs"
              />
            </Field>
            <p className="mt-1.5 text-[11px] text-muted">Items are created in the new workspace before the owner is invited, so the restaurant can take orders from day one.</p>
          </div>
        </form>
      </Modal>

      {/* Invitation link result modal */}
      <Modal
        open={!!result}
        onClose={() => setResult(null)}
        title={result?.resent ? "Invitation resent" : "Restaurant provisioned"}
        subtitle={result ? `${result.businessName} · owner ${result.ownerEmail}` : undefined}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setResult(null)}>Done</Button>}
      >
        {result && (
          <div className="space-y-3">
            {result.invitation?.emailSent ? (
              <InfoNote tone="success">The invitation email was accepted for delivery to {result.ownerEmail}. The owner can activate the workspace from that email.</InfoNote>
            ) : (
              <InfoNote tone="warning">
                {result.invitation?.emailConfigured
                  ? "The invitation email could not be sent. Share this single-use link with the owner privately."
                  : "Email delivery is not configured on this server. Share this single-use link with the owner privately."}
              </InfoNote>
            )}
            {typeof result.menuItemsCreated === "number" && (
              <p className="text-xs text-muted">{result.menuItemsCreated > 0 ? `${result.menuItemsCreated} initial menu item(s) were added to the workspace.` : "No initial menu items were added. The owner can add or import the menu after activation."}</p>
            )}
            <Field label="Secure owner invitation link" hint={`Single-use link. Expires ${result.invitation?.expiresAt ? fmtDateTime(result.invitation.expiresAt) : "soon"}. This is shown only now.`}>
              <div className="flex gap-2">
                <Input readOnly value={result.invitation?.inviteUrl ?? ""} onFocus={(e) => e.currentTarget.select()} />
                <Button variant="secondary" onClick={() => copyText(result.invitation?.inviteUrl ?? "")} icon={copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}>{copied ? "Copied" : "Copy"}</Button>
              </div>
            </Field>
            <div className="flex flex-wrap gap-2">
              <a href={result.invitation?.inviteUrl ?? "#"} target="_blank" rel="noreferrer" className="inline-flex min-h-[38px] items-center rounded-[7px] border border-line bg-white px-3 text-xs font-semibold text-ink-900 hover:bg-canvas">Open invitation page</a>
              <span className="text-[11px] text-muted">The token is stored hashed. Resending creates a new link and revokes this one.</span>
            </div>
          </div>
        )}
      </Modal>

      {/* Service modes modal */}
      <Modal
        open={!!modesTenant}
        onClose={() => setModesTenant(null)}
        title={`Service modes · ${modesTenant?.name ?? ""}`}
        subtitle="Choose how this restaurant takes orders. At least one mode must stay on."
        size="md"
        footer={<><Button variant="secondary" onClick={() => setModesTenant(null)}>Cancel</Button><Button loading={busy === `modes-${modesTenant?.id}`} onClick={saveModes}>Save modes</Button></>}
      >
        <div className="space-y-2">
          <label className="flex items-start gap-2 rounded-[10px] border border-line bg-canvas p-3 text-xs text-ink-700">
            <input type="checkbox" checked={modes.includes("TABLE")} onChange={(e) => setModes((m) => e.target.checked ? [...new Set([...m, "TABLE"])] : m.filter((x) => x !== "TABLE"))} className="mt-0.5 h-4 w-4" />
            <span><strong className="block text-sm text-ink-900">Table service</strong>Waiters take orders at tables. Table orders are rejected when this is off.</span>
          </label>
          <label className="flex items-start gap-2 rounded-[10px] border border-line bg-canvas p-3 text-xs text-ink-700">
            <input type="checkbox" checked={modes.includes("COUNTER")} onChange={(e) => setModes((m) => e.target.checked ? [...new Set([...m, "COUNTER"])] : m.filter((x) => x !== "COUNTER"))} className="mt-0.5 h-4 w-4" />
            <span><strong className="block text-sm text-ink-900">Counter / walk-up</strong>Walk-up and takeaway orders without a table. Those orders are rejected when this is off.</span>
          </label>
          <InfoNote>Guest QR self-ordering is not available. It is not exposed as an option.</InfoNote>
        </div>
      </Modal>

      {/* Test email modal */}
      <Modal
        open={testOpen}
        onClose={() => setTestOpen(false)}
        title="Send a test email"
        subtitle="Checks the server's SMTP connection and sends one clearly labelled test message from the KAROBIX mailbox."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTestOpen(false)} disabled={testBusy}>Close</Button>
            <Button loading={testBusy} onClick={() => sendTestEmail()} icon={<Send className="h-4 w-4" />}>Send test email</Button>
          </>
        }
      >
        <form onSubmit={sendTestEmail} className="space-y-3">
          {!emailConfigured && (
            <InfoNote tone="warning">
              Email delivery is not configured on this server yet. A test will report that no email was sent. Add the SMTP variables in Hostinger, restart the app, then reload this page.
            </InfoNote>
          )}
          <Field label="Recipient email" required hint="Use a mailbox you control. Sending is limited to 5 tests per 10 minutes for each platform administrator.">
            <Input
              type="email"
              value={testTo}
              onChange={(e) => { setTestTo(e.target.value); setTestError(null); setTestResult(null); }}
              placeholder="you@example.com"
              autoComplete="off"
              disabled={testBusy}
            />
          </Field>
          {testError && <InfoNote tone="warning">{testError}</InfoNote>}
          {testResult && (
            testResult.sent ? (
              <InfoNote tone="success">
                The mail server accepted the test email for delivery to {testResult.to}. Check that inbox and the spam folder. Server acceptance does not guarantee inbox delivery.
              </InfoNote>
            ) : (
              <InfoNote tone="warning">
                {testResult.configured
                  ? `The test email was not sent${testResult.error ? `: ${testResult.error}` : "."}`
                  : "Email delivery is not configured on this server. No email was sent."}
              </InfoNote>
            )
          )}
          <p className="text-[11px] leading-relaxed text-muted">
            Every test send is recorded in the platform audit trail. The message contains no customer data or secrets.
          </p>
        </form>
      </Modal>

      {/* Add branch modal */}
      <Modal
        open={!!branchTenant}
        onClose={() => setBranchTenant(null)}
        title={`Add branch · ${branchTenant?.name ?? ""}`}
        subtitle="Create another outlet for this restaurant before or after handover."
        size="md"
        footer={<><Button variant="secondary" onClick={() => setBranchTenant(null)}>Cancel</Button><Button loading={busy === `branch-${branchTenant?.id}`} onClick={saveBranch}>Add branch</Button></>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Branch name" required className="sm:col-span-2"><Input value={branchForm.name} onChange={(e) => setBranchForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Secunderabad" /></Field>
          <Field label="City"><Input value={branchForm.city} onChange={(e) => setBranchForm((f) => ({ ...f, city: e.target.value }))} /></Field>
          <Field label="Branch code" hint="2-6 letters or digits."><Input value={branchForm.code} onChange={(e) => setBranchForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) }))} placeholder="e.g. SEC" /></Field>
        </div>
      </Modal>
    </div>
  );
}
