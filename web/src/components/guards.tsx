import type { ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../lib/auth";
import { Brand } from "./Brand";
import { Button, Card } from "./ui";

export function FullScreenLoader({ label = "Loading workspace…" }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas">
      <Brand />
      <div className="h-1 w-40 overflow-hidden rounded-full bg-canvas">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-brand-500" />
      </div>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

export function AccessDenied({ hint }: { hint?: string }) {
  const { me } = useAuth();
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[10px] bg-red-50 text-red-600">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-ink-900">You do not have access to this page</h2>
        <p className="mt-1.5 text-sm text-muted">
          Your role{me?.role ? ` (${me.role.name})` : ""} does not include this permission. Ask your owner or manager if you need access.
          {hint ? ` ${hint}` : ""}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link to="/dashboard"><Button variant="primary">Go to dashboard</Button></Link>
          {me?.permissions.includes("go.access") && (
            <Link to="/go/tables"><Button variant="secondary">Open {`waiter app`}</Button></Link>
          )}
        </div>
      </Card>
    </div>
  );
}

/** Gate for signed-in users with a tenant (or platform-only users). */
export function RequireAuth() {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (me.isPlatformAdmin && !me.tenant) return <Navigate to="/platform" replace />;
  if (!me.tenant) return <Navigate to="/onboarding" replace />;
  return <Outlet />;
}

/** Gate for signed-in users without requiring a tenant (e.g. onboarding tracker before the workspace exists). */
export function RequireSignedIn() {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

export function RequirePerm({ perm, children }: { perm: string | string[]; children: ReactNode }) {
  const { can } = useAuth();
  if (!can(perm)) return <AccessDenied />;
  return <>{children}</>;
}

/** Onboarding tracker: owner/company admin, or a signed-in prospect who has no workspace yet. */
export function RequireOnboardingAccess({ children }: { children: ReactNode }) {
  const { me, can } = useAuth();
  if (me?.tenant) {
    if (!can("onboarding.manage")) return <AccessDenied />;
    return <>{children}</>;
  }
  if (me?.isPlatformAdmin) return <Navigate to="/platform" replace />;
  if (can("implementation.access")) return <AccessDenied />;
  return <>{children}</>;
}

export function RequirePlatform({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!me.isPlatformAdmin) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export function HomeRedirect() {
  const { me, loading, landingPath } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!me) return <Navigate to="/login" replace />;
  return <Navigate to={landingPath()} replace />;
}
