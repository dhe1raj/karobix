import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { ClipboardList, Clock3, Download, HelpCircle, History, LayoutGrid, LogOut, RefreshCw, UserRound, UtensilsCrossed, WifiOff, X } from "lucide-react";
import { BRAND } from "../config";
import { useAuth } from "../lib/auth";
import { GoSyncProvider, useGoSync } from "../lib/goSync";
import { initials } from "../lib/format";
import { get } from "../lib/api";
import { useToast } from "../lib/toast";
import { KAROBIXNavigation, KAROBIXNotification, cx } from "../components/karobix";
import { Spinner } from "../components/ui";

const TABS = [
  { to: "/go/tables", label: "Tables", icon: LayoutGrid },
  { to: "/go/menu", label: "Menu", icon: UtensilsCrossed },
  { to: "/go/orders", label: "Orders", icon: ClipboardList },
  { to: "/go/history", label: "History", icon: History },
  { to: "/go/profile", label: "Profile", icon: UserRound },
];

function SyncChip() {
  const { online, pending, syncing, syncNow } = useGoSync();
  let cls = "bg-emerald-50 text-emerald-700 border-emerald-200";
  let label = "Online";
  if (!online) {
    cls = "bg-red-50 text-red-700 border-red-200";
    label = pending.length ? `Offline · ${pending.length} waiting` : "Offline";
  } else if (syncing) {
    cls = "bg-amber-50 text-amber-800 border-amber-200";
    label = "Syncing…";
  } else if (pending.length > 0) {
    cls = "bg-amber-50 text-amber-800 border-amber-200";
    label = `${pending.length} waiting`;
  }
  return (
    <button
      onClick={() => { if (online) syncNow(); }}
      className={cx("inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[6px] border px-2 text-[11px] font-semibold", cls)}
      title="Sync status. Queued orders reach the kitchen only after the server confirms them."
    >
      {!online ? <WifiOff className="h-3 w-3" /> : syncing ? <Spinner className="h-3 w-3 text-amber-600" /> : <span className={cx("h-1.5 w-1.5 rounded-full", pending.length ? "bg-amber-500" : "bg-emerald-500")} />}
      {label}
      {online && pending.length > 0 && !syncing && <RefreshCw className="h-3 w-3" />}
    </button>
  );
}

function ShiftChip() {
  const { me } = useAuth();
  const [info, setInfo] = useState<{ shifts: any[]; attendance: any | null } | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      get("/api/go/shift")
        .then((res) => { if (live) setInfo({ shifts: res.shifts ?? [], attendance: res.attendance ?? null }); })
        .catch(() => {});
    };
    load();
    const t = window.setInterval(load, 60000);
    return () => { live = false; window.clearInterval(t); };
  }, [me?.user.id]);

  if (!info) return null;
  const nowHM = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });
  const shift = info.shifts[0];
  let label = "No shift today";
  let tone = "bg-canvas text-ink-600 border-line";
  if (shift) {
    const inWindow = nowHM >= shift.start_time.slice(0, 5) && nowHM <= shift.end_time.slice(0, 5);
    if (inWindow) { label = `On shift · till ${shift.end_time.slice(0, 5)}`; tone = "bg-emerald-50 text-emerald-700 border-emerald-200"; }
    else if (nowHM < shift.start_time.slice(0, 5)) { label = `Shift starts ${shift.start_time.slice(0, 5)}`; tone = "bg-amber-50 text-amber-800 border-amber-200"; }
    else { label = `Shift ended ${shift.end_time.slice(0, 5)}`; tone = "bg-canvas text-ink-600 border-line"; }
  } else if (info.attendance?.status === "PRESENT") {
    label = "Clocked in today";
    tone = "bg-emerald-50 text-emerald-700 border-emerald-200";
  } else if (info.attendance?.status) {
    label = `Attendance: ${String(info.attendance.status).replace("_", " ").toLowerCase()}`;
  }
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-1.5 py-0.5 text-[11px] font-medium", tone)}>
      <Clock3 className="h-3 w-3" aria-hidden="true" /> {label}
    </span>
  );
}

