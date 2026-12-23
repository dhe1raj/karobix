import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, FileBarChart, Printer } from "lucide-react";
import { errorMessage, get } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { addDaysStr, fmtDate, fmtDateTime, inr, todayIST } from "../lib/format";
import { BRAND } from "../config";
import { Button, Card, EmptyState, ErrorBanner, Field, Input, LoadingBlock, PageHeader, SectionCard, TableWrap, Td, Th, cx } from "../components/ui";

export default function ReportsPage() {
  const { branchId, branch, me } = useAuth();
  const toast = useToast();
  const today = todayIST();
  const [types, setTypes] = useState<any[]>([]);
  const [type, setType] = useState("daily-sales");
  const [from, setFrom] = useState(addDaysStr(today, -29));
  const [to, setTo] = useState(today);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    get("/api/reports").then((res) => setTypes(res.reports ?? [])).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from, to });
      if (branchId) qs.set("branchId", branchId);
      setReport(await get(`/api/reports/${type}?${qs.toString()}`));
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [type, from, to, branchId]);

  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const r of types) {
      if (!map.has(r.group)) map.set(r.group, []);
      map.get(r.group)!.push(r);
    }
    return [...map.entries()];
  }, [types]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams({ from, to, format: "csv" });
      if (branchId) qs.set("branchId", branchId);
      const res = await fetch(`/api/reports/${type}?${qs.toString()}`, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Could not export the report");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `karobix-${type}-${from}_${to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("CSV downloaded");
    } catch (e) { toast.error(errorMessage(e)); } finally { setExporting(false); }
  };

  const formatCell = (v: any, kind?: string) => {
    if (v === null || v === undefined || v === "") return "—";
    if (kind === "money") return inr(Number(v));
    return String(v);
  };

  return (
    <div className="space-y-4">
      <div className="no-print">
        <PageHeader
          title="Reports"
          subtitle="Fourteen reports built from the same invoice, payment, stock and expense records — export as CSV or print to PDF."
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={() => window.print()} icon={<Printer className="h-3.5 w-3.5" />}>Print</Button>
              <Button size="sm" loading={exporting} onClick={exportCsv} icon={<Download className="h-3.5 w-3.5" />}>Export CSV</Button>
            </>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* Report list + filters */}
        <aside className="no-print space-y-4">
          <Card className="p-3">
            <p className="px-1.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Report period</p>
            <div className="space-y-2 px-1.5 pb-2">
              <Field label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
              <div className="flex flex-wrap gap-1.5">
                {[{ l: "Today", d: 0 }, { l: "7d", d: 6 }, { l: "30d", d: 29 }, { l: "90d", d: 89 }].map((p) => (
                  <button key={p.l} onClick={() => { const t = todayIST(); setTo(t); setFrom(addDaysStr(t, -p.d)); }} className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-brand-300 hover:text-brand-800">{p.l}</button>
                ))}
              </div>
              <p className="flex items-center gap-1.5 pt-1 text-[11px] text-slate-500"><CalendarDays className="h-3.5 w-3.5" /> {branch ? branch.name : "All branches"}</p>
            </div>
          </Card>
          <Card className="overflow-hidden">
            {groups.map(([group, list]) => (
              <div key={group} className="border-b border-slate-100 py-2 last:border-0">
                <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">{group}</p>
                {list.map((r: any) => (
                  <button key={r.type} onClick={() => setType(r.type)} className={cx("flex w-full items-start gap-2 px-3.5 py-2 text-left text-[13px] transition-colors", type === r.type ? "bg-brand-50 font-semibold text-brand-800" : "text-slate-600 hover:bg-slate-50")}>
                    <FileBarChart className={cx("mt-0.5 h-3.5 w-3.5 shrink-0", type === r.type ? "text-brand-600" : "text-slate-400")} />
                    <span className="min-w-0"><span className="block">{r.title.replace(" Report", "")}</span></span>
                  </button>
                ))}
              </div>
            ))}
          </Card>
        </aside>

        {/* Report content */}
        <div className="min-w-0">
          {error && <div className="no-print mb-4"><ErrorBanner message={error} onRetry={load} /></div>}
          {loading && !report && <LoadingBlock label="Building report…" />}
          {report && (
            <>
              <div className="print-only mb-6 border-b border-slate-300 pb-3">
                <p className="text-lg font-bold">{report.meta?.tenant?.trade_name ?? report.meta?.tenant?.name ?? BRAND.name}</p>
                <p className="text-xs text-slate-600">{report.title} · {fmtDate(report.meta?.from)} – {fmtDate(report.meta?.to)} · {report.meta?.branch?.name ?? "All branches"}</p>
                <p className="text-[11px] text-slate-500">Generated {fmtDateTime(report.meta?.generatedAt)} by {report.meta?.generatedBy}</p>
              </div>
              <Card className="print-area overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">{report.title}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{report.description}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {report.meta?.tenant?.trade_name ?? report.meta?.tenant?.name} · {report.meta?.branch?.name ?? "All branches"} · {fmtDate(report.meta?.from)} – {fmtDate(report.meta?.to)}
                    </p>
                  </div>
                  {report.meta?.tenant?.gstin && <span className="rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] text-slate-500 ring-1 ring-slate-200">GSTIN {report.meta.tenant.gstin}</span>}
                </div>

                {(report.summary ?? []).length > 0 && (
                  <div className="grid gap-2.5 border-b border-slate-100 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3">
                    {report.summary.map((s: any, i: number) => (
                      <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 print-break-avoid">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{s.label}</p>
                        <p className="mt-0.5 text-base font-semibold tracking-tight text-slate-900">{s.kind === "money" ? inr(s.value) : s.value}</p>
                      </div>
                    ))}
                  </div>
                )}

                {report.rows.length === 0 ? (
                  <EmptyState icon={<FileBarChart className="h-5 w-5" />} title="No records in this period" description="Change the date range or report type. Only real records are included." />
                ) : (
                  <TableWrap>
                    <thead className="bg-slate-50/70">
                      <tr>
                        {report.columns.map((c: any) => (
                          <Th key={c.key} className={c.kind === "money" || c.kind === "number" ? "text-right" : ""}>{c.label}</Th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.rows.map((row: any, ri: number) => (
                        <tr key={ri} className="hover:bg-slate-50/50">
                          {report.columns.map((c: any) => (
                            <Td key={c.key} className={cx("align-top text-xs", c.kind === "money" || c.kind === "number" ? "text-right font-medium tabular-nums" : "text-slate-700")}>
                              {c.key === "paid_at" || c.key === "created_at" ? fmtDateTime(row[c.key]) : formatCell(row[c.key], c.kind)}
                            </Td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-[11px] text-slate-400 sm:px-5">
                  <span>{report.rows.length} row{report.rows.length === 1 ? "" : "s"}</span>
                  <span>Generated {fmtDateTime(report.meta?.generatedAt)} by {report.meta?.generatedBy} · Figures reconcile with invoices, payments, refunds, stock and expense records.</span>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
