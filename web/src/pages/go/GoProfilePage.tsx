import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, ChevronRight, CloudOff, Download, LogOut, RefreshCw, ShieldCheck, Smartphone, WifiOff } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useGoSync } from "../../lib/goSync";
import { useToast } from "../../lib/toast";
import { fmtDateTime, humanize, initials } from "../../lib/format";
import { BRAND, legalFooter } from "../../config";
import { Badge, Button, cx } from "../../components/ui";

const PERM_LABELS: Record<string, string> = {
  "go.access": "Take orders on KAROBIX Go", "tables.view": "View tables", "orders.view": "View own orders", "orders.create": "Create orders and add rounds",
  "menu.view": "View menu", "billing.view": "View bills", "customers.view": "View customers", "customers.manage": "Add customers",
};

export default function GoProfilePage() {
  const { me, logout, can } = useAuth();
  const { online, pending, syncing, lastSyncAt, lastResult, syncNow } = useGoSync();
  const toast = useToast();
  const navigate = useNavigate();
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [installable, setInstallable] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferredPrompt(e); setInstallable(true); };
    const onInstalled = () => { setInstallable(false); setDeferredPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice.catch(() => null);
    if (res?.outcome === "accepted") toast.success(`${BRAND.goName} installed on this phone`);
    setDeferredPrompt(null);
    setInstallable(false);
  };

  const retrySync = async () => {
    const r = await syncNow();
    if (r.synced > 0) toast.success(`${r.synced} queued order${r.synced === 1 ? "" : "s"} sent to the kitchen`);
    else if (r.failed > 0) toast.error(`${r.failed} queued order${r.failed === 1 ? "" : "s"} need attention`);
    else if (pending.length === 0) toast.info("Nothing waiting to sync");
  };

  if (!me) return null;
  const branch = me.branches.find((b) => b.id === me.branchId) ?? me.branches[0];
  const perms = me.permissions.filter((p) => p === "go.access" || p.startsWith("tables.") || p.startsWith("orders.") || p.startsWith("menu.") || p.startsWith("billing.view") || p.startsWith("customers."));

  return (
    <div className="min-h-full space-y-4 bg-canvas px-4 py-4 pb-8">
      {/* Identity */}
      <div className="rounded-2xl bg-ink-900 p-4 text-white shadow-lg shadow-ink-900/15">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-base font-bold">{initials(me.user.name)}</div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight">{me.user.name}</p>
            <p className="truncate text-xs text-slate-400">{me.user.email}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-[10px] uppercase tracking-wide text-slate-400">Role</p><p className="mt-0.5 font-semibold">{me.role?.name ?? "—"}</p></div>
          <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-[10px] uppercase tracking-wide text-slate-400">Branch</p><p className="mt-0.5 truncate font-semibold">{branch?.name ?? "—"}</p></div>
        </div>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-300">{BRAND.goName} · Mobile waiter app</p>
        {me.tenant?.is_demo && <p className="mt-3 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200">Sample demo account · {me.tenant.trade_name ?? me.tenant.name}</p>}
      </div>

      {/* Sync status */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Smartphone className="h-4 w-4 text-slate-400" /> Offline sync</h2>
          <Badge tone={!online ? "red" : pending.length ? "amber" : "green"} dot>{!online ? "Offline" : pending.length ? `${pending.length} queued` : "All synced"}</Badge>
        </div>
        <dl className="mt-3 space-y-1.5 text-xs">
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Connection</dt><dd className="font-medium text-slate-800">{online ? "Online" : "No internet"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Waiting to send</dt><dd className="font-medium text-slate-800">{pending.length} order{pending.length === 1 ? "" : "s"}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-slate-500">Last sync attempt</dt><dd className="font-medium text-slate-800">{lastSyncAt ? fmtDateTime(lastSyncAt) : "—"}</dd></div>
          {lastResult && <div className="flex justify-between gap-3"><dt className="text-slate-500">Last result</dt><dd className="font-medium text-emerald-700">{lastResult}</dd></div>}
        </dl>
        {pending.length > 0 && (
          <div className="mt-3 flex items-center gap-2">
            <Button size="sm" variant={online ? "primary" : "secondary"} loading={syncing} disabled={!online} onClick={retrySync} icon={<RefreshCw className="h-3.5 w-3.5" />}>Sync now</Button>
            <button onClick={() => navigate("/go/orders")} className="text-xs font-semibold text-brand-700">View queue <ChevronRight className="inline h-3.5 w-3.5" /></button>
          </div>
        )}
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          {online ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> : <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />}
          <span>Orders made without internet are saved on this device with a unique ID and sent automatically when you are back online. A queued order has <strong>not</strong> reached the kitchen until the server confirms it. Payments are never marked as paid offline.</span>
        </p>
      </div>

      {/* Permissions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><ShieldCheck className="h-4 w-4 text-slate-400" /> What you can do</h2>
        <ul className="mt-2.5 space-y-1.5">
          {perms.map((p) => (
            <li key={p} className="flex items-center gap-2 text-xs text-slate-700"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> {PERM_LABELS[p] ?? humanize(p.replace(/\./g, "_"))}</li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-slate-400">Permissions come from your role and are enforced by the server on every request.</p>
      </div>

      {/* Install */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Download className="h-4 w-4 text-slate-400" /> Install {BRAND.goName}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">Install the app on your phone's home screen for a full-screen, app-like experience. The menu and floor plan stay available offline after the first load.</p>
        {installable ? (
          <Button size="sm" className="mt-3" onClick={install} icon={<Download className="h-3.5 w-3.5" />}>Install app</Button>
        ) : (
          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">In Chrome on Android: open the browser menu and choose <strong>Add to Home screen</strong> (or “Install app”). On iPhone Safari: <strong>Share → Add to Home Screen</strong>.</p>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2">
        {can("dashboard.view") && (
          <button onClick={() => navigate("/dashboard")} className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-700 active:bg-slate-50">
            Open the back-office dashboard <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        )}
        <button onClick={async () => { await logout(); navigate("/go/login", { replace: true }); }} className={cx("flex w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm font-semibold text-red-600 active:bg-red-50")}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
      <p className="pt-1 text-center text-[10px] font-semibold tracking-wide text-muted">{BRAND.name} · {BRAND.goName} · {online ? "online" : <span className="inline-flex items-center gap-1"><WifiOff className="h-3 w-3" /> offline</span>}</p>
      <p className="text-center text-[10px] leading-relaxed text-muted/80">{BRAND.tagline} · {legalFooter()}</p>
    </div>
  );
}
