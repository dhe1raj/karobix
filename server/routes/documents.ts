import { Hono } from "hono";
import { all, get, tx } from "../db";
import { audit } from "../lib/audit";
import { perm, resolveBranchFilter, type AppEnv } from "../lib/auth";
import { fail, now, optStr } from "../lib/util";
import { documentForTenant, listDocumentAccess, logAccess, readDocument, removeDocumentFile, saveDocument } from "../services/documents";

const documentRoutes = new Hono<AppEnv>();

function assertBranchDocAccess(auth: any, doc: { branch_id: string | null }) {
  if (auth.roleScope === "branch" && doc.branch_id && doc.branch_id !== auth.branchId) {
    fail(403, "This document belongs to another branch", "FORBIDDEN");
  }
}

documentRoutes.get("/api/documents", perm("documents.view", "documents.manage", "imports.view"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const q = (c.req.query("q") ?? "").toLowerCase();
  const category = (c.req.query("category") ?? "").toLowerCase();
  let items = await all<any>(
    `SELECT d.*, (SELECT COUNT(*) FROM document_access_logs l WHERE l.document_id = d.id) AS access_count
       FROM documents d
      WHERE d.tenant_id = ? AND (? IS NULL OR d.branch_id IS NULL OR d.branch_id = ?)
      ORDER BY d.created_at DESC LIMIT 300`,
    auth.tenantId,
    branchId,
    branchId,
  );
  if (category) items = items.filter((d) => String(d.category).toLowerCase() === category);
  if (q) items = items.filter((d) => `${d.title} ${d.original_name} ${d.category}`.toLowerCase().includes(q));
  const categories = [...new Set(items.map((r) => r.category))].sort();
  return c.json({ ok: true, items, categories });
});

documentRoutes.post("/api/documents", perm("documents.manage", "imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const form = await c.req.formData().catch(() => null);
  if (!form) fail(400, "Send the document as multipart form data with a 'file' field", "VALIDATION");
  const file = form.get("file");
  if (!(file instanceof File)) fail(400, "Choose a file to upload", "VALIDATION");
  const buffer = Buffer.from(await file.arrayBuffer());
  const requestedBranch = optStr({ v: form.get("branchId") }, "v", { max: 64 });
  const branchId = auth.roleScope === "branch" ? auth.branchId : requestedBranch;
  if (branchId && !(await get(`SELECT id FROM branches WHERE id = ? AND tenant_id = ?`, branchId, auth.tenantId))) fail(404, "Branch not found", "NOT_FOUND");
  const saved = await saveDocument(auth.tenantId!, {
    branchId,
    title: optStr({ v: form.get("title") }, "v", { max: 160 }),
    category: optStr({ v: form.get("category") }, "v", { max: 40 }) ?? "general",
    source: "upload",
    fileName: file.name || "upload.pdf",
    mimeType: file.type || "application/octet-stream",
    buffer,
    userId: auth.user.id,
    userName: auth.user.name,
  });
  await audit(c, "DOCUMENT_UPLOADED", "document", saved.document.id, { title: saved.document.title, category: saved.document.category, sizeBytes: saved.document.size_bytes, duplicate: saved.duplicate }, branchId);
  return c.json({ ok: true, document: saved.document, duplicate: saved.duplicate }, saved.duplicate ? 200 : 201);
});

documentRoutes.get("/api/documents/:id", perm("documents.view", "documents.manage"), async (c) => {
  const auth = c.get("auth")!;
  const doc = await documentForTenant(auth.tenantId!, c.req.param("id"));
  assertBranchDocAccess(auth, doc);
  return c.json({ ok: true, document: doc, access: await listDocumentAccess(auth.tenantId!, doc.id) });
});

documentRoutes.get("/api/documents/:id/download", perm("documents.view", "documents.manage", "imports.view"), async (c) => {
  const auth = c.get("auth")!;
  const doc = await documentForTenant(auth.tenantId!, c.req.param("id"));
  assertBranchDocAccess(auth, doc);
  const buffer = await readDocument(doc);
  await logAccess(auth.tenantId!, doc.id, auth.user.id, auth.user.name, "DOWNLOAD", c.req.header("x-forwarded-for") ?? null);
  await audit(c, "DOCUMENT_DOWNLOADED", "document", doc.id, { title: doc.title, originalName: doc.original_name }, doc.branch_id);
  const safeName = doc.original_name.replace(/["\r\n]/g, "_");
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": doc.mime_type || "application/octet-stream",
      "content-disposition": `attachment; filename="${safeName}"`,
      "content-length": String(buffer.length),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
});

documentRoutes.get("/api/documents/:id/access", perm("documents.view", "documents.manage"), async (c) => {
  const auth = c.get("auth")!;
  const doc = await documentForTenant(auth.tenantId!, c.req.param("id"));
  assertBranchDocAccess(auth, doc);
  return c.json({ ok: true, items: await listDocumentAccess(auth.tenantId!, doc.id) });
});

documentRoutes.post("/api/documents/:id/view", perm("documents.view", "documents.manage"), async (c) => {
  const auth = c.get("auth")!;
  const doc = await documentForTenant(auth.tenantId!, c.req.param("id"));
  assertBranchDocAccess(auth, doc);
  await logAccess(auth.tenantId!, doc.id, auth.user.id, auth.user.name, "VIEW", c.req.header("x-forwarded-for") ?? null);
  return c.json({ ok: true });
});

/** Remove files that are past their retention date. Metadata stays for the audit trail. */
documentRoutes.post("/api/documents/purge-expired", perm("documents.manage"), async (c) => {
  const auth = c.get("auth")!;
  const branchId = await resolveBranchFilter(auth, c.req.query("branchId"));
  const expired = await all<any>(
    `SELECT * FROM documents WHERE tenant_id = ? AND (? IS NULL OR branch_id = ?) AND retention_until IS NOT NULL AND retention_until <= ?`,
    auth.tenantId, branchId, branchId, now(),
  );
  let purged = 0;
  await tx(async () => {
    for (const doc of expired) {
      await removeDocumentFile(doc);
      await logAccess(auth.tenantId!, doc.id, auth.user.id, auth.user.name, "PURGE", c.req.header("x-forwarded-for") ?? null);
      purged++;
    }
  });
  await audit(c, "DOCUMENTS_PURGED", "document", null, { purged, retentionDays: Number(process.env.DOCUMENT_RETENTION_DAYS || 365) }, branchId);
  return c.json({ ok: true, purged });
});

export default documentRoutes;
