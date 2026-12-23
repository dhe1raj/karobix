import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, IndianRupee, ReceiptText, Users } from "lucide-react";
import { get, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { inr } from "../lib/format";
import { Brand } from "../components/Brand";
import { Badge, Button, Card, ErrorBanner, LoadingBlock, PageHeader, StatCard, TableWrap, Td, Th, tdCls, thCls, toneForStatus } from "../components/ui";

export default function PlatformPage() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    get("/api/platform/overview").then(setData).catch((e) => setError(errorMessage(e)));
  };
  useEffect(load, []);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Brand subtitle="Platform administration" />
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:block">{me?.user.email}</span>
            <Button variant="secondary" size="sm" onClick={async () => { await logout(); navigate("/login"); }}>Sign out</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <PageHeader title="Platform overview" subtitle="All organisations on this KAROBIX instance. Platform administrators are separate from restaurant staff." badge={<Badge tone="violet">Platform admin</Badge>} />
        {error && <ErrorBanner message={error} onRetry={load} />}
        {!data && !error && <LoadingBlock />}
        {data && (
          <>
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Organisations" value={data.totals.tenants} icon={<Building2 className="h-4 w-4" />} tone="teal" />
              <StatCard label="Branches" value={data.totals.branches} icon={<Building2 className="h-4 w-4" />} tone="blue" />
              <StatCard label="Invoices" value={data.totals.invoices} icon={<ReceiptText className="h-4 w-4" />} tone="slate" />
              <StatCard label="Gross invoice value" value={inr(data.totals.gmvPaise)} icon={<IndianRupee className="h-4 w-4" />} tone="green" />
            </div>
            <Card>
              <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-slate-900"><Users className="h-4 w-4 text-slate-400" /> Tenants</div>
              <TableWrap>
                <thead className="bg-slate-50/70"><tr><Th>Organisation</Th><Th>Slug</Th><Th>Plan</Th><Th>Status</Th><Th>Branches</Th><Th>Employees</Th><Th>Invoices</Th><Th>Gross value</Th><Th>Created</Th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.tenants.map((t: any) => (
                    <tr key={t.id}>
                      <Td><span className="font-medium text-slate-900">{t.name}</span> {t.is_demo ? <Badge tone="amber" className="ml-1">Demo</Badge> : null}</Td>
                      <Td className="font-mono text-xs text-slate-500">{t.slug}</Td>
                      <Td>{t.plan_name ?? "—"}</Td>
                      <Td><Badge tone={toneForStatus(t.status)}>{t.status}</Badge></Td>
                      <Td>{t.branches}</Td><Td>{t.employees}</Td><Td>{t.invoices}</Td><Td>{inr(t.gmv_paise)}</Td>
                      <Td className="text-xs text-slate-500">{new Date(t.created_at).toLocaleDateString("en-IN")}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </Card>
            <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
              This page shows aggregate counts across organisations for platform operators. Tenant data itself stays isolated — the platform admin account has no restaurant role and cannot open any tenant's operational pages.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
