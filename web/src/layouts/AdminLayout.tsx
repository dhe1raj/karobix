import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity, BarChart3, Bell, Building2, CalendarCheck, ChevronDown, ChevronsLeft, ChevronsRight, ClipboardList, CreditCard, FileBarChart, FileText, FileUp, FolderOpen, FolderTree, HelpCircle, LayoutDashboard, LogOut, Megaphone, Menu as MenuIcon, MoreHorizontal, Package, Plug, Receipt, Rocket, Settings, ShoppingBag, Smartphone, Soup, Table2, Truck, UserRound, Users, Wallet, Wrench, X,
} from "lucide-react";
import { BRAND, MARKETING_SITE_ORIGIN } from "../config";
import { useAuth } from "../lib/auth";
import { get, post, errorMessage } from "../lib/api";
import { fmtDateTime, initials } from "../lib/format";
import { Brand } from "../components/Brand";
import { Badge, cx } from "../components/ui";
import { KAROBIXNavigation } from "../components/karobix";
import { useToast } from "../lib/toast";

interface NavItem {
  to: string;
  label: string;
  icon: any;
  perm?: string;
  end?: boolean;
}
const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Overview", items: [{ to: "/dashboard", label: "Overview", icon: LayoutDashboard, perm: "dashboard.view" }] },
  {
    label: "Operations",
    items: [
      { to: "/orders", label: "Orders", icon: ClipboardList, perm: "orders.view" },
      { to: "/tables", label: "Tables", icon: Table2, perm: "tables.view" },
      { to: "/billing", label: "Billing", icon: Receipt, perm: "billing.view" },
      { to: "/kitchen/board", label: "Kitchen", icon: Soup, perm: "kot.view" },
      { to: "/menu", label: "Menu", icon: ShoppingBag, perm: "menu.view" },
    ],
  },
  {
    label: "Finance",
    items: [
      { to: "/invoices", label: "Invoices", icon: FileText, perm: "billing.view" },
      { to: "/payments", label: "Payments", icon: CreditCard, perm: "payments.view" },
      { to: "/expenses", label: "Expenses", icon: Wallet, perm: "expenses.view" },
    ],
  },
  {
    label: "Supply chain",
    items: [
      { to: "/inventory", label: "Inventory", icon: Package, perm: "inventory.view" },
      { to: "/suppliers", label: "Suppliers", icon: Truck, perm: "suppliers.view" },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/customers", label: "Customers", icon: Users, perm: "customers.view" },
      { to: "/employees", label: "Employees", icon: UserRound, perm: "employees.view" },
      { to: "/attendance", label: "Attendance", icon: CalendarCheck, perm: "attendance.view" },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/analytics", label: "Analytics", icon: BarChart3, perm: "analytics.view" },
      { to: "/reports", label: "Reports", icon: FileBarChart, perm: "reports.view" },
      { to: "/audit", label: "Activity log", icon: Activity, perm: "audit.view" },
    ],
  },
  {
    label: "Workspace",
    items: [
      { to: "/branches", label: "Branches", icon: Building2, perm: "branches.view" },
      { to: "/integrations", label: "Integrations", icon: Plug, perm: "integrations.view" },
      { to: "/settings", label: "Settings", icon: Settings, perm: "settings.view" },
    ],
  },
  {
    label: "Setup & help",
    items: [
      { to: "/imports", label: "Smart Import", icon: FileUp, perm: "imports.view" },
      { to: "/documents", label: "Documents", icon: FolderOpen, perm: "documents.view" },
      { to: "/onboarding-tracker", label: "Onboarding tracker", icon: Rocket, perm: "onboarding.manage" },
      { to: "/implementation", label: "Implementation", icon: Wrench, perm: "implementation.access" },
      { to: "/help", label: "Help & Support", icon: HelpCircle, perm: "help.view" },
    ],
  },
];

