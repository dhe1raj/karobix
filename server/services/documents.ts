import { createHash } from "node:crypto";
import { all, get, run } from "../db";
import { fail, now, uid } from "../lib/util";
import { ALLOWED_MIME } from "../lib/extract";
import { MAX_UPLOAD_BYTES } from "../lib/upload";
import { deleteStoredObject, getStoredObject, putStoredObject, uploadRoot } from "../lib/storage";

export const RETENTION_DAYS = Number(process.env.DOCUMENT_RETENTION_DAYS || 365);

export { uploadRoot };

function extFor(name: string, mime: string): string {
  const ext = (name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  if (ext) return ext;
  const mapped = ALLOWED_MIME[mime];
  return mapped || "bin";
}

export interface SaveDocumentInput {
  branchId?: string | null;
  title?: string | null;
  category?: string;
  source: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  userId: string | null;
  userName: string | null;
}

export interface DocumentRow {
  id: string;
  tenant_id: string;
  branch_id: string | null;
  title: string;
  category: string;
  original_name: string;
  stored_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  source: string;
  storage_provider?: string | null;
  storage_bucket?: string | null;
  storage_path?: string | null;
  retention_until: string | null;
  uploaded_by: string | null;
  uploaded_by_name: string | null;
  created_at: string;
}

export async function saveDocument(tenantId: string, input: SaveDocumentInput): Promise<{ document: DocumentRow; duplicate: boolean }> {
  const mime = (input.mimeType || "application/octet-stream").split(";")[0].trim().toLowerCase();
  const fileName = (input.fileName || "upload.bin").replace(/[\\/]/g, "_").slice(0, 180);
  const ext = extFor(fileName, mime);
  const nameKind = kindOf(fileName, mime);
  if (!nameKind) fail(400, "This file type is not allowed. Use PDF, image, Excel, CSV or TXT.", "UNSUPPORTED_FILE");
  if (!input.buffer.length) fail(400, "The file is empty", "VALIDATION");
  if (input.buffer.length > MAX_UPLOAD_BYTES) fail(400, "The file is larger than the 10 MB limit", "FILE_TOO_LARGE");
  validateFileMagic(nameKind, ext, input.buffer);
  const sha256 = createHash("sha256").update(input.buffer).digest("hex");

  const existing = await get<DocumentRow>(`SELECT * FROM documents WHERE tenant_id = ? AND sha256 = ? ORDER BY created_at LIMIT 1`, tenantId, sha256);
  if (existing) return { document: existing, duplicate: true };

  const id = uid();
  const storedName = `${uid()}.${ext}`;
  const stored = await putStoredObject({
    tenantId,
    branchId: input.branchId,
    storedName,
    mimeType: mime,
    buffer: input.buffer,
  });

  const ts = now();
  const retention = new Date(Date.now() + RETENTION_DAYS * 86400000).toISOString();
  await run(
    `INSERT INTO documents (id, tenant_id, branch_id, title, category, original_name, stored_name, mime_type, size_bytes, sha256, source, storage_provider, storage_bucket, storage_path, retention_until, uploaded_by, uploaded_by_name, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, tenantId, input.branchId ?? null, (input.title || fileName).slice(0, 160), input.category || "general", fileName, storedName,
    mime, input.buffer.length, sha256, input.source, stored.provider, stored.bucket, stored.path, retention, input.userId, input.userName, ts,
  );
  await logAccess(tenantId, id, input.userId, input.userName, "UPLOAD");
  const row = (await get<DocumentRow>(`SELECT * FROM documents WHERE id = ?`, id))!;
  return { document: row, duplicate: false };
}

export function validateFileMagic(kind: "pdf" | "image" | "sheet" | "text", ext: string, buf: Buffer): void {
  if (kind === "pdf") {
    if (buf.length < 5 || buf.subarray(0, 5).toString("ascii") !== "%PDF-") {
      fail(400, "File content does not match a valid PDF document", "INVALID_FILE_CONTENT");
    }
    return;
  }
  if (kind === "image") {
    const png = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const jpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const webp = buf.length >= 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    if (!png && !jpg && !webp) {
      fail(400, "File content does not match a valid PNG, JPG or WEBP image", "INVALID_FILE_CONTENT");
    }
    return;
  }
  if (kind === "sheet" && ext === "xlsx") {
    const zip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);
    if (!zip) fail(400, "File content does not match a valid XLSX workbook", "INVALID_FILE_CONTENT");
    return;
  }
  if (kind === "sheet" && ext === "xls") {
    const ole = buf.length >= 8 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
    const textLike = !buf.subarray(0, Math.min(buf.length, 512)).includes(0);
    if (!ole && !textLike) fail(400, "File content does not match a valid XLS file", "INVALID_FILE_CONTENT");
    return;
  }
  if (buf.subarray(0, Math.min(buf.length, 4096)).includes(0)) {
    fail(400, "Text/CSV upload contains invalid binary bytes", "INVALID_FILE_CONTENT");
  }
}

export function kindOf(name: string, mime: string): "pdf" | "image" | "sheet" | "text" | null {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) return "image";
  if (["csv", "xlsx", "xls"].includes(ext) || mime.includes("spreadsheet") || mime.includes("ms-excel") || mime === "text/csv") return "sheet";
  if (mime === "text/plain" || ext === "txt") return "text";
  return null;
}

export async function readDocument(doc: DocumentRow): Promise<Buffer> {
  return await getStoredObject(doc);
}

export async function removeDocumentFile(doc: DocumentRow): Promise<void> {
  await deleteStoredObject(doc);
}

export async function logAccess(
  tenantId: string,
  documentId: string,
  userId: string | null,
  userName: string | null,
  action: "UPLOAD" | "VIEW" | "DOWNLOAD" | "UPDATE" | "DELETE" | "PURGE",
  ip?: string | null,
): Promise<void> {
  await run(
    `INSERT INTO document_access_logs (id, tenant_id, document_id, user_id, user_name, action, ip, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    uid(), tenantId, documentId, userId, userName, action, ip ?? null, now(),
  );
}

export async function documentForTenant(tenantId: string, id: string): Promise<DocumentRow> {
  const doc = await get<DocumentRow>(`SELECT * FROM documents WHERE id = ? AND tenant_id = ?`, id, tenantId);
  if (!doc) fail(404, "Document not found", "NOT_FOUND");
  return doc;
}

export async function listDocumentAccess(tenantId: string, documentId: string) {
  await documentForTenant(tenantId, documentId);
  return await all(`SELECT id, user_name, action, ip, created_at FROM document_access_logs WHERE tenant_id = ? AND document_id = ? ORDER BY created_at DESC LIMIT 100`, tenantId, documentId);
}
