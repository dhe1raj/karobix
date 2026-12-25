import { HttpError, fail } from "./util";

/**
 * Read a request body into memory with a hard cap enforced during streaming.
 * Content-Length is checked first, but the byte count is still enforced for
 * missing, chunked or understated headers. The stream is cancelled as soon as
 * the cap is crossed so oversized uploads are not drained or buffered further.
 */
export async function readBodyWithLimit(c: any, maxBytes: number, label = "Request body"): Promise<Buffer> {
  const declared = c.req.header("content-length");
  if (declared !== undefined) {
    const raw = String(declared).trim();
    if (!/^\d+$/.test(raw)) fail(400, "Invalid Content-Length header", "VALIDATION");
    const length = Number(raw);
    if (!Number.isSafeInteger(length)) fail(400, "Invalid Content-Length header", "VALIDATION");
    if (length > maxBytes) {
      try { await c.req.raw.body?.cancel(); } catch {}
      fail(413, `${label} is larger than the allowed limit`, "PAYLOAD_TOO_LARGE", { maxBytes });
    }
  }

  const stream = c.req.raw.body;
  if (!stream) return Buffer.alloc(0);
  const reader = stream.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.byteLength) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch {}
        fail(413, `${label} is larger than the allowed limit`, "PAYLOAD_TOO_LARGE", { maxBytes });
      }
      chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    try { await reader.cancel(); } catch {}
    fail(400, "The request body could not be read", "INVALID_BODY");
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return Buffer.concat(chunks, total);
}

/** Parse a small JSON request body with a hard streaming size cap. */
export async function readJsonWithLimit(c: any, maxBytes = 16 * 1024): Promise<any> {
  const raw = await readBodyWithLimit(c, maxBytes, "Request body");
  if (!raw.length) return {};
  try {
    const parsed = JSON.parse(raw.toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
