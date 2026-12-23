import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FileText, RefreshCw } from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { fmtDateTime, humanize, inr } from "../lib/format";
import { Badge, Button, EmptyState, ErrorBanner, LoadingBlock, PageHeader, Pager, SearchInput, SectionCard, StatCard, TableWrap, Tabs, Td, Th, toneForStatus } from "../components/ui";

const TABS = [
  { id: "ALL", label: "All invoices" },
  { id: "PAID", label: "Paid" },
  { id: "PARTIALLY_PAID", label: "Partially paid" },
  { id: "FINALIZED", label: "Unpaid" },
  { id: "CANCELLED", label: "Cancelled" },
];

export default function InvoicesPage() {
  const { branchId } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("status") && TABS.some((t) => t.id === params.get("status")) ? (params.get("status") as string) : "ALL";
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 25;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ status: tab, limit: String(pageSize), offset: String((page - 1) * pageSize) });
      if (branchId) qs.set("branchId", branchId);
      if (q.trim()) qs.set("q", q.trim());
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      setData(await get(`/api/invoices?${qs.toString()}`));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [tab, page, branchId, q, from, to]);

  useEffect(() => { load(); }, [load]);

  const setTab = (id: string) => {
    setPage(1);
    const next = new URLSearchParams(params);
    next.set("status", id);
    setParams(next, { replace: true });
  };

  const items = data?.items ?? [];
  const sum = data?.summary;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Invoices"
        subtitle="Finalized GST invoices. Records are never deleted — cancellations and refunds create credit notes."
        actions={<Button variant="secondary" size="sm" onClick={load} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={load} />}
      {sum && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Invoices in view" value={sum.count} icon={<FileText className="h-4 w-4" />} tone="slate" />
          <StatCard label="Total billed" value={inr(sum.total_paise)} tone="teal" hint="excluding cancelled" />
          <StatCard label="Collected" value={inr(sum.paid_paise)} tone="green" />
          <StatCard label="Outstanding due" value={inr(sum.due_paise)} tone="amber" hint={`refunded ${inr(sum.refunded_paise)}`} />
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/80 bg-white">
        <Tabs tabs={TABS} active={tab} onChange={setTab} className="px-2 sm:px-3" />
        <div className="flex flex-wrap items-center gap-2.5 px-3 py-3 sm:px-4">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Invoice no., customer, phone, order or table…" className="w-full sm:w-80" />
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" aria-label="From date" />
            <span>to</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-700" aria-label="To date" />
            {(from || to) && <button onClick={() => { setFrom(""); setTo(""); setPage(1); }} className="text-xs font-medium text-brand-700 hover:underline">Clear</button>}
          </div>
        </div>
      </div>

      <SectionCard bodyClassName="p-0 sm:p-0">
        {loading && !data ? <LoadingBlock /> : items.length === 0 ? (
          <EmptyState icon={<FileText className="h-5 w-5" />} title="No invoices match these filters" description="Generate a bill from the Billing counter to create your first invoice." />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2.5 p-3 md:hidden">
              {items.map((i: any) => {
                const due = Math.max(0, i.total_paise - i.paid_paise);
                return (
                  <button key={i.id} onClick={() => navigate(`/invoices/${i.id}`)} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white p-3.5 text-left active:bg-brand-50/60">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-brand-700">{i.invoice_number}</p>
                        <p className="mt-0.5 truncate text-[11px] text-muted">{i.customer_name ?? "Walk-in"}{i.customer_phone ? ` · ${i.customer_phone}` : ""}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{i.branch_name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-extrabold text-ink-900">{inr(i.total_paise)}</p>
                        <div className="mt-1"><Badge tone={toneForStatus(i.status)} dot>{humanize(i.status)}</Badge></div>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                      <span>{i.table_number ? `Table ${i.table_number}` : "Takeaway"}{i.order_number ? ` · ${i.order_number}` : ""}</span>
                      <span>·</span>
                      <span>{fmtDateTime(i.created_at)}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-[11px]">
                      <span className="text-muted">Paid {inr(i.paid_paise)}{i.refunded_paise > 0 ? ` · Refunded ${inr(i.refunded_paise)}` : ""}</span>
                      {i.status !== "CANCELLED" && <span className={due > 0 ? "font-bold text-red-700" : "text-muted"}>{due > 0 ? `Due ${inr(due)}` : "Fully paid"}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="hidden md:block">
              <TableWrap>
                <thead className="bg-slate-50/70">
                  <tr><Th>Invoice</Th><Th>Customer</Th><Th>Table / order</Th><Th>Status</Th><Th className="text-right">Total</Th><Th className="text-right">Paid</Th><Th className="text-right">Due</Th><Th>Created</Th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((i: any) => (
                    <tr key={i.id} onClick={() => navigate(`/invoices/${i.id}`)} className="cursor-pointer hover:bg-slate-50/70">
                      <Td className="whitespace-nowrap"><Link to={`/invoices/${i.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-brand-700 hover:underline">{i.invoice_number}</Link><div className="text-[10px] text-slate-400">{i.branch_name}</div></Td>
                      <Td><div className="text-slate-800">{i.customer_name ?? "Walk-in"}</div>{i.customer_phone && <div className="text-[10px] text-slate-400">{i.customer_phone}</div>}</Td>
                      <Td className="whitespace-nowrap text-xs text-slate-500">{i.table_number ? `Table ${i.table_number}` : "—"}{i.order_number ? ` · ${i.order_number}` : ""}</Td>
                      <Td>
                        <Badge tone={toneForStatus(i.status)} dot>{humanize(i.status)}</Badge>
                        {i.refunded_paise > 0 && <span className="ml-1.5 text-[10px] text-red-600">−{inr(i.refunded_paise)}</span>}
                      </Td>
                      <Td className="whitespace-nowrap text-right font-semibold text-slate-900">{inr(i.total_paise)}</Td>
                      <Td className="whitespace-nowrap text-right text-slate-600">{inr(i.paid_paise)}</Td>
                      <Td className={i.total_paise - i.paid_paise > 0 && i.status !== "CANCELLED" ? "whitespace-nowrap text-right font-medium text-red-700" : "whitespace-nowrap text-right text-slate-400"}>{i.status === "CANCELLED" ? "—" : inr(Math.max(0, i.total_paise - i.paid_paise))}</Td>
                      <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(i.created_at)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          </>
        )}
        <Pager page={page} pageSize={pageSize} total={data?.total ?? 0} onPage={setPage} />
      </SectionCard>
    </div>
  );
}
