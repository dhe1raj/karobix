import { useCallback, useEffect, useState } from "react";
import { Clock, Download, FileText, FolderOpen, ShieldCheck, Trash2, Upload } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { upload } from "../lib/api";
import { useToast } from "../lib/toast";
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, Select, TableWrap, Td, Th } from "../components/ui";

function fmtBytes(n: number) {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentsPage() {
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState("general");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("q", q.trim());
      if (category) qs.set("category", category);
      const res = await get(`/api/documents${qs.toString() ? `?${qs}` : ""}`);
      setItems(res.items ?? []);
      setCategories(res.categories ?? []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [q, category]);

  useEffect(() => { load(); }, [load]);

  const onUpload = async () => {
    if (!file) return toast.error("Choose a file to upload.");
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (title.trim()) form.append("title", title.trim());
      form.append("category", cat || "general");
      const res = await upload("/api/documents", form);
      toast.success(res.duplicate ? "This file is already in the Document Centre. The existing copy was kept." : "Document uploaded.");
      setFile(null);
      setTitle("");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const download = async (doc: any) => {
    try {
      const res = await fetch(`/api/documents/${doc.id}/download`, { credentials: "same-origin" });
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.original_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Download logged in the access history.");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const openDetail = async (doc: any) => {
    try {
      const res = await get(`/api/documents/${doc.id}`);
      setDetail(res);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const purge = async () => {
    if (!window.confirm("Remove stored files that are past their retention date? The audit metadata stays.")) return;
    try {
      const res = await post("/api/documents/purge-expired");
      toast.success(`${res.purged} expired file(s) purged.`);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Document Centre"
        subtitle="Private, tenant-isolated storage for bills, menus, staff files and onboarding documents. Every download is logged."
        badge={<Badge tone="teal"><FolderOpen className="h-3 w-3" /> {items.length} document(s)</Badge>}
        actions={<Button variant="secondary" size="sm" onClick={purge} icon={<Trash2 className="h-3.5 w-3.5" />}>Purge expired</Button>}
      />

      <InfoNote>
        Files are stored away from the web folder and are only served to signed-in members of your organisation through a checked download link. Allowed: PDF, PNG, JPG, WEBP, XLSX, XLS, CSV and TXT up to 10 MB. Default retention: 365 days.
      </InfoNote>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink-900"><Upload className="h-4 w-4 text-brand-600" /> Upload a document</div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px_1fr_auto] sm:items-end">
          <Field label="File" required><Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
          <Field label="Category">
            <Select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="general">General</option>
              <option value="purchase-bill">Purchase bill</option>
              <option value="menu">Menu</option>
              <option value="staff">Staff record</option>
              <option value="onboarding">Onboarding</option>
              <option value="journal">Journal / voucher</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. December vegetable bills" /></Field>
          <Button loading={busy} onClick={onUpload}>Upload</Button>
        </div>
      </Card>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1"><Field label="Search"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, file name or category" /></Field></div>
        <div className="w-48"><Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field></div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <LoadingBlock label="Loading documents…" />
      ) : !items.length ? (
        <EmptyState icon={<FileText className="h-5 w-5" />} title="No documents yet" description="Upload a bill, menu or staff file to keep it safe and searchable." />
      ) : (
        <Card>
          <TableWrap>
              <thead className="border-b border-line bg-canvas"><tr><Th>Document</Th><Th>Category</Th><Th>Size</Th><Th>Source</Th><Th>Uploaded</Th><Th>Retention until</Th><Th>Access</Th><Th /></tr></thead>
              <tbody className="divide-y divide-line">
                {items.map((d) => (
                  <tr key={d.id}>
                    <Td>
                      <p className="font-semibold text-ink-900">{d.title}</p>
                      <p className="truncate text-[11px] text-muted">{d.original_name} · <span title={d.sha256}>SHA-256 {String(d.sha256).slice(0, 10)}…</span></p>
                    </Td>
                    <Td><Badge tone="slate">{d.category}</Badge></Td>
                    <Td>{fmtBytes(d.size_bytes)}</Td>
                    <Td><span className="text-xs text-muted">{d.source}</span></Td>
                    <Td><span className="text-xs text-muted">{String(d.uploaded_by_name ?? "-")}<br />{String(d.created_at).slice(0, 10)}</span></Td>
                    <Td><span className="inline-flex items-center gap-1 text-xs text-muted"><Clock className="h-3 w-3" /> {d.retention_until ? String(d.retention_until).slice(0, 10) : "-"}</span></Td>
                    <Td><button className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => openDetail(d)}>{d.access_count ?? 0} event(s)</button></Td>
                    <Td>
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => download(d)} icon={<Download className="h-3.5 w-3.5" />}>Download</Button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
        </Card>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.document?.title ?? "Document"} subtitle={detail?.document?.original_name}>
        {detail && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs text-ink-600"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Private to your organisation. Downloads need a signed-in account and are logged.</div>
            <p className="text-xs text-muted">Full SHA-256: <span className="break-all font-mono">{detail.document.sha256}</span></p>
            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-900">Access history</p>
              {!detail.access?.length ? <p className="text-xs text-muted">No access events yet.</p> : (
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-[10px] border border-line p-2">
                  {detail.access.map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-canvas">
                      <span><Badge tone={a.action === "DOWNLOAD" ? "amber" : "slate"}>{a.action}</Badge> <span className="ml-1 text-ink-600">{a.user_name ?? "System"}</span></span>
                      <span className="text-[11px] text-muted">{String(a.created_at).replace("T", " ").slice(0, 16)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
