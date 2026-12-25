import { Hono } from "hono";
import { all, get, run, tx } from "../db";
import { audit } from "../lib/audit";
import { perm, requireBranch, type AppEnv, type Auth } from "../lib/auth";
import { fail, HttpError, now, optStr, reqBool, safeJson, uid } from "../lib/util";
import { extractFile, extractFromText, type Extracted } from "../lib/extract";
import { ocrStatus } from "../lib/ocr";
import {
  IMPORT_TYPES, IMPORT_TYPE_KEYS, commitPurchaseInvoice, commitRow, parseExtracted, validateDraftRow,
  type CommitContext, type ImportTypeDef, type ImportTypeKey,
} from "../lib/import-types";
import { documentForTenant, readDocument, saveDocument } from "../services/documents";
import { readJsonWithLimit } from "../lib/body";
import { readMultipartForm, requireUploadFile } from "../lib/upload";

const importRoutes = new Hono<AppEnv>();

function typeDef(raw: unknown) {
  const key = String(raw ?? "") as ImportTypeKey;
  const def = IMPORT_TYPES[key];
  if (!def) fail(400, `Unknown import type. Use one of: ${IMPORT_TYPE_KEYS.join(", ")}`, "VALIDATION");
  return def;
}

async function jobView(jobId: string, tenantId: string) {
  const job = await get<any>(`SELECT * FROM import_jobs WHERE id = ? AND tenant_id = ?`, jobId, tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  const engine = typeof job.engine === "string" && job.engine.startsWith("processing:") ? "processing" : job.engine;
  const rows = (await all<any>(`SELECT * FROM import_rows WHERE job_id = ? ORDER BY row_number`, jobId)).map((r) => ({
    ...r,
    data: safeJson(r.data_json, {}),
    warnings: safeJson(r.warnings_json, []),
  }));
  const summary = safeJson(job.summary_json, {});
  const document = job.document_id ? await get<any>(`SELECT id, title, original_name, mime_type, size_bytes, sha256 FROM documents WHERE id = ?`, job.document_id) ?? null : null;
  const target = job.target_id && job.import_type === "purchase_invoices" ? await get<any>(`SELECT id, po_number, status, total_paise FROM purchase_orders WHERE id = ?`, job.target_id) ?? null : null;
  return { ...job, engine, summary, rows, document, target };
}

function assertImportBranch(auth: Auth, job: { branch_id?: string | null }) {
  if (auth.roleScope === "branch" && job.branch_id && job.branch_id !== auth.branchId) fail(403, "This import belongs to another branch", "FORBIDDEN");
}

const OCR_ENGINES = new Set(["tesseract-local", "google_vision", "ocr_space"]);
const MAX_IMPORT_ROWS = 1000;
// A processing request that was killed by the hosting timeout can be reclaimed after this lease window.
const PROCESSING_STALE_MS = 150000;

async function prepareDrafts(def: ImportTypeDef, tenantId: string, extracted: Extracted) {
  if (extracted.kind === "lines" && !extracted.lines.length) {
    throw new Error(extracted.warnings[0] || "No text could be extracted from this file. Paste the text by hand instead.");
  }
  const parsed = parseExtracted(def, extracted);
  if (parsed.rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`This import has ${parsed.rows.length} rows. Split it into files of ${MAX_IMPORT_ROWS} rows or fewer and try again.`);
  }
  const allRows = parsed.rows;
  const drafts = await Promise.all(allRows.map(async (r, i) => {
    const v = await validateDraftRow(def, tenantId, r, allRows);
    v.rowNumber = i + 1;
    return v;
  }));
  const ocr = OCR_ENGINES.has(extracted.engine) || extracted.engine === "test_mode";
  const notes = [...extracted.warnings, ...parsed.notes];
  if (ocr && !notes.some((n) => /OCR/i.test(n))) {
    notes.push("OCR text can misread names, prices and quantities. Check every row against the original image before approving.");
  }
  const summary = {
    totalRows: drafts.length,
    duplicateRows: drafts.filter((d) => d.duplicateOf).length,
    lowConfidenceRows: drafts.filter((d) => d.confidence < 0.6).length,
    skippedColumns: parsed.skippedColumns,
    notes,
    ocr,
  };
  return { drafts, summary };
}

importRoutes.get("/api/imports/types", perm("imports.view", "imports.manage"), (c) => {
  const types = IMPORT_TYPE_KEYS.map((k) => {
    const d = IMPORT_TYPES[k];
    return { key: d.key, label: d.label, description: d.description, fields: d.fields, sample: d.sample, notes: d.notes };
  });
  return c.json({ ok: true, types, ocr: ocrStatus() });
});

