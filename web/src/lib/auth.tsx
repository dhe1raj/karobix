import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { get, post } from "./api";

export interface Membership {
  id: string;
  role_id: string;
  role_code: string;
  role_name: string;
  scope: string;
  branch_id: string | null;
  branch_name: string | null;
}

export interface Me {
  user: { id: string; name: string; email: string };
  isPlatformAdmin: boolean;
  platformRole: string | null;
  mfaEnabled: boolean;
  tenant: { id: string; name: string; slug: string; is_demo: number; status: string; trade_name: string | null; currency_symbol: string | null; onboarding_complete: number } | null;
  role: { code: string; name: string; scope: string } | null;
  branchId: string | null;
  employeeId: string | null;
  permissions: string[];
  branches: { id: string; name: string; code: string }[];
  memberships: Membership[];
}

interface AuthContextValue {
  me: Me | null;
  loading: boolean;
  can: (perm: string | string[]) => boolean;
  refresh: () => Promise<Me | null>;
  setMe: (me: Me | null) => void;
  logout: () => Promise<void>;
  /** Effective branch filter: pinned branch for branch roles, chosen branch (or null = all) for tenant roles. */
  branchId: string | null;
  branch: { id: string; name: string; code: string } | null;
  setBranchId: (id: string | null) => void;
  landingPath: () => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const BRANCH_KEY = "onepos_branch";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState<string | null>(() => {
    try {
      return localStorage.getItem(BRANCH_KEY);
    } catch {
      return null;
    }
  });

  const refresh = useCallback(async () => {
    try {
      const data = await get<Me>("/api/auth/me");
      setMe(data);
      return data;
    } catch {
      setMe(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const setBranchId = useCallback((id: string | null) => {
    setSelectedBranch(id);
    try {
      if (id) localStorage.setItem(BRANCH_KEY, id);
      else localStorage.removeItem(BRANCH_KEY);
    } catch {}
  }, []);

  const can = useCallback(
    (perm: string | string[]) => {
      if (!me) return false;
      const list = Array.isArray(perm) ? perm : [perm];
      return list.some((p) => me.permissions.includes(p));
    },
    [me],
  );

  const logout = useCallback(async () => {
    try {
      await post("/api/auth/logout");
    } catch {}
    setMe(null);
  }, []);

  const branchId = useMemo(() => {
    if (!me || !me.role) return null;
    if (me.role.scope === "branch") return me.branchId;
    if (selectedBranch && me.branches.some((b) => b.id === selectedBranch)) return selectedBranch;
    return null;
  }, [me, selectedBranch]);

  const branch = useMemo(() => {
    if (!me || !branchId) return null;
    return me.branches.find((b) => b.id === branchId) ?? null;
  }, [me, branchId]);

  const landingPath = useCallback(() => {
    if (!me) return "/login";
    if (me.permissions.includes("implementation.access")) return "/implementation";
    if (me.isPlatformAdmin && !me.tenant) return "/platform";
    if (!me.tenant) return "/onboarding-tracker";
    const code = me.role?.code;
    // Role-appropriate landing: each employee starts on their daily work surface.
    if (code === "waiter" && me.permissions.includes("go.access")) return "/go/tables";
    if (code === "kitchen" && me.permissions.includes("kot.view")) return "/kitchen/board";
    if (code === "cashier" && me.permissions.includes("orders.create")) return "/pos";
    if (code === "inventory_manager" && me.permissions.includes("inventory.view")) return "/inventory";
    if (code === "accountant" && me.permissions.includes("billing.view")) return "/billing";
    if (code === "auditor" && me.permissions.includes("reports.view")) return "/reports";
    if (code === "branch_manager" && me.permissions.includes("orders.view")) return "/orders";
    if (me.permissions.includes("dashboard.view")) return "/dashboard";
    if (me.permissions.includes("billing.view")) return "/billing";
    if (me.permissions.includes("kot.view")) return "/kitchen/board";
    if (me.permissions.includes("go.access")) return "/go/tables";
    if (me.permissions.includes("orders.view")) return "/orders";
    return "/dashboard";
  }, [me]);

  const value: AuthContextValue = { me, loading, can, refresh, setMe, logout, branchId, branch, setBranchId, landingPath };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
