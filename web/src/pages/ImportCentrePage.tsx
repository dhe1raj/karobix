import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ClipboardCheck, Download, FileSpreadsheet, FileUp, History, Link2, RotateCcw, ShieldCheck, Sparkles, X } from "lucide-react";
import { api, errorMessage, get, post, upload } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import { useToast } from "../lib/toast";
import { HelpLink } from "./HelpPage";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, PageHeader, SectionCard, TableWrap, Tabs, Td, Th, Textarea, cx } from "../components/ui";

const STATUS_TONE: Record<string, any> = {
  NEEDS_REVIEW: "amber", APPROVED: "green", PARTIALLY_APPROVED: "blue", FAILED: "red", CANCELLED: "slate", UPLOADED: "slate", PROCESSING: "blue",
};

function confTone(c: number) {
  return c >= 0.85 ? "green" : c >= 0.6 ? "amber" : "red";
}

export default function ImportCentrePage() {
  const toast = useToast();
  const [types, setTypes] = useState<any[]>([]);
  const [ocr, setOcr] = useState<any>(null);
  const [typeKey, setTypeKey] = useState("menu");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [jobs, setJobs] = useState<any[]>([]);
  const [job, setJob] = useState<any | null>(null);
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [includeDup, setIncludeDup] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [tab, setTab] = useState<"new" | "history">("new");
  const [loading, setLoading] = useState(true);

  // Files are extracted in a separate server request so upload stays fast. Poll/process until the job leaves the queue.
  const settleImport = async (initial: any): Promise<any> => {
    let current = initial;
    const deadline = Date.now() + 210000; // longer than the server's 150s stale-processing lease
    while (current && ["UPLOADED", "PROCESSING"].includes(current.status) && Date.now() < deadline) {
      try {
        const res = await post(`/api/imports/${current.id}/process`);
        current = res.job; setJob(current);
      } catch (e) {
        try { current = (await get(`/api/imports/${current.id}`)).job; setJob(current); } catch { throw e; }
      }
      if (current && ["UPLOADED", "PROCESSING"].includes(current.status)) await new Promise((r) => setTimeout(r, 2000));
    }
    return current;
  };

  const loadJobs = useCallback(async () => {
    try {
      const res = await get("/api/imports");
      setJobs(res.items ?? []);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await get("/api/imports/types");
        setTypes(res.types ?? []);
        setOcr(res.ocr);
        await loadJobs();
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [loadJobs]);

  const def = useMemo(() => types.find((t) => t.key === typeKey), [types, typeKey]);

  const openJob = async (id: string) => {
    setBusy("open");
    setResult(null);
    setEdits({});
    setSelected({});
    setError(null);
    try {
      const fetched = await get(`/api/imports/${id}`);
      setJob(fetched.job);
      const res = { job: await settleImport(fetched.job) };
      setJob(res.job);
      setTab("history");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (!file && !text.trim()) return toast.warning("Choose a file or paste CSV/text first.");
    setBusy("upload");
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("importType", typeKey);
      if (file) form.append("file", file);
      if (text.trim()) form.append("text", text);
      if (title.trim()) form.append("title", title.trim());
      const uploaded = await upload("/api/imports", form);
      setJob(uploaded.job);
      setTab("history");
      const res = { ...uploaded, job: await settleImport(uploaded.job) };
      setJob(res.job);
      setEdits({});
      setSelected({});
      setFile(null);
      setText("");
      setTitle("");
      setTab("history");
      if (res.job.status === "FAILED") setError(res.job.error || "No rows could be read from this file. Check the file and try again, or paste the text by hand.");
      else if (["UPLOADED", "PROCESSING"].includes(res.job.status)) setError("The file is still processing. Reopen this job from history in a moment to check again.");
      else toast.success(`Draft created: ${res.job.rows.length} row(s) need your review. Nothing is saved until you approve.`);
      await loadJobs();
    } catch (e) {
      setError(errorMessage(e));
      await loadJobs();
    } finally {
      setBusy(null);
    }
  };

  const rowData = (row: any) => edits[row.id] ?? row.data;

  const setCell = (row: any, key: string, value: string) => {
    setEdits((prev) => ({ ...prev, [row.id]: { ...(prev[row.id] ?? row.data), [key]: value } }));
  };

  const saveRow = async (row: any) => {
    if (!job) return;
    setBusy(`row-${row.id}`);
    try {
      const updated = await api(`/api/imports/${job.id}/rows/${row.id}`, { method: "PATCH", body: { data: rowData(row) } });
      setJob(updated.job);
      setEdits((prev) => { const n = { ...prev }; delete n[row.id]; return n; });
      toast.success(`Row ${row.row_number} saved.`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const rejectRow = async (row: any) => {
    if (!job) return;
    setBusy(`rej-${row.id}`);
    try {
      const res = await post(`/api/imports/${job.id}/reject-row`, { rowId: row.id });
      setJob(res.job);
      await loadJobs();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const approve = async (onlySelected: boolean) => {
    if (!job) return;
    const draft = job.rows.filter((r: any) => r.status === "DRAFT");
    const rowIds = onlySelected ? draft.filter((r: any) => selected[r.id]).map((r: any) => r.id) : draft.map((r: any) => r.id);
    if (!rowIds.length) return toast.warning("Select at least one draft row.");
    if (!window.confirm(`Approve ${rowIds.length} row(s)? Approved rows become real records in your workspace.`)) return;
    setBusy("approve");
    setError(null);
    try {
      const res = await post(`/api/imports/${job.id}/approve`, { rowIds, includeDuplicates: includeDup });
      setJob(res.job);
      setResult({ approved: res.approved, errors: res.errors, invites: res.invites });
      setSelected({});
      await loadJobs();
      toast.success(`${res.approved} row(s) approved.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const cancelJob = async () => {
    if (!job) return;
    if (!window.confirm("Cancel this import? Draft rows will be rejected. Approved rows stay in your workspace.")) return;
    setBusy("cancel");
    try {
      const res = await post(`/api/imports/${job.id}/cancel`);
      setJob(res.job);
      await loadJobs();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const downloadOriginal = async () => {
    if (!job?.document) return;
    try {
      const res = await fetch(`/api/documents/${job.document.id}/download`, { credentials: "same-origin" });
      if (!res.ok) throw new Error("The original file could not be downloaded.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = job.document.original_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (loading) return <LoadingBlock label="Loading Smart Import Centre…" />;

  const draftRows = job?.rows?.filter((r: any) => r.status === "DRAFT") ?? [];
  const editable = job && ["NEEDS_REVIEW", "PARTIALLY_APPROVED"].includes(job.status);
  const jobDef = job ? types.find((t) => t.key === job.import_type) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Smart Import Centre"
        subtitle="Bring in menus, staff, suppliers, customers, stock, expenses and purchase bills. Every import becomes draft rows for you to check and approve."
        badge={<Badge tone="teal"><Sparkles className="h-3 w-3" /> Review before save</Badge>}
        actions={<HelpLink context="imports" />}
      />

      {ocr && (
        <div className={cx("flex items-start gap-2.5 rounded-[8px] border px-4 py-2.5 text-[12.5px]", ocr.available ? "border-line bg-white text-ink-800" : "border-amber-300 bg-amber-50 text-amber-900")}>
          {ocr.available ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
          <div>
            <p className="font-semibold">{ocr.available ? `Image OCR is ready (${ocr.engine})` : "Image OCR is not available right now"}</p>
            <p className="mt-0.5 opacity-90">{ocr.message} Excel, CSV, a PDF with a text layer, and pasted CSV/text always work.</p>
          </div>
        </div>
      )}
      {ocr?.available && <InfoNote tone="warning">OCR is a reading aid, not a verified source. Check every row and price against the original image before you approve it.</InfoNote>}
      {error && <ErrorBanner message={error} onRetry={() => setError(null)} />}

      <Tabs
        tabs={[{ id: "new", label: "New import" }, { id: "history", label: "Review drafts and history", count: jobs.length }]}
        active={tab}
        onChange={(id) => setTab(id as "new" | "history")}
      />

      {tab === "new" && (
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <Card className="p-3">
            <p className="px-1.5 pb-2 text-[10px] font-bold text-muted">Choose what to import</p>
            <div className="space-y-1">
              {types.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTypeKey(t.key)}
                  className={cx("w-full rounded-[10px] px-3 py-2.5 text-left transition-colors", typeKey === t.key ? "bg-brand-50 ring-1 ring-brand-200" : "hover:bg-canvas")}
                >
                  <p className={cx("text-xs font-semibold", typeKey === t.key ? "text-brand-800" : "text-ink-900")}>{t.label}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">{t.description}</p>
                </button>
              ))}
            </div>
          </Card>

          <div className="min-w-0 space-y-4">
            {def && (
              <SectionCard title={`${def.label} import`} subtitle={def.description} actions={<Badge tone="slate">{def.fields.length} columns</Badge>}>
                <div className="min-w-0 space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="1. Upload a file" hint="Excel (.xlsx/.xls), CSV, PDF with a text layer, or a menu/bill image (OCR). Max 10 MB.">
                      <Input type="file" accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.webp,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                    </Field>
                    <Field label="Title (optional)" hint="Shown in the Document Centre for the original file.">
                      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`e.g. ${def.label} - December 2026`} />
                    </Field>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-muted"><span className="h-px flex-1 bg-line" /> or paste text <span className="h-px flex-1 bg-line" /></div>
                  <Field label="2. Or paste CSV / text" hint="First line can be a header row, e.g. the sample below. Plain OCR-style lines also work for menu and stock.">
                    <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={def.sample} className="font-mono text-xs" />
                  </Field>
                  <div className="rounded-[10px] border border-line bg-canvas p-3">
                    <p className="text-[11px] font-bold text-muted">Sample format</p>
                    <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] text-ink-600">{def.sample}</pre>
                    <ul className="mt-2 space-y-1">
                      {def.notes.map((n: string, i: number) => <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted"><Check className="mt-0.5 h-3 w-3 shrink-0 text-brand-600" /> {n}</li>)}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                    <p className="text-xs text-muted">KAROBIX creates <strong>draft rows</strong> first. You review every row and approve it. Nothing goes live on upload.</p>
                    <Button loading={busy === "upload"} onClick={submit} icon={<FileSpreadsheet className="h-4 w-4" />}>Read file & create drafts</Button>
                  </div>
                </div>
              </SectionCard>
            )}
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          {/* Job list: the stack of documents received. */}
          <section className="kb-panel self-start" aria-label="Import jobs">
            <div className="flex items-baseline justify-between border-b border-line px-4 py-3">
              <h2 className="text-[13.5px] font-semibold text-ink-900">Import jobs</h2>
              <span className="kb-num text-[12px] text-muted">{jobs.length} total</span>
            </div>
            {!jobs.length ? (
              <p className="px-4 py-5 text-[13px] text-muted">No imports yet. Start with "New import".</p>
            ) : (
              <>
                {/* Phones: horizontal job chips so the review area stays above the fold. */}
                <div className="no-scrollbar flex gap-2 overflow-x-auto p-3 lg:hidden">
                  {jobs.map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => openJob(j.id)}
                      className={cx("min-h-[44px] shrink-0 rounded-[7px] border px-3 text-left text-[12px]", job?.id === j.id ? "border-ink-900 bg-ink-900 font-semibold text-white" : "border-line bg-white text-ink-800")}
                    >
                      {types.find((t) => t.key === j.import_type)?.label ?? j.import_type} · {j.row_count}
                    </button>
                  ))}
                </div>
                <div className="hidden max-h-[calc(100dvh-260px)] space-y-0.5 overflow-y-auto p-2 lg:block">
                  {jobs.map((j) => {
                    const active = job?.id === j.id;
                    return (
                      <button key={j.id} type="button" onClick={() => openJob(j.id)} className={cx("w-full border-l-[3px] px-3 py-2.5 text-left transition-colors", active ? "border-brand-500 bg-brand-50/80" : "border-transparent hover:bg-canvas")}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] font-semibold text-ink-900">{types.find((t) => t.key === j.import_type)?.label ?? j.import_type}</span>
                          <Badge tone={STATUS_TONE[j.status] ?? "slate"}>{String(j.status).replace(/_/g, " ").toLowerCase()}</Badge>
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-muted">{j.file_name ?? "Pasted text"} · {j.row_count} row{j.row_count === 1 ? "" : "s"}</p>
                        <p className="text-[11px] text-muted">{fmtDateTime(j.created_at)}</p>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          <div className="min-w-0 space-y-4">
            {!job ? (
              <div className="kb-panel">
                <EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="Choose an import job" description="Open a job from the list to check its draft rows, warnings and confidence scores." />
              </div>
            ) : (
              <>
                <section className="kb-panel kb-panel-primary" aria-labelledby="review-heading">
                  {/* Document identity and actions */}
                  <div className="kb-panel-head">
                    <div className="min-w-0">
                      <p className="kb-kicker">{jobDef?.label ?? job.import_type} · {job.engine ?? "manual"} · {fmtDateTime(job.created_at)} by {job.created_by_name ?? "-"}</p>
                      <h2 id="review-heading" className="mt-0.5 truncate text-[17px] font-bold text-ink-900">{job.file_name ?? "Pasted text"}</h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={STATUS_TONE[job.status] ?? "slate"}>{String(job.status).replace(/_/g, " ").toLowerCase()}</Badge>
                      {job.document && <Button size="sm" variant="secondary" onClick={downloadOriginal} icon={<Download className="h-3.5 w-3.5" />}>Original file</Button>}
                      {editable && <Button size="sm" variant="ghost" loading={busy === "cancel"} onClick={cancelJob} icon={<X className="h-3.5 w-3.5" />}>Cancel import</Button>}
                    </div>
                  </div>

                  {/* Review ledger: figures the reviewer needs before approving */}
                  <dl className="grid grid-cols-2 divide-x divide-line border-b border-line sm:grid-cols-4">
                    {[
                      { l: "Draft rows", v: draftRows.length, note: `${job.rows.length} total` },
                      { l: "Approved", v: job.rows.filter((r: any) => r.status === "APPROVED").length, note: "saved to workspace" },
                      { l: "Needs a look", v: job.rows.filter((r: any) => r.warnings?.length > 0 || r.duplicate_of || r.confidence < 0.6).length, note: "warnings or low confidence" },
                      { l: "Rejected", v: job.rows.filter((r: any) => r.status === "REJECTED").length, note: "not imported" },
                    ].map((m, idx) => (
                      <div key={m.l} className={cx("px-4 py-3", idx > 1 && "border-t border-line sm:border-t-0")}>
                        <dt className="text-[12px] font-medium text-muted">{m.l}</dt>
                        <dd className="kb-num mt-0.5 text-[20px] font-bold leading-tight text-ink-900">{m.v}</dd>
                        <dd className="text-[11px] text-muted">{m.note}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="space-y-3 px-4 pt-3 sm:px-5">
                    {job.error && <InfoNote tone="warning">{job.error}</InfoNote>}
                    {job.target && (
                      <div className="rounded-[8px] border border-brand-200 bg-brand-50/70 px-3.5 py-2.5 text-[12.5px] text-ink-900">
                        <strong>Draft purchase order {job.target.po_number}</strong> was created ({job.target.status.toLowerCase()}). Stock does not change until you confirm goods received. <Link to="/inventory" className="font-semibold text-brand-800 underline underline-offset-2">Open Inventory</Link>
                      </div>
                    )}
                    {job.summary?.notes?.length > 0 && (
                      <ul className="space-y-1 rounded-[8px] border border-line bg-canvas/70 px-3.5 py-2.5">
                        {job.summary.notes.map((n: string, i: number) => <li key={i} className="flex items-start gap-1.5 text-[12px] text-ink-700"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" /> {n}</li>)}
                      </ul>
                    )}
                    {job.summary?.skippedColumns?.length > 0 && (
                      <InfoNote tone="warning">Skipped columns (never read): {job.summary.skippedColumns.join(", ")}.</InfoNote>
                    )}
                  </div>

                  {["UPLOADED", "PROCESSING"].includes(job.status) ? (<div className="p-4 sm:p-5"><InfoNote tone="info">Reading the file in a separate server request. OCR can take up to two minutes. You can leave and reopen this job from history; it resumes from the saved original file.</InfoNote></div>) : job.rows.length === 0 ? (
                    <EmptyState icon={<FileSpreadsheet className="h-5 w-5" />} title="No rows were found" description={job.error ?? "Try pasting the CSV or text by hand."} />
                  ) : (
                    <>
                      {/* Each draft is a card with labelled fields, warnings and row actions. */}
                      <ul className="grid gap-3 p-4 min-[1536px]:grid-cols-2">
                        {job.rows.map((row: any) => {
                          const data = rowData(row);
                          const isDraft = row.status === "DRAFT";
                          const flagged = row.duplicate_of || row.warnings?.length > 0 || row.confidence < 0.6;
                          return (
                            <li key={row.id} className={cx("overflow-hidden rounded-[8px] border", row.status === "REJECTED" ? "border-line opacity-60" : row.status === "ERROR" ? "border-red-300 bg-red-50/50" : flagged && isDraft ? "border-amber-300 bg-amber-50/40" : "border-line bg-white")}>
                              <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
                                <span className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-900">
                                  {isDraft && editable && <input type="checkbox" checked={!!selected[row.id]} onChange={(e) => setSelected((s2) => ({ ...s2, [row.id]: e.target.checked }))} aria-label={`Select row ${row.row_number}`} className="h-4 w-4" />}
                                  Row {row.row_number}
                                </span>
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <Badge tone={confTone(row.confidence)}>{Math.round(row.confidence * 100)}% match</Badge>
                                  <Badge tone={row.status === "APPROVED" ? "green" : row.status === "ERROR" ? "red" : row.status === "REJECTED" ? "slate" : "amber"}>{String(row.status).toLowerCase()}</Badge>
                                </span>
                              </div>
                              <div className="grid grid-cols-1 gap-2.5 px-3 py-3 min-[400px]:grid-cols-2">
                                {(jobDef?.fields ?? []).map((f: any) => (
                                  <label key={f.key} className={cx("block", (f.key === "name" || f.key === "item_name" || f.key === "description") && "min-[400px]:col-span-2")}>
                                    <span className="mb-1 block text-[11.5px] font-medium text-muted">{f.label}{f.required ? " *" : ""}</span>
                                    {isDraft && editable ? (
                                      <Input className="text-[14px]" value={data[f.key] ?? ""} onChange={(e) => setCell(row, f.key, e.target.value)} />
                                    ) : (
                                      <span className="block text-[13.5px] text-ink-900">{data[f.key] || "-"}</span>
                                    )}
                                  </label>
                                ))}
                              </div>
                              {(row.duplicate_of || row.warnings?.length > 0) && (
                                <div className="space-y-1 border-t border-amber-200 bg-amber-50 px-3 py-2">
                                  {row.duplicate_of && <p className="flex items-center gap-1.5 text-[12px] font-semibold text-violet-800"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Possible duplicate of a saved record</p>}
                                  {row.warnings.map((w: string, i: number) => <p key={i} className="flex items-start gap-1.5 text-[12px] text-amber-900"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {w}</p>)}
                                </div>
                              )}
                              {isDraft && editable && (
                                <div className="flex flex-wrap gap-2 border-t border-line px-3 py-2.5">
                                  {edits[row.id] && <Button size="sm" loading={busy === `row-${row.id}`} onClick={() => saveRow(row)} icon={<Check className="h-3.5 w-3.5" />}>Save changes</Button>}
                                  <Button size="sm" variant="secondary" loading={busy === `rej-${row.id}`} onClick={() => rejectRow(row)}>Reject row</Button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>

                    </>
                  )}

                  {/* Approval bar: stays reachable at the bottom of the workspace. */}
                  {editable && draftRows.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas/70 px-4 py-3 sm:px-5">
                      <label className="flex items-center gap-2 text-[12px] text-ink-700">
                        <input type="checkbox" checked={includeDup} onChange={(e) => setIncludeDup(e.target.checked)} className="h-4 w-4" /> Also approve rows flagged as possible duplicates
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" loading={busy === "approve"} disabled={!Object.values(selected).some(Boolean)} onClick={() => approve(true)} icon={<Check className="h-4 w-4" />}>Approve selected ({draftRows.filter((r: any) => selected[r.id]).length})</Button>
                        <Button loading={busy === "approve"} onClick={() => approve(false)} icon={<Check className="h-4 w-4" />}>Approve all drafts ({draftRows.length})</Button>
                      </div>
                    </div>
                  )}
                  {!editable && job.status === "APPROVED" && <div className="border-t border-line px-4 py-3 sm:px-5"><InfoNote tone="success">This import is approved. Its original file is kept in the Document Centre with a logged download history.</InfoNote></div>}
                </section>

                {result && (
                  <div className="kb-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2 text-[14px] font-semibold text-ink-900"><RotateCcw className="h-4 w-4 text-brand-700" aria-hidden="true" /> Approval summary</div>
                    <p className="mt-1.5 text-[13px] text-ink-700"><strong className="kb-num">{result.approved}</strong> row(s) approved and saved to your workspace.</p>
                    {result.errors?.length > 0 && (
                      <div className="mt-3 rounded-[8px] border border-amber-300 bg-amber-50 px-3.5 py-2.5">
                        <p className="text-[12.5px] font-semibold text-amber-900">{result.errors.length} row(s) need attention</p>
                        <ul className="mt-1 space-y-0.5">{result.errors.map((e: any, i: number) => <li key={i} className="text-[12px] text-amber-900">Row {e.rowNumber}: {e.message}</li>)}</ul>
                      </div>
                    )}
                    {result.invites?.length > 0 && (
                      <div className="mt-3 rounded-[8px] border border-line bg-canvas/70 px-3.5 py-3">
                        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-900"><Link2 className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" /> Secure invitation links (share privately with each staff member)</p>
                        <p className="mt-1 text-[12px] text-muted">Each link works once and expires in 7 days. The employee sets their own password. You can create a new link from the Employees page at any time.</p>
                        <div className="mt-2 space-y-1.5">
                          {result.invites.map((inv: any) => {
                            const url = `${window.location.origin}/invite/${inv.token}`;
                            return (
                              <div key={inv.employeeId} className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-line bg-white px-2.5 py-1.5">
                                <span className="truncate text-[12px] text-ink-800">{inv.email}</span>
                                <Button size="sm" variant="secondary" onClick={() => { navigator.clipboard?.writeText(url); toast.success("Invitation link copied."); }}>Copy link</Button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