importRoutes.get("/api/imports", perm("imports.view", "imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const type = c.req.query("type") ?? null;
  const branchId = auth.roleScope === "branch" ? auth.branchId : null;
  const items = (await all<any>(
    `SELECT j.*, (SELECT COUNT(*) FROM import_rows r WHERE r.job_id = j.id) AS row_count,
            (SELECT COUNT(*) FROM import_rows r WHERE r.job_id = j.id AND r.status = 'DRAFT') AS draft_count,
            (SELECT COUNT(*) FROM import_rows r WHERE r.job_id = j.id AND r.status = 'APPROVED') AS approved_count
       FROM import_jobs j WHERE j.tenant_id = ? AND (? IS NULL OR j.branch_id IS NULL OR j.branch_id = ?) AND (? IS NULL OR j.import_type = ?) ORDER BY j.created_at DESC LIMIT 100`,
    auth.tenantId, branchId, branchId, type, type,
  )).map((j) => ({ ...j, summary: safeJson(j.summary_json, {}) }));
  return c.json({ ok: true, items });
});

importRoutes.post("/api/imports", perm("imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const ct = c.req.header("content-type") ?? "";
  let importTypeRaw: unknown;
  let text: string | null = null;
  let file: File | null = null;
  let branchId: string | null = null;
  let title: string | null = null;
  if (ct.includes("multipart/form-data")) {
    const form = await readMultipartForm(c);
    importTypeRaw = form.get("importType");
    const f = form.get("file");
    if (f instanceof File && f.size > 0) file = requireUploadFile(f);
    text = optStr({ v: form.get("text") }, "v", { max: 200000 });
    branchId = optStr({ v: form.get("branchId") }, "v", { max: 64 });
    title = optStr({ v: form.get("title") }, "v", { max: 160 });
  } else {
    const body = await readJsonWithLimit(c, 512 * 1024);
    importTypeRaw = body.importType;
    text = typeof body.text === "string" ? body.text.slice(0, 200000) : null;
    branchId = optStr(body, "branchId", { max: 64 });
    title = optStr(body, "title", { max: 160 });
  }
  const def = typeDef(importTypeRaw);
  if (!file && !text?.trim()) fail(400, "Add a file or paste text to import", "VALIDATION");
  if (branchId) branchId = await requireBranch(auth, branchId);
  else if (auth.roleScope === "branch") branchId = await requireBranch(auth);

  const ts = now();
  let documentId: string | null = null;
  let sourceType: "file" | "text" = "text";
  let fileName: string | null = null;
  let mimeType: string | null = null;
  let buffer: Buffer | null = null;
  const jobId = uid();
  let jobInserted = false;

  try {
    if (file) {
      sourceType = "file";
      fileName = file.name || `upload.${def.key}`;
      mimeType = file.type || "application/octet-stream";
      buffer = Buffer.from(await file.arrayBuffer());
      const saved = await saveDocument(auth.tenantId!, {
        branchId, title: title || fileName, category: `import-${def.key}`, source: "smart-import",
        fileName: fileName!, mimeType: mimeType!, buffer, userId: auth.user.id, userName: auth.user.name,
      });
      documentId = saved.document.id;
      // File extraction (OCR, PDF, Excel) runs in POST /api/imports/:id/process, never inside the upload request.
      await run(
        `INSERT INTO import_jobs (id, tenant_id, branch_id, import_type, source_type, status, document_id, file_name, mime_type, engine, raw_text, summary_json, created_by, created_by_name, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        jobId, auth.tenantId, branchId, def.key, sourceType, "UPLOADED", documentId, fileName, mimeType, null, null, "{}", auth.user.id, auth.user.name, ts, ts,
      );
      jobInserted = true;
      await audit(c, "IMPORT_UPLOADED", "import_job", jobId, { importType: def.key, sourceType, queued: true, documentId, fileName }, branchId);
      return c.json({ ok: true, processing: true, job: await jobView(jobId, auth.tenantId!) }, 202);
    }

    const extracted = extractFromText(text ?? "");
    const prepared = await prepareDrafts(def, auth.tenantId!, extracted);
    const { drafts, summary } = prepared;
    await tx(async () => {
      await run(
        `INSERT INTO import_jobs (id, tenant_id, branch_id, import_type, source_type, status, document_id, file_name, mime_type, engine, raw_text, summary_json, created_by, created_by_name, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        jobId, auth.tenantId, branchId, def.key, sourceType, drafts.length ? "NEEDS_REVIEW" : "FAILED", documentId, fileName, mimeType,
        extracted.engine, (extracted.text ?? "").slice(0, 20000), JSON.stringify(summary), auth.user.id, auth.user.name, ts, ts,
      );
      if (!drafts.length) await run(`UPDATE import_jobs SET error = ? WHERE id = ?`, "No rows were found. Check the file or paste the text by hand.", jobId);
      for (const d of drafts) {
        await run(
          `INSERT INTO import_rows (id, job_id, tenant_id, row_number, data_json, confidence, warnings_json, status, duplicate_of, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          uid(), jobId, auth.tenantId, d.rowNumber, JSON.stringify(d.data), d.confidence, JSON.stringify(d.warnings), "DRAFT", d.duplicateOf, ts, ts,
        );
      }
    });
    jobInserted = true;
    await audit(c, "IMPORT_UPLOADED", "import_job", jobId, { importType: def.key, sourceType, engine: extracted.engine, rows: drafts.length, duplicates: summary.duplicateRows, documentId }, branchId);
    return c.json({ ok: true, job: await jobView(jobId, auth.tenantId!) }, 201);
  } catch (e) {
    const message = e instanceof Error ? e.message : "The file could not be read";
    if (!jobInserted) {
      // Record a failed job so the user sees exactly what went wrong. A valid uploaded file stays in the Document Centre.
      await run(
        `INSERT INTO import_jobs (id, tenant_id, branch_id, import_type, source_type, status, document_id, file_name, mime_type, engine, error, created_by, created_by_name, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        jobId, auth.tenantId, branchId, def.key, sourceType, "FAILED", documentId, fileName, mimeType, ocrStatus().engine, message.slice(0, 400), auth.user.id, auth.user.name, ts, ts,
      );
      await audit(c, "IMPORT_FAILED", "import_job", jobId, { importType: def.key, error: message.slice(0, 200) }, branchId);
    }
    fail(422, message, "EXTRACTION_FAILED", { jobId });
  }
});

importRoutes.get("/api/imports/:id", perm("imports.view", "imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const job = await get<any>(`SELECT id, branch_id FROM import_jobs WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  assertImportBranch(auth, job);
  return c.json({ ok: true, job: await jobView(job.id, auth.tenantId!) });
});

// Process one queued file import. The upload request only stores the private file and returns 202.
// Polling this endpoint from the browser drives OCR/heavy parsing without an always-running worker.
importRoutes.post("/api/imports/:id/process", perm("imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  let job = await get<any>(`SELECT * FROM import_jobs WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  assertImportBranch(auth, job);
  if (!["UPLOADED", "PROCESSING"].includes(job.status)) {
    return c.json({ ok: true, processing: false, job: await jobView(job.id, auth.tenantId!) });
  }
  const def = typeDef(job.import_type);
  const ts = now();
  let claim: string | null = null;
  if (job.status === "UPLOADED") {
    const candidate = `processing:${uid()}`;
    const claimed = await run(
      `UPDATE import_jobs SET status = 'PROCESSING', engine = ?, updated_at = ? WHERE id = ? AND tenant_id = ? AND status = 'UPLOADED'`,
      candidate, ts, job.id, auth.tenantId,
    );
    if (claimed.changes === 1) {
      claim = candidate;
      job = { ...job, status: "PROCESSING", engine: candidate, updated_at: ts };
    }
  } else {
    const updatedAt = String(job.updated_at ?? "");
    const age = Date.now() - new Date(updatedAt).getTime();
    if (Number.isFinite(age) && age > PROCESSING_STALE_MS) {
      const candidate = `processing:${uid()}`;
      const claimed = await run(
        `UPDATE import_jobs SET engine = ?, updated_at = ? WHERE id = ? AND tenant_id = ? AND status = 'PROCESSING' AND updated_at = ?`,
        candidate, ts, job.id, auth.tenantId, updatedAt,
      );
      if (claimed.changes === 1) {
        claim = candidate;
        job = { ...job, engine: candidate, updated_at: ts };
      }
    }
  }

  if (!claim) {
    // Another request already holds the processing lease. The caller polls again until it finishes or the lease goes stale.
    const current = await jobView(job.id, auth.tenantId!);
    return c.json({ ok: true, processing: ["UPLOADED", "PROCESSING"].includes(current.status), job: current }, 202);
  }

  try {
    let extracted: Extracted;
    if (job.document_id) {
      const doc = await documentForTenant(auth.tenantId!, job.document_id);
      const buffer = await readDocument(doc);
      extracted = await extractFile({ name: doc.original_name, mime: doc.mime_type, buffer });
    } else {
      extracted = extractFromText(job.raw_text ?? "");
    }
    const { drafts, summary } = await prepareDrafts(def, auth.tenantId!, extracted);
    const finalStatus = drafts.length ? "NEEDS_REVIEW" : "FAILED";
    const errorMessage = drafts.length ? null : "No rows were found. Check the file or paste the text by hand.";
    await tx(async () => {
      const owned = await get<any>(
        `SELECT id FROM import_jobs WHERE id = ? AND tenant_id = ? AND status = 'PROCESSING' AND engine = ?`,
        job.id, auth.tenantId, claim,
      );
      if (!owned) fail(409, "This import is no longer assigned to this processing request", "INVALID_STATE");
      const existing = await get<{ c: number }>(`SELECT COUNT(*) AS c FROM import_rows WHERE job_id = ?`, job.id);
      if ((existing?.c ?? 0) > 0) fail(409, "Import rows already exist for this job", "INVALID_STATE");
      for (const d of drafts) {
        await run(
          `INSERT INTO import_rows (id, job_id, tenant_id, row_number, data_json, confidence, warnings_json, status, duplicate_of, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          uid(), job.id, auth.tenantId, d.rowNumber, JSON.stringify(d.data), d.confidence, JSON.stringify(d.warnings), "DRAFT", d.duplicateOf, now(), now(),
        );
      }
      const finished = await run(
        `UPDATE import_jobs SET status = ?, engine = ?, raw_text = ?, summary_json = ?, error = ?, updated_at = ? WHERE id = ? AND tenant_id = ? AND status = 'PROCESSING' AND engine = ?`,
        finalStatus, extracted.engine, (extracted.text ?? "").slice(0, 20000), JSON.stringify(summary), errorMessage, now(), job.id, auth.tenantId, claim,
      );
      if (finished.changes !== 1) fail(409, "This import was cancelled or reassigned while it was being processed", "INVALID_STATE");
    });
    await audit(c, "IMPORT_PROCESSED", "import_job", job.id, { importType: def.key, sourceType: job.source_type, engine: extracted.engine, rows: drafts.length, duplicates: summary.duplicateRows, documentId: job.document_id }, job.branch_id);
    return c.json({ ok: true, processing: false, job: await jobView(job.id, auth.tenantId!) });
  } catch (e) {
    if (e instanceof HttpError && e.code === "INVALID_STATE") {
      return c.json({ ok: true, processing: ["UPLOADED", "PROCESSING"].includes((await get<any>(`SELECT status FROM import_jobs WHERE id = ? AND tenant_id = ?`, job.id, auth.tenantId))?.status), job: await jobView(job.id, auth.tenantId!) }, 202);
    }
    const message = e instanceof Error ? e.message : "The file could not be read";
    await run(
      `UPDATE import_jobs SET status = 'FAILED', engine = ?, error = ?, updated_at = ? WHERE id = ? AND tenant_id = ? AND engine = ?`,
      "failed", message.slice(0, 400), now(), job.id, auth.tenantId, claim,
    );
    await audit(c, "IMPORT_FAILED", "import_job", job.id, { importType: def.key, error: message.slice(0, 200) }, job.branch_id);
    return c.json({ ok: true, processing: false, job: await jobView(job.id, auth.tenantId!) });
  }
});

importRoutes.patch("/api/imports/:id/rows/:rowId", perm("imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const job = await get<any>(`SELECT * FROM import_jobs WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  assertImportBranch(auth, job);
  if (!["NEEDS_REVIEW", "PARTIALLY_APPROVED"].includes(job.status)) fail(409, "This import is closed and cannot be edited", "INVALID_STATE");
  const row = await get<any>(`SELECT * FROM import_rows WHERE id = ? AND job_id = ? AND tenant_id = ?`, c.req.param("rowId"), job.id, auth.tenantId);
  if (!row) fail(404, "Draft row not found", "NOT_FOUND");
  if (row.status !== "DRAFT") fail(409, "Only draft rows can be edited", "INVALID_STATE");
  const body = await c.req.json().catch(() => ({}));
  const def = IMPORT_TYPES[job.import_type as ImportTypeKey];
  if (!def) fail(400, "Unknown import type", "VALIDATION");
  const current = safeJson<Record<string, string>>(row.data_json, {});
  const raw: Record<string, string> = { ...current };
  const patch = body.data ?? body;
  for (const f of def.fields) {
    if (patch[f.key] !== undefined) raw[f.key] = String(patch[f.key] ?? "").trim();
  }
  const allRows = (await all<any>(`SELECT data_json FROM import_rows WHERE job_id = ? ORDER BY row_number`, job.id)).map((r) => ({ data: safeJson<Record<string, string>>(r.data_json, {}) }));
  const validated = await validateDraftRow(def, auth.tenantId!, { data: raw, confidence: 1, warnings: [] }, allRows as any);
  await run(`UPDATE import_rows SET data_json = ?, confidence = ?, warnings_json = ?, duplicate_of = ?, updated_at = ? WHERE id = ?`, JSON.stringify(validated.data), validated.confidence, JSON.stringify(validated.warnings), validated.duplicateOf, now(), row.id);
  return c.json({ ok: true, job: await jobView(job.id, auth.tenantId!) });
});

importRoutes.post("/api/imports/:id/reject-row", perm("imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const job = await get<any>(`SELECT * FROM import_jobs WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  assertImportBranch(auth, job);
  if (!["NEEDS_REVIEW", "PARTIALLY_APPROVED"].includes(job.status)) fail(409, "This import is closed", "INVALID_STATE");
  const body = await c.req.json().catch(() => ({}));
  const rowId = String(body.rowId ?? "");
  const row = await get<any>(`SELECT * FROM import_rows WHERE id = ? AND job_id = ? AND tenant_id = ?`, rowId, job.id, auth.tenantId);
  if (!row) fail(404, "Draft row not found", "NOT_FOUND");
  if (row.status !== "DRAFT") fail(409, "Only draft rows can be rejected", "INVALID_STATE");
  await run(`UPDATE import_rows SET status = 'REJECTED', updated_at = ? WHERE id = ?`, now(), row.id);
  const remaining = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM import_rows WHERE job_id = ? AND status = 'DRAFT'`, job.id))?.c ?? 0;
  const approved = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM import_rows WHERE job_id = ? AND status = 'APPROVED'`, job.id))?.c ?? 0;
  if (remaining === 0) await run(`UPDATE import_jobs SET status = ?, updated_at = ? WHERE id = ?`, approved > 0 ? "APPROVED" : "CANCELLED", now(), job.id);
  return c.json({ ok: true, job: await jobView(job.id, auth.tenantId!) });
});

importRoutes.post("/api/imports/:id/cancel", perm("imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const job = await get<any>(`SELECT * FROM import_jobs WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  assertImportBranch(auth, job);
  if (["APPROVED"].includes(job.status)) fail(409, "An approved import cannot be cancelled", "INVALID_STATE");
  await run(`UPDATE import_rows SET status = 'REJECTED', updated_at = ? WHERE job_id = ? AND status = 'DRAFT'`, now(), job.id);
  await run(`UPDATE import_jobs SET status = 'CANCELLED', updated_at = ? WHERE id = ?`, now(), job.id);
  await audit(c, "IMPORT_CANCELLED", "import_job", job.id, { importType: job.import_type });
  return c.json({ ok: true, job: await jobView(job.id, auth.tenantId!) });
});

importRoutes.post("/api/imports/:id/approve", perm("imports.manage"), async (c) => {
  const auth = c.get("auth")!;
  const job = await get<any>(`SELECT * FROM import_jobs WHERE id = ? AND tenant_id = ?`, c.req.param("id"), auth.tenantId);
  if (!job) fail(404, "Import job not found", "NOT_FOUND");
  assertImportBranch(auth, job);
  if (!["NEEDS_REVIEW", "PARTIALLY_APPROVED"].includes(job.status)) fail(409, "This import is not open for approval", "INVALID_STATE");
  const body = await c.req.json().catch(() => ({}));
  const def = IMPORT_TYPES[job.import_type as ImportTypeKey];
  if (!def) fail(400, "Unknown import type", "VALIDATION");
  const includeDuplicates = reqBool(body.includeDuplicates);
  const rowIds: string[] | null = Array.isArray(body.rowIds) ? body.rowIds.map(String) : null;
  const allRows = await all<any>(`SELECT * FROM import_rows WHERE job_id = ? ORDER BY row_number`, job.id);
  let targets = allRows.filter((r) => r.status === "DRAFT");
  if (rowIds) targets = targets.filter((r) => rowIds.includes(r.id));
  if (!targets.length) fail(400, "Select at least one draft row to approve", "VALIDATION");

  const ctx: CommitContext = {
    tenantId: auth.tenantId!, branchId: job.branch_id ?? null, userId: auth.user.id, userName: auth.user.name,
    jobId: job.id, documentId: job.document_id ?? null,
  };
  const errors: { rowId: string; rowNumber: number; message: string }[] = [];
  const invites: { employeeId: string; email: string; token: string }[] = [];
  let approved = 0;

  const markError = async (row: any, message: string) => {
    errors.push({ rowId: row.id, rowNumber: row.row_number, message });
    const warnings = safeJson<string[]>(row.warnings_json, []);
    if (!warnings.includes(message)) warnings.push(message);
    await run(`UPDATE import_rows SET status = 'ERROR', warnings_json = ?, updated_at = ? WHERE id = ?`, JSON.stringify(warnings), now(), row.id);
  };
  const markApproved = async (rowId: string, targetId: string | null) => {
    await run(`UPDATE import_rows SET status = 'APPROVED', target_id = ?, updated_at = ? WHERE id = ?`, targetId, now(), rowId);
    approved++;
  };

  const candidates: { row: any; data: Record<string, string> }[] = [];
  for (const row of targets) {
    const data = safeJson<Record<string, string>>(row.data_json, {});
    if (row.duplicate_of && !includeDuplicates) continue; // flagged duplicates stay in draft for the user to edit or reject
    const missing = def.fields.filter((f) => f.required && !String(data[f.key] ?? "").trim());
    if (missing.length) {
      await markError(row, `Not approved: ${missing.map((f) => f.label).join(", ")} required`);
      continue;
    }
    candidates.push({ row, data });
  }

  if (!candidates.length && !errors.length) fail(400, "The selected rows are duplicates. Edit them, reject them, or approve with includeDuplicates.", "VALIDATION");

  if (def.key === "purchase_invoices" && candidates.length) {
    try {
      const poId = await commitPurchaseInvoice(ctx, candidates.map((c) => ({ id: c.row.id, data: c.data })));
      await tx(async () => {
        for (const c of candidates) await markApproved(c.row.id, poId);
        await run(`UPDATE import_jobs SET target_id = ?, updated_at = ? WHERE id = ?`, poId, now(), job.id);
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Purchase order could not be created";
      for (const c of candidates) await markError(c.row, message);
    }
  } else {
    for (const c of candidates) {
      try {
        const outcome = await tx(async () => await commitRow(def, ctx, c.data, [c.row.id]));
        await markApproved(c.row.id, outcome.targetId);
        if (outcome.invites?.length) invites.push(...outcome.invites);
      } catch (e) {
        await markError(c.row, e instanceof Error ? e.message : "Row could not be saved");
      }
    }
  }

  const remaining = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM import_rows WHERE job_id = ? AND status = 'DRAFT'`, job.id))?.c ?? 0;
  const approvedTotal = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM import_rows WHERE job_id = ? AND status = 'APPROVED'`, job.id))?.c ?? 0;
  const status = approvedTotal > 0 && remaining === 0 ? "APPROVED" : approvedTotal > 0 ? "PARTIALLY_APPROVED" : "NEEDS_REVIEW";
  const summary = safeJson<any>(job.summary_json, {});
  if (invites.length) summary.invites = [...(summary.invites ?? []), ...invites.map((i) => ({ employeeId: i.employeeId, email: i.email }))];
  const errorText = errors.length ? `${errors.length} row(s) need attention` : null;
  if (approvedTotal > 0) {
    await run(`UPDATE import_jobs SET status = ?, summary_json = ?, error = ?, updated_at = ?, approved_at = ?, approved_by = ? WHERE id = ?`, status, JSON.stringify(summary), errorText, now(), now(), auth.user.id, job.id);
  } else {
    await run(`UPDATE import_jobs SET status = ?, summary_json = ?, error = ?, updated_at = ? WHERE id = ?`, status, JSON.stringify(summary), errorText, now(), job.id);
  }
  await audit(c, "IMPORT_APPROVED", "import_job", job.id, { importType: def.key, approved, errors: errors.length, targetId: job.import_type === "purchase_invoices" ? (await get<any>(`SELECT target_id FROM import_jobs WHERE id = ?`, job.id))?.target_id ?? null : null }, job.branch_id);
  return c.json({ ok: true, approved, errors, invites, job: await jobView(job.id, auth.tenantId!) });
});

export default importRoutes;