function GoShell() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { online, pending } = useGoSync();
  const wasOffline = useRef(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [installHidden, setInstallHidden] = useState(() => {
    try { return localStorage.getItem("karobix_install_dismissed") === "1"; } catch { return false; }
  });

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallPrompt(e); };
    const onInstalled = () => { setInstallPrompt(null); toast.success(`${BRAND.goName} installed on this phone`); };
    window.addEventListener("beforeinstallprompt", onPrompt as EventListener);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt as EventListener);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [toast]);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      return;
    }
    if (wasOffline.current) {
      wasOffline.current = false;
      toast.success("Back online. Queued orders are sending to the kitchen now.");
    }
  }, [online, toast]);

  const install = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    setInstallPrompt(null);
  };
  const dismissInstall = () => {
    setInstallHidden(true);
    try { localStorage.setItem("karobix_install_dismissed", "1"); } catch {}
  };

  if (!me) return null;

  return (
    <div className="kb-go-outer pos-shell min-h-[100dvh] bg-[#f1ebe2] sm:flex sm:items-center sm:justify-center sm:p-5">
      <div className="kb-go-shell mx-auto flex h-[100dvh] w-full max-w-[440px] flex-col overflow-hidden bg-canvas sm:h-[min(900px,calc(100dvh-2.5rem))] sm:rounded-[18px] sm:shadow-xl sm:shadow-ink-900/15 sm:ring-1 sm:ring-line">
        {/* Waiter masthead: identity, place and shift. Tools sit on one row with 44px targets. */}
        <header className="safe-top shrink-0 border-b border-line bg-white">
          <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img src="/logo.svg" alt="" className="h-9 w-9 shrink-0 rounded-[8px]" />
              <div className="min-w-0 leading-tight">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[14px] font-extrabold text-ink-900">{BRAND.name}</span>
                  <span className="text-[12px] font-semibold text-brand-800">Go</span>
                </div>
                <div className="truncate text-[11.5px] font-medium text-muted">{me.tenant?.trade_name ?? me.tenant?.name ?? "Waiter app"}{me.branches[0]?.name ? ` · ${me.branches[0].name}` : ""}</div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <SyncChip />
              <Link to="/help?context=go" className="flex h-11 w-11 items-center justify-center rounded-[8px] text-muted hover:bg-brand-50 hover:text-ink-900" aria-label="Help for KAROBIX Go">
                <HelpCircle className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
              <button type="button" onClick={async () => { await logout(); navigate("/go/login", { replace: true }); }} className="flex h-11 w-11 items-center justify-center rounded-[8px] text-muted hover:bg-brand-50 hover:text-ink-900" aria-label="Sign out">
                <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="kb-go-userbar flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line bg-canvas/70 px-4 py-1.5">
            <span className="flex min-w-0 items-center gap-1.5 text-[12px] font-semibold text-ink-900">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-900 text-[9px] font-bold text-white">{initials(me.user.name)}</span>
              <span className="truncate">{me.user.name}</span>
            </span>
            <span className="text-line" aria-hidden="true">·</span>
            <ShiftChip />
          </div>
        </header>

        {!online && (
          <KAROBIXNotification tone="warning" className="m-3 mb-0 rounded-[10px]">
            <span className="flex items-start gap-1.5"><WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" /> No internet. You can still take orders. They stay on this phone until the server confirms them.</span>
          </KAROBIXNotification>
        )}

        {installPrompt && !installHidden && online && (
          <div className="flex items-center gap-2 border-b border-brand-200 bg-primary-soft px-4 py-2">
            <Download className="h-3.5 w-3.5 shrink-0 text-brand-700" />
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink-800">Install {BRAND.goName} on this phone</span>
            <button onClick={install} className="rounded-[6px] bg-brand-500 px-2.5 py-1.5 text-[11px] font-bold text-white active:bg-brand-600">Install</button>
            <button onClick={dismissInstall} className="rounded-lg p-1 text-ink-500 active:bg-white/60" aria-label="Dismiss install prompt"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto overscroll-contain bg-canvas">
          <Outlet />
        </main>

        <KAROBIXNavigation
          items={TABS.map((t) => ({ to: t.to, label: t.label, icon: t.icon, badge: t.to === "/go/orders" ? pending.length : undefined }))}
        />
      </div>
    </div>
  );
}

export default function GoLayout() {
  return (
    <GoSyncProvider>
      <GoShell />
    </GoSyncProvider>
  );
}
