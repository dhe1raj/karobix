import { useCallback, useEffect, useState } from "react";
import { Mail, Save } from "lucide-react";
import { errorMessage, get, put } from "../../lib/api";
import { Badge, Button, Card, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Select, Toggle } from "../../components/ui";
import { fmtEventType } from "./shared";

const FEATURE_KEYS = ["DIRECT", "SWIGGY", "ZOMATO", "ONDC"];
const FEATURE_LABEL: Record<string, string> = { DIRECT: "Direct restaurant ordering", SWIGGY: "Swiggy", ZOMATO: "Zomato", ONDC: "ONDC" };

export default function PlatformSettings() {
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<any>(null);
  const [features, setFeatures] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    get("/api/platform/settings")
      .then((res) => {
        setData(res);
        setForm({
          platformName: res.settings?.platformName ?? "KAROBIX", supportEmail: res.settings?.supportEmail ?? "", supportPhone: res.settings?.supportPhone ?? "",
          defaultTrialDays: String(res.settings?.defaultTrialDays ?? 14), defaultPlanCode: res.settings?.defaultPlanCode ?? "starter", defaultBillingPeriod: res.settings?.defaultBillingPeriod ?? "monthly",
        });
        const f: Record<string, boolean> = {};
        for (const k of FEATURE_KEYS) f[k] = !!res.featureFlags?.[k]?.enabled;
        setFeatures(f);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    setError(null);
    setMsg(null);
    setBusy(true);
    try {
      const res = await put("/api/platform/settings", {
        platformName: form.platformName, supportEmail: form.supportEmail, supportPhone: form.supportPhone,
        defaultTrialDays: Number(form.defaultTrialDays || 0), defaultPlanCode: form.defaultPlanCode, defaultBillingPeriod: form.defaultBillingPeriod,
        features,
      });
      setData(res);
      setMsg("Platform settings saved.");
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  if (!data && !error) return <LoadingBlock label="Loading settings…" />;
  if (!form) return <ErrorBanner message={error ?? "Could not load settings"} onRetry={load} />;

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-base font-bold text-ink-900">Platform settings & feature flags</h2>
        <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">Global defaults for new customers and feature flags for unfinished integrations. Platform settings override deployment environment defaults; changing them is restricted to the Platform Owner and recorded in the audit log.</p>
      </div>
      {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
      {msg && <div className="mb-3"><InfoNote tone="success">{msg}</InfoNote></div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h3 className="text-sm font-bold text-ink-900">Platform defaults</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Platform name" className="sm:col-span-2"><Input value={form.platformName} onChange={(e) => setForm({ ...form, platformName: e.target.value })} maxLength={60} /></Field>
            <Field label="Support email"><Input type="email" value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} maxLength={160} /></Field>
            <Field label="Support phone"><Input value={form.supportPhone} onChange={(e) => setForm({ ...form, supportPhone: e.target.value })} maxLength={20} /></Field>
            <Field label="Default trial days"><Input value={form.defaultTrialDays} onChange={(e) => setForm({ ...form, defaultTrialDays: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" /></Field>
            <Field label="Default plan">
              <Select value={form.defaultPlanCode} onChange={(e) => setForm({ ...form, defaultPlanCode: e.target.value })}>
                <option value="starter">Starter</option><option value="growth">Growth</option><option value="pro">Pro</option>
              </Select>
            </Field>
            <Field label="Default billing period" className="sm:col-span-2">
              <Select value={form.defaultBillingPeriod} onChange={(e) => setForm({ ...form, defaultBillingPeriod: e.target.value })}>
                <option value="monthly">Monthly</option><option value="yearly">Annual</option>
              </Select>
            </Field>
          </div>
          <div className="mt-3">
            <InfoNote tone={data.mailConfigured ? "success" : "warning"}>
              <span className="inline-flex items-center gap-1.5 font-semibold"><Mail className="h-3.5 w-3.5" /> {data.mailConfigured ? "Email delivery is configured on this server." : "Email delivery is not configured. Activation, invitation and reply emails are not sent; copy links manually."}</span>
            </InfoNote>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <h3 className="text-sm font-bold text-ink-900">Online ordering feature flags</h3>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">Turn an unfinished integration on or off for every restaurant at once. A channel still requires approved partner credentials before any restaurant can connect it.</p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {FEATURE_KEYS.map((key) => {
              const flag = data.featureFlags?.[key] ?? { enabled: false, source: "default" };
              const readiness = (data.channelReadiness ?? []).find((c: any) => c.channel === key);
              return (
                <li key={key} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-ink-900">{FEATURE_LABEL[key]} <Badge tone={flag.source === "setting" ? "blue" : "slate"}>source: {fmtEventType(flag.source)}</Badge>{readiness && <Badge tone={readiness.ready ? "green" : "amber"}>{readiness.ready ? "Ready" : "Blocked"}</Badge>}</p>
                      {readiness && !readiness.ready && <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{readiness.blocker}</p>}
                    </div>
                    <Toggle checked={!!features[key]} onChange={(v) => setFeatures({ ...features, [key]: v })} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4"><Button loading={busy} onClick={save} icon={<Save className="h-4 w-4" />}>Save platform settings</Button></div>
        </Card>
      </div>
    </div>
  );
}
