import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../lib/auth";
import { Brand } from "../components/Brand";
import { Badge, Button, Tabs } from "../components/ui";
import { roleLabel } from "./platform/shared";
import PlatformOverview from "./platform/PlatformOverview";
import PlatformLeads from "./platform/PlatformLeads";
import PlatformOnboarding from "./platform/PlatformOnboarding";
import PlatformCustomers from "./platform/PlatformCustomers";
import PlatformBilling from "./platform/PlatformBilling";
import PlatformSupport from "./platform/PlatformSupport";
import PlatformTeam from "./platform/PlatformTeam";
import PlatformIntegrations from "./platform/PlatformIntegrations";
import PlatformSettings from "./platform/PlatformSettings";
import PlatformAudit from "./platform/PlatformAudit";

const ALL_TABS: { id: string; label: string; perm: string | string[] }[] = [
  { id: "overview", label: "Overview", perm: "platform.reports" },
  { id: "leads", label: "CRM & leads", perm: "platform.leads" },
  { id: "onboarding", label: "Onboarding", perm: "platform.onboarding" },
  { id: "customers", label: "Customers", perm: "platform.customers" },
  { id: "billing", label: "Billing & subscriptions", perm: "platform.billing" },
  { id: "support", label: "Support desk", perm: "platform.support" },
  { id: "team", label: "Team & roles", perm: "platform.users" },
  { id: "integrations", label: "Integrations", perm: ["platform.integrations", "platform.reports"] },
  { id: "settings", label: "Settings", perm: "platform.settings" },
  { id: "audit", label: "Audit log", perm: "platform.audit" },
];

export default function PlatformPage() {
  const { me, can, logout } = useAuth();
  const navigate = useNavigate();
  const visibleTabs = useMemo(() => ALL_TABS.filter((t) => can(t.perm)), [can]);
  const [tab, setTab] = useState<string>(visibleTabs[0]?.id ?? "overview");

  useEffect(() => {
    document.title = "Platform console | KAROBIX";
    return () => { document.title = "KAROBIX | Restaurant operating system for Indian restaurants"; };
  }, []);

  useEffect(() => {
    if (visibleTabs.length && !visibleTabs.some((t) => t.id === tab)) setTab(visibleTabs[0].id);
  }, [visibleTabs, tab]);

  const openTab = (next: string) => {
    if (visibleTabs.some((t) => t.id === next)) setTab(next);
  };

  return (
    <div className="min-h-screen bg-canvas">
      <header className="no-print border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Brand size="md" />
            <span className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[13px] font-bold leading-tight text-ink-900">Platform console</p>
              <p className="truncate text-[11.5px] text-muted">{me?.user.name} · {me?.user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={me?.platformRole === "platform_owner" ? "dark" : "teal"}>{roleLabel(me?.platformRole)}</Badge>
            <Button
              variant="secondary"
              size="sm"
              icon={<LogOut className="h-3.5 w-3.5" />}
              onClick={async () => { await logout(); navigate("/login", { replace: true }); }}
            >
              Sign out
            </Button>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Tabs tabs={visibleTabs.map((t) => ({ id: t.id, label: t.label }))} active={tab} onChange={setTab} />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">
        {visibleTabs.length === 0 && (
          <div className="rounded-[10px] border border-line bg-white p-8 text-center text-sm text-muted">
            Your platform account has no modules assigned yet. Ask a Platform Owner to grant a platform role.
          </div>
        )}
        {tab === "overview" && <PlatformOverview onOpenTab={openTab} />}
        {tab === "leads" && <PlatformLeads onOpenTab={openTab} />}
        {tab === "onboarding" && <PlatformOnboarding />}
        {tab === "customers" && <PlatformCustomers onOpenTab={openTab} />}
        {tab === "billing" && <PlatformBilling />}
        {tab === "support" && <PlatformSupport />}
        {tab === "team" && <PlatformTeam />}
        {tab === "integrations" && <PlatformIntegrations />}
        {tab === "settings" && <PlatformSettings />}
        {tab === "audit" && <PlatformAudit />}
      </main>
    </div>
  );
}