function NotificationsBell() {
  const { branchId, can } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<any[]>([]);
  const [unread, setUnread] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!can("notifications.view")) return;
    try {
      const qs = branchId ? `?branchId=${branchId}` : "";
      const res = await get(`/api/notifications${qs}`);
      setItems(res.items ?? []);
      setUnread(res.unread ?? 0);
    } catch {}
  }, [branchId, can]);

  useEffect(() => {
    if (!can("notifications.view")) return;
    load();
    const t = window.setInterval(load, 25000);
    return () => window.clearInterval(t);
  }, [load, can]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (!can("notifications.view")) return null;
  const markAll = async () => {
    try {
      await post("/api/notifications/read-all");
      load();
    } catch {}
  };
  const markOne = async (id: string) => {
    try {
      await post(`/api/notifications/${id}/read`);
      load();
    } catch {}
  };
  const toneCls = (type: string) =>
    type === "error" ? "bg-red-50 text-red-600" : type === "warning" ? "bg-amber-50 text-amber-600" : type === "success" ? "bg-emerald-50 text-emerald-600" : "bg-brand-100 text-brand-700";

  return (
    <div className="relative" ref={boxRef}>
      <button type="button" aria-label="Notifications" aria-expanded={open} onClick={() => { setOpen((v) => !v); if (!open) load(); }} className="relative flex h-11 w-11 items-center justify-center rounded-lg text-ink-700 hover:bg-brand-50 hover:text-ink-900">
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-[10px] border border-line bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-bold text-ink-900">Notifications</span>
            {unread > 0 && <button onClick={markAll} className="text-xs font-semibold text-brand-700 hover:underline">Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <div className="px-4 py-8 text-center text-xs text-muted">No notifications yet.</div>}
            {items.map((n) => (
              <button key={n.id} onClick={() => !n.is_read && markOne(n.id)} className={cx("flex w-full items-start gap-3 border-b border-slate-50 px-4 py-3 text-left hover:bg-brand-50/40", !n.is_read && "bg-brand-50/50")}>
                <span className={cx("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", toneCls(n.type))}><Megaphone className="h-3.5 w-3.5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-ink-900">{n.title}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted">{n.body}</span>
                  <span className="mt-1 block text-[10px] text-muted">{fmtDateTime(n.created_at)}</span>
                </span>
                {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { me, logout, refresh, setBranchId } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (!me) return null;

  const switchRole = async (userRoleId: string) => {
    setSwitching(true);
    try {
      const res = await post("/api/auth/switch", { userRoleId });
      await refresh();
      setBranchId(null);
      toast.success(`Signed in as ${res.role?.name ?? "new role"}`);
      setOpen(false);
      navigate("/dashboard");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSwitching(false);
    }
  };

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const roleLabel = me.role?.name ?? (me.isPlatformAdmin ? "Platform administrator" : "No role");
  return (
    <div className="relative" ref={boxRef}>
                <button type="button" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex h-11 items-center gap-1.5 rounded-lg border border-line bg-white py-1 pl-1 pr-1.5 hover:bg-brand-50 sm:pr-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900 text-[11px] font-bold text-white">{initials(me.user.name)}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block max-w-[130px] truncate text-xs font-bold text-ink-900">{me.user.name}</span>
          <span className="block max-w-[130px] truncate text-[10px] text-muted">{roleLabel}</span>
        </span>
        <ChevronDown className="hidden h-3.5 w-3.5 text-muted sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-[10px] border border-line bg-white shadow-xl">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-bold text-ink-900">{me.user.name}</p>
            <p className="truncate text-xs text-muted">{me.user.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="teal">{roleLabel}</Badge>
              {me.tenant?.is_demo ? <Badge tone="amber">Sample data</Badge> : null}
            </div>
          </div>
          <div className="p-1.5">
            {me.memberships.length > 1 && (
              <div className="mb-1 border-b border-line pb-1.5">
                <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-muted">Switch role</p>
                {me.memberships.map((m) => (
                  <button key={m.id} disabled={switching || m.id === (me.memberships.find((x) => x.role_code === me.role?.code && (x.branch_id ?? null) === (me.branchId ?? null))?.id ?? "")} onClick={() => switchRole(m.id)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-ink-700 hover:bg-brand-50 disabled:opacity-50">
                    <span>{m.role_name}{m.branch_name ? ` · ${m.branch_name}` : " · All branches"}</span>
                  </button>
                ))}
              </div>
            )}
            {me.permissions.includes("go.access") && (
              <Link to="/go/tables" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-ink-700 hover:bg-brand-50">
                <Smartphone className="h-3.5 w-3.5 text-brand-600" /> Open {BRAND.goName}
              </Link>
            )}
            {me.permissions.includes("kot.view") && (
              <Link to="/kitchen/board" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-ink-700 hover:bg-brand-50">
                <FolderTree className="h-3.5 w-3.5 text-brand-600" /> {BRAND.kitchenName}
              </Link>
            )}
            {me.isPlatformAdmin && (
              <Link to="/platform" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-ink-700 hover:bg-brand-50">
                <Building2 className="h-3.5 w-3.5 text-brand-600" /> Platform overview
              </Link>
            )}
            <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50">
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminLayout() {
  const { me, branchId, setBranchId, can } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("kb_sidebar_collapsed") === "1"; } catch { return false; }
  });
  const [density, setDensity] = useState<"comfortable" | "compact">(() => {
    try { return localStorage.getItem("kb_density") === "compact" ? "compact" : "comfortable"; } catch { return "comfortable"; }
  });

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const root = document.documentElement;
    if (collapsed) root.dataset.sidebar = "collapsed"; else delete root.dataset.sidebar;
    try { localStorage.setItem("kb_sidebar_collapsed", collapsed ? "1" : "0"); } catch {}
  }, [collapsed]);

  useEffect(() => {
    const root = document.documentElement;
    if (density === "compact") root.dataset.density = "compact"; else delete root.dataset.density;
    try { localStorage.setItem("kb_density", density); } catch {}
  }, [density]);

  if (!me) return null;

  const isBranchPinned = me.role?.scope === "branch";
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.perm || can(i.perm)) })).filter((g) => g.items.length > 0);
  const activeBranch = me.branches.find((b) => b.id === branchId);

  const sidebar = (
    <div className="k-dark flex h-full flex-col bg-ink-900 text-[#E8E1DB]">
      <div className="flex min-h-[64px] items-center justify-between gap-2 px-4 py-4">
        <Link to={me.role?.code === "implementation_specialist" ? "/implementation" : "/dashboard"} className="flex items-center gap-2.5">
          <img src="/logo.svg" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="kb-side-brand-text leading-tight">
            <div className="text-[15px] font-extrabold tracking-[0.06em] text-white">{BRAND.name}</div>
            <div className="max-w-[150px] truncate text-[11px] font-medium text-[#C4B8AD]">{BRAND.controlName.replace(BRAND.name, "").trim() || "Control"} · {me.tenant?.trade_name ?? me.tenant?.name ?? "Workspace"}</div>
          </div>
        </Link>
        <button onClick={() => setMobileOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-white/10 lg:hidden" aria-label="Close menu"><X className="h-4 w-4" /></button>
      </div>
      {!isBranchPinned && me.branches.length > 0 && (
        <div className="px-4 pb-3 lg:hidden">
          <label htmlFor="kb-drawer-branch" className="mb-1 block text-[12px] font-medium text-[#C4B8AD]">Branch</label>
          <select
            id="kb-drawer-branch"
            value={branchId ?? ""}
            onChange={(e) => { setBranchId(e.target.value || null); setMobileOpen(false); }}
            className="h-11 w-full rounded-lg border border-[#8F8276] bg-ink-800 px-2.5 text-sm font-medium text-white"
          >
            <option value="" className="text-ink-900">All branches</option>
            {me.branches.map((b) => (
              <option key={b.id} value={b.id} className="text-ink-900">{b.name}</option>
            ))}
          </select>
        </div>
      )}
      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((g) => (
          <div key={g.label} className="mb-4">
            <p className="kb-side-group mb-1.5 border-t border-[#3B3530] px-2.5 pt-3 text-[11.5px] font-semibold text-[#B3A89E] first:border-t-0 first:pt-0">{g.label}</p>
            <div className="space-y-0.5">
              {g.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={item.label}
                    className={({ isActive }) =>
                      cx(
                        "kb-side-link relative flex min-h-[44px] items-center gap-2.5 rounded-[7px] py-2 pl-3 pr-2.5 text-[13px] transition-colors lg:min-h-[38px]",
                        isActive ? "bg-primary-soft font-bold text-ink-950 before:absolute before:inset-y-1 before:left-0 before:w-[3px] before:bg-brand-700" : "font-medium text-[#E0D8D0] hover:bg-white/10 hover:text-white",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className={cx("h-[17px] w-[17px] shrink-0", isActive ? "text-brand-800" : "text-[#C4B8AD]")} aria-hidden="true" />
                        <span className="kb-side-label truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
        <div className="kb-side-group mt-2 rounded-lg border border-[#4A433D] p-3">
          <p className="text-[12px] font-semibold text-white">{BRAND.goName} waiter app</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#C4B8AD]">Works offline on a phone. Queued orders send when the network returns.</p>
          {me.permissions.includes("go.access") ? (
            <Link to="/go/tables" className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#F2BB8B] hover:underline">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> Open {BRAND.goName}
            </Link>
          ) : (
            <p className="mt-2 text-[11px] text-[#C4B8AD]">Available for waiter accounts.</p>
          )}
        </div>
      </nav>
      <div className="border-t border-[#48413C] px-3 py-2.5">
        <div className="kb-side-group flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#C4B8AD]">Display density</span>
          <div className="inline-flex rounded-[6px] border border-[#5F5751] p-0.5" role="group" aria-label="Display density">
            {(["comfortable", "compact"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={density === d}
                onClick={() => setDensity(d)}
                className={cx("min-h-[28px] rounded-[4px] px-2 text-[11px] font-semibold transition-colors", density === d ? "bg-[#E8E1DB] text-ink-950" : "text-[#C4B8AD] hover:text-white")}
              >
                {d === "comfortable" ? "Comfortable" : "Compact"}
              </button>
            ))}
          </div>
        </div>
        <div className="kb-side-group mt-1 hidden px-1 text-[11px] text-[#C4B8AD] lg:block">
          {me.tenant?.is_demo ? "Demo mode · sample data" : `Signed in as ${me.role?.name ?? "user"}`}
          <a href={MARKETING_SITE_ORIGIN} className="mt-1 block font-semibold text-[#F2BB8B] hover:underline">karobix.in</a>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="mt-1.5 hidden min-h-[36px] w-full items-center justify-center gap-1.5 rounded-[6px] text-[11.5px] font-semibold text-[#C4B8AD] hover:bg-white/10 hover:text-white lg:flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" aria-hidden="true" /> : <><ChevronsLeft className="h-4 w-4" aria-hidden="true" /> Collapse sidebar</>}
        </button>
      </div>
    </div>
  );

  // Mobile bottom navigation: the most-used screens, plus a "More" button that opens the full menu.
  const specialistShell = me.role?.code === "implementation_specialist";
  const bottomItems: { to?: string; label: string; icon: any; onClick?: () => void; active?: boolean }[] = specialistShell
    ? [
        { to: "/implementation", label: "Customers", icon: Wrench },
        { to: "/help", label: "Help", icon: HelpCircle },
        { label: "More", icon: MoreHorizontal, onClick: () => setMobileOpen(true), active: mobileOpen },
      ]
    : ([
        can("dashboard.view") && { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
        can("orders.view") && { to: "/orders", label: "Orders", icon: ClipboardList },
        can("billing.view") && { to: "/billing", label: "Billing", icon: Receipt },
        can("kot.view") ? { to: "/kitchen/board", label: "Kitchen", icon: Soup } : can("tables.view") ? { to: "/tables", label: "Tables", icon: Table2 } : null,
        { label: "More", icon: MoreHorizontal, onClick: () => setMobileOpen(true), active: mobileOpen },
      ].filter(Boolean) as any[]);

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="kb-sidebar no-print fixed inset-y-0 left-0 z-40 hidden lg:block">{sidebar}</aside>
      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-ink-950/60" onClick={() => setMobileOpen(false)} />
          <aside role="dialog" aria-modal="true" aria-label="Main navigation" className="absolute inset-y-0 left-0 w-64 max-w-[84vw] shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="kb-workspace">
        {me.tenant?.is_demo && (
          <div className="no-print flex flex-wrap items-center justify-center gap-x-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-center text-[12px] font-semibold text-amber-900">
            <span>Synthetic-data demo environment. Changes are sample data only.</span>
            <a href={MARKETING_SITE_ORIGIN} className="underline underline-offset-2">karobix.in</a>
          </div>
        )}
        <header className="kb-header no-print safe-top sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-white px-2 sm:gap-3 sm:px-5">
          <button type="button" onClick={() => setMobileOpen(true)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-ink-800 hover:bg-brand-50 lg:hidden" aria-label="Open navigation menu" aria-expanded={mobileOpen}><MenuIcon className="h-5 w-5" aria-hidden="true" /> Menu</button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 lg:hidden">
              <img src="/logo.svg" alt="" width={24} height={24} className="h-6 w-6 shrink-0 rounded-md" />
              <span className="hidden shrink-0 text-[13px] font-extrabold tracking-[0.06em] text-ink-900 min-[360px]:inline">KAROBIX</span>
              <span className="hidden truncate text-xs text-muted sm:inline">{me.tenant?.trade_name ?? me.tenant?.name}</span>
              {me.tenant?.is_demo && <Badge tone="amber" className="hidden md:inline-flex">Demo</Badge>}
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              <span className="text-sm font-medium text-muted">{BRAND.controlName}</span>
              <span className="text-line">/</span>
              <span className="truncate text-sm font-bold text-ink-900">{me.tenant?.trade_name ?? me.tenant?.name}</span>
              {me.tenant?.is_demo && <Badge tone="amber">Sample data</Badge>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {isBranchPinned ? (
              <Badge tone="slate" className="hidden sm:inline-flex"><Building2 className="h-3 w-3" /> {activeBranch?.name ?? "Branch"}</Badge>
            ) : me.branches.length > 0 ? (
              <select
                value={branchId ?? ""}
                onChange={(e) => setBranchId(e.target.value || null)}
                className="hidden h-11 max-w-[190px] rounded-lg border border-line-strong bg-white px-2.5 text-xs font-semibold text-ink-800 sm:block"
                aria-label="Branch filter"
              >
                <option value="">All branches</option>
                {me.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            ) : null}
            <NotificationsBell />
            <UserMenu />
          </div>
        </header>
        <main className="kb-main mx-auto w-full">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <div className="no-print fixed inset-x-0 bottom-0 z-30 lg:hidden">
        <KAROBIXNavigation
          items={bottomItems.map((i) => ({
            to: i.to,
            label: i.label,
            icon: i.icon,
            onClick: i.onClick,
            active: i.active,
          }))}
          className="border-t border-line"
        />
      </div>
    </div>
  );
}
