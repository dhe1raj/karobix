import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CreditCard, KeyRound, PlugZap, RefreshCw, ShieldAlert, Webhook, Zap } from "lucide-react";
import { errorMessage, get, put } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDateTime } from "../lib/format";
import {
  Badge, Button, Card, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SectionCard, Select, Toggle, cx,
} from "../components/ui";

const STATUS_META: Record<string, { label: string; tone: "slate" | "amber" | "red" | "green" }> = {
  DISABLED: { label: "Disabled", tone: "slate" },
  SANDBOX_ONLY: { label: "Sandbox only", tone: "amber" },
  LIVE_AWAITING_CERTIFICATION: { label: "Live mode — awaiting certification", tone: "red" },
};

export default function IntegrationsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState({ mode: "SANDBOX", enabled: false, keyId: "", keySecret: "", webhookSecret: "" });

  const canManage = can("integrations.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      setData(await get("/api/integrations/gateways"));
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openConfig = (g: any) => {
    setEditing(g);
    setForm({ mode: g.mode ?? "SANDBOX", enabled: !!g.enabled, keyId: g.keyId ?? "", keySecret: "", webhookSecret: "" });
  };

  const save = async () => {
    if (!editing) return;
    if (form.enabled && form.mode === "LIVE" && !form.keyId && !editing.keyId) return toast.warning("Enter the provider key ID before enabling live mode.");
    setBusy("save");
    try {
      const res = await put(`/api/integrations/gateways/${editing.provider}`, {
        mode: form.mode, enabled: form.enabled, keyId: form.keyId.trim() || null,
        keySecret: form.keySecret.trim() || undefined, webhookSecret: form.webhookSecret.trim() || undefined,
      });
      toast.success(`${res.gateway.label} settings saved (${STATUS_META[res.gateway.status]?.label ?? res.gateway.status})`);
      setEditing(null);
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const gateways: any[] = data?.gateways ?? [];
  const webhookBase = typeof window !== "undefined" ? `${window.location.origin}/api/webhooks` : "/api/webhooks";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Integrations"
        subtitle="Payment gateway configuration, webhook endpoints and the sandbox simulator. Nothing here is connected to a live provider until credentials and certification exist."
        actions={<Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}
      {loading && !data ? <LoadingBlock /> : data && (
        <>
          <InfoNote tone="warning">
            <strong>Honest status:</strong> KAROBIX does not process live payments in this build. Every gateway below runs through the clearly labelled <strong>SANDBOX</strong> simulator — it creates PENDING payments that you can mark as success or failure, and no real money moves. Saving credentials stores them on the server for a future certified integration; they are never sent to the browser again. Do not treat this as a live payment switch.
          </InfoNote>

          <div className="grid gap-4 lg:grid-cols-3">
            {gateways.map((g) => {
              const meta = STATUS_META[g.status] ?? STATUS_META.DISABLED;
              return (
                <Card key={g.provider} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 text-white"><CreditCard className="h-[18px] w-[18px]" /></div>
                      <div>
                        <h2 className="text-base font-semibold tracking-tight text-slate-900">{g.label}</h2>
                        <p className="font-mono text-[10px] uppercase tracking-wide text-slate-400">{g.provider}</p>
                      </div>
                    </div>
                    <Badge tone={meta.tone} dot>{meta.label}</Badge>
                  </div>
                  <dl className="mt-4 space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Configured mode</dt><dd className="font-medium text-slate-800">{g.mode}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Status</dt><dd className="font-medium text-slate-800">{g.enabled ? "Enabled for sandbox config" : "Disabled"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Key ID</dt><dd className="max-w-[170px] truncate font-mono text-slate-800">{g.keyId ?? "Not set"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Key secret</dt><dd className="font-medium text-slate-800">{g.hasKeySecret ? "Stored on server" : "Not set"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Webhook secret</dt><dd className="font-medium text-slate-800">{g.hasWebhookSecret ? "Stored on server" : "Not set"}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Webhook URL</dt><dd className="max-w-[190px] truncate font-mono text-[10px] text-slate-600" title={`${webhookBase}/${g.provider}`}>{webhookBase}/{g.provider}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Updated</dt><dd className="text-slate-800">{g.updatedAt ? fmtDateTime(g.updatedAt) : "—"}</dd></div>
                  </dl>
                  <div className="mt-4 flex flex-1 flex-col justify-end gap-2 border-t border-slate-100 pt-3">
                    <p className="text-[11px] leading-relaxed text-slate-500">{g.note}</p>
                    {canManage ? (
                      <Button variant="secondary" size="sm" icon={<KeyRound className="h-3.5 w-3.5" />} onClick={() => openConfig(g)}>Configure {g.label}</Button>
                    ) : (
                      <p className="text-[11px] text-slate-400">Integration settings need the integrations.manage permission.</p>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title="Sandbox simulator" subtitle="For development, demos and staff training" bodyClassName="space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-violet-200 bg-violet-50/70 p-3.5">
                <Zap className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                <div className="text-xs leading-relaxed text-violet-900">
                  <p className="font-semibold">Simulated — never verified by a payment provider</p>
                  <p className="mt-1">At the billing counter choose “Simulated gateway” for UPI, Card or Other. KAROBIX creates a PENDING payment, generates a sandbox order reference and records each attempt. Open the invoice or payment to press <em>Simulate success</em> or <em>Simulate failure</em>.</p>
                </div>
              </div>
              <ul className="space-y-2 text-xs text-slate-600">
                <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /><span><strong>Idempotency:</strong> each payment request carries an idempotency key; retries return the original payment instead of charging twice.</span></li>
                <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /><span><strong>No card data:</strong> KAROBIX never collects or stores card numbers, CVV or other card credentials.</span></li>
                <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /><span><strong>Counter payments:</strong> cash and card/UPI already collected at the counter are recorded immediately as mode COUNTER — they are staff-recorded, not gateway-verified.</span></li>
                <li className="flex gap-2"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" /><span><strong>Not an aggregator:</strong> KAROBIX does not hold merchant funds or settle money.</span></li>
              </ul>
            </SectionCard>

            <SectionCard title="Webhook receiver" subtitle="Server-side signature checks with duplicate protection" bodyClassName="space-y-3">
              <div className="space-y-2 text-xs text-slate-600">
                <p className="flex items-start gap-2"><Webhook className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><span>Endpoint: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">POST {webhookBase}/&#123;razorpay|cashfree|payu&#125;</code></span></p>
                <p><strong>Signature verification:</strong> Razorpay uses <code className="font-mono text-[11px]">X-Razorpay-Signature</code> (HMAC-SHA256 hex of the raw body); Cashfree uses <code className="font-mono text-[11px]">x-webhook-signature</code> over timestamp + body (base64); PayU uses <code className="font-mono text-[11px]">x-payu-signature</code> (HMAC-SHA256 hex). Invalid signatures are rejected with 400 and recorded.</p>
                <p><strong>Idempotency:</strong> every event is stored in <code className="font-mono text-[11px]">webhook_events</code> with a unique (provider, event_id); duplicates are acknowledged without reprocessing.</p>
                <p><strong>Scope:</strong> webhooks only confirm <em>LIVE</em> gateway payments — sandbox payments are completed only by the simulator. Without a configured secret the endpoint refuses events.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] leading-relaxed text-slate-500">
                To go live later: complete provider onboarding and certification, implement the hosted checkout / SDK flow, set <code className="font-mono">RAZORPAY_WEBHOOK_SECRET</code> or save a per-tenant webhook secret here, and test with provider test keys. Until then the simulator and these verified webhook handlers are the supported paths.
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Other integrations" subtitle="Not included in this build" bodyClassName="p-0 sm:p-0">
            <div className="grid gap-0 divide-y divide-slate-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <div className="space-y-2.5 p-4 sm:p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><PlugZap className="h-4 w-4 text-slate-400" /> Planned for future development</p>
                {[
                  ["Online ordering (Zomato, Swiggy, own website)", "No connector is built; orders arrive only through KAROBIX Go and the billing counter."],
                  ["WhatsApp / SMS notifications", "Notifications are in-app only. No messages are sent to customers or staff."],
                  ["Accounting export (Tally, Zoho Books)", "Use the CSV exports in Reports until a connector is built."],
                  ["AI business insights", "Not included. Analytics are deterministic aggregations of your records."],
                ].map(([t, d]) => (
                  <div key={t} className="rounded-xl border border-dashed border-slate-200 px-3 py-2.5">
                    <p className="text-xs font-semibold text-slate-700">{t}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{d}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2 p-4 sm:p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Working without external services</p>
                {[
                  "Hosted sign-in with Argon2id password hashing and HttpOnly session cookies",
                  "Printable invoices, credit notes and KOTs through the browser print dialog (Save as PDF works)",
                  "CSV export for all 14 reports",
                  "Installable KAROBIX Go PWA with IndexedDB offline order queue",
                ].map((t) => (
                  <p key={t} className="flex items-start gap-2 text-xs text-slate-600"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> {t}</p>
                ))}
                <div className="rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
                  Database: SQLite file on the server (<code className="font-mono">data/onepos.db</code>). Back it up by copying the file while the server is stopped or use the reset/backup scripts in the README.
                </div>
              </div>
            </div>
          </SectionCard>
        </>
      )}

      {/* Configure modal */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Configure ${editing.label}` : "Configure gateway"}
        subtitle="Credentials are stored server-side and never returned to the browser."
        size="md"
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={busy === "save"} onClick={save}>Save configuration</Button></>}
      >
        {editing && (
          <div className="space-y-4">
            <div className={cx("rounded-xl border px-3.5 py-3 text-xs", editing.status === "SANDBOX_ONLY" ? "border-amber-200 bg-amber-50 text-amber-900" : editing.status === "LIVE_AWAITING_CERTIFICATION" ? "border-red-200 bg-red-50 text-red-900" : "border-slate-200 bg-slate-50 text-slate-600")}>
              <p className="font-semibold">Current status: {STATUS_META[editing.status]?.label ?? editing.status}</p>
              <p className="mt-1 leading-relaxed">{editing.note}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Mode" hint="Live mode is stored for future use only; this build still simulates provider payments.">
                <Select value={form.mode} onChange={(e) => setForm((f) => ({ ...f, mode: e.target.value }))}>
                  <option value="SANDBOX">SANDBOX</option>
                  <option value="LIVE">LIVE (awaiting certification)</option>
                </Select>
              </Field>
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
                <Toggle checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} label="Configuration enabled" hint="Off by default." />
              </div>
              <Field label="Key ID" className="sm:col-span-2"><Input value={form.keyId} onChange={(e) => setForm((f) => ({ ...f, keyId: e.target.value }))} placeholder="e.g. rzp_test_xxxxxxxx" autoComplete="off" /></Field>
              <Field label="Key secret" hint={editing.hasKeySecret ? "A secret is already stored. Leave blank to keep it." : "Stored on the server only."} className="sm:col-span-2"><Input type="password" value={form.keySecret} onChange={(e) => setForm((f) => ({ ...f, keySecret: e.target.value }))} placeholder={editing.hasKeySecret ? "•••••••• (unchanged)" : "Enter key secret"} autoComplete="new-password" /></Field>
              <Field label="Webhook secret" hint={editing.hasWebhookSecret ? "A webhook secret is already set (server config or saved here). Leave blank to keep it." : "Used to verify incoming webhook signatures."} className="sm:col-span-2"><Input type="password" value={form.webhookSecret} onChange={(e) => setForm((f) => ({ ...f, webhookSecret: e.target.value }))} placeholder={editing.hasWebhookSecret ? "•••••••• (unchanged)" : "Enter webhook signing secret"} autoComplete="new-password" /></Field>
            </div>
            <InfoNote tone="warning">Saving these values does not switch on live payments. The simulator remains the only way to complete {editing.label} payments until a certified checkout integration is built and tested with the provider.</InfoNote>
          </div>
        )}
      </Modal>
    </div>
  );
}
