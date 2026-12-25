import { describe, expect, test } from "bun:test";
import { readBodyWithLimit, readJsonWithLimit } from "../lib/body";
import { MAX_MULTIPART_BYTES, MAX_UPLOAD_BYTES, readMultipartForm, requireUploadFile } from "../lib/upload";

function mockRequest(options: { headers?: Record<string, string>; chunks?: Uint8Array[] }) {
  const chunks = options.chunks ?? [];
  let pulls = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulls >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(chunks[pulls++]);
    },
    cancel() {
      cancelled = true;
    },
  });
  const headers = new Headers(options.headers ?? {});
  const c = {
    req: {
      header: (name: string) => headers.get(name) ?? undefined,
      raw: { body: stream },
    },
  };
  return { c, pulls: () => pulls, cancelled: () => cancelled };
}

describe("bounded request body and multipart limits", () => {
  test("rejects a declared oversized Content-Length before reading any chunk", async () => {
    const mock = mockRequest({
      headers: { "content-length": "100000", "content-type": "multipart/form-data; boundary=x" },
      chunks: [new TextEncoder().encode("small")],
    });
    await expect(readBodyWithLimit(mock.c, 100)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
    expect(mock.pulls()).toBe(0);
  });

  test("rejects chunked bodies without Content-Length at the cap and cancels the stream", async () => {
    const chunk = new Uint8Array(8).fill(65);
    const mock = mockRequest({ chunks: [chunk, chunk, chunk, chunk, chunk] });
    await expect(readBodyWithLimit(mock.c, 20)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
    expect(mock.pulls()).toBe(3);
    expect(mock.cancelled()).toBe(true);
  });

  test("does not trust an understated Content-Length header", async () => {
    const chunks = [new Uint8Array(15).fill(66), new Uint8Array(15).fill(66)];
    const mock = mockRequest({ headers: { "content-length": "15" }, chunks });
    await expect(readBodyWithLimit(mock.c, 20)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
    expect(mock.cancelled()).toBe(true);
  });

  test("rejects malformed Content-Length and over-declared lengths", async () => {
    const malformed = mockRequest({ headers: { "content-length": "12abc" }, chunks: [] });
    await expect(readBodyWithLimit(malformed.c, 20)).rejects.toMatchObject({ status: 400, code: "VALIDATION" });
    const overDeclared = mockRequest({ headers: { "content-length": "200" }, chunks: [new Uint8Array(1)] });
    await expect(readBodyWithLimit(overDeclared.c, 20)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
  });

  test("accepts a legitimate bounded request without Content-Length", async () => {
    const mock = mockRequest({ chunks: [new TextEncoder().encode("hello "), new TextEncoder().encode("world")] });
    expect((await readBodyWithLimit(mock.c, 20)).toString("utf8")).toBe("hello world");
  });

  test("caps JSON auth-style request bodies during parsing", async () => {
    const big = new TextEncoder().encode(JSON.stringify({ email: "a@b.test", password: "x".repeat(500) }));
    const mock = mockRequest({ headers: { "content-type": "application/json" }, chunks: [big] });
    await expect(readJsonWithLimit(mock.c, 100)).rejects.toMatchObject({ status: 413, code: "PAYLOAD_TOO_LARGE" });
  });

  test("rejects malformed multipart form data with a client error", async () => {
    const body = new TextEncoder().encode("this is not a valid multipart body");
    const mock = mockRequest({
      headers: { "content-type": "multipart/form-data; boundary=----karobix" },
      chunks: [body],
    });
    await expect(readMultipartForm(mock.c)).rejects.toMatchObject({ status: 400, code: "VALIDATION" });
  });

  test("multipart body cap includes bounded overhead and rejects files above 10 MB", async () => {
    expect(MAX_MULTIPART_BYTES).toBeGreaterThan(MAX_UPLOAD_BYTES);
    expect(MAX_MULTIPART_BYTES - MAX_UPLOAD_BYTES).toBeLessThanOrEqual(64 * 1024);
    const tooBig = new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], "too-big.txt", { type: "text/plain" });
    expect(() => requireUploadFile(tooBig)).toThrow();
    try {
      requireUploadFile(tooBig);
    } catch (err: any) {
      expect(err.status).toBe(413);
      expect(err.code).toBe("FILE_TOO_LARGE");
    }
  });
});
