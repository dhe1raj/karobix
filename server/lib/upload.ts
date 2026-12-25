import { readBodyWithLimit } from "./body";
import { fail } from "./util";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
// Room for multipart boundaries and short text fields (title, category, etc.).
export const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;
export const MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + MAX_MULTIPART_OVERHEAD_BYTES;

/**
 * Parse a multipart/form-data request only after a bounded streaming read.
 * Host runtime formData() would otherwise buffer an unlimited request body
 * before service-level file checks run. Malformed multipart input fails 400.
 */
export async function readMultipartForm(c: any): Promise<any> {
  const contentType = c.req.header("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(contentType) || !/boundary=/i.test(contentType)) {
    fail(400, "Send the document as multipart form data with a 'file' field", "VALIDATION");
  }
  const raw = await readBodyWithLimit(c, MAX_MULTIPART_BYTES, "Upload");
  let form: any;
  try {
    form = await new Response(raw, { headers: { "content-type": contentType } }).formData();
  } catch {
    fail(400, "Invalid form upload", "VALIDATION");
  }
  return form;
}

/** Return a multipart file only when it is within the 10 MB file limit. */
export function requireUploadFile(value: unknown): File {
  if (!(value instanceof File)) fail(400, "Choose a file to upload", "VALIDATION");
  if (value.size > MAX_UPLOAD_BYTES) {
    fail(413, "The file is larger than the 10 MB limit", "FILE_TOO_LARGE", { maxFileBytes: MAX_UPLOAD_BYTES });
  }
  return value;
}
