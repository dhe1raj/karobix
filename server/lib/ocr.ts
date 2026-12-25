import { existsSync } from "node:fs";
import { resolve } from "node:path";

export interface OcrResult {
  text: string;
  confidence: number; // 0..1
  engine: string;
  warnings: string[];
}

export interface OcrStatus {
  available: boolean;
  engine: string;
  provider: string;
  localReady: boolean;
  externalConfigured: boolean;
  message: string;
}

function paths() {
  const root = process.cwd();
  return {
    workerPath: resolve(root, "node_modules/tesseract.js/src/worker-script/node/index.js"),
    corePath: resolve(root, "node_modules/tesseract.js-core"),
    langPath: resolve(root, "node_modules/@tesseract.js-data/eng/4.0.0_best_int"),
  };
}

function localReady(): boolean {
  const p = paths();
  return existsSync(p.workerPath) && existsSync(p.corePath) && existsSync(p.langPath);
}

function externalProvider(): string | null {
  const provider = (process.env.OCR_PROVIDER ?? "").trim().toLowerCase();
  const key = (process.env.OCR_API_KEY ?? "").trim();
  if (!provider || !key) return null;
  if (["google_vision", "ocr_space", "test_mode"].includes(provider)) return provider;
  return null;
}

export function ocrStatus(): OcrStatus {
  const external = externalProvider();
  const local = localReady();
  const available = local || !!external;
  const engine = external ? external : local ? "tesseract-local" : "none";
  return {
    available,
    engine,
    provider: external ?? "local",
    localReady: local,
    externalConfigured: !!external,
    message: available
      ? external
        ? `Image OCR uses the configured external provider (${external}).`
        : "Image OCR uses the local Tesseract engine. No document leaves this server."
      : "No OCR engine is available. You can still upload Excel, CSV, PDF with a text layer, or paste text by hand.",
  };
}

// Reject data that is not a real image before it reaches the OCR worker.
// A corrupt file can kill the Tesseract worker and, without this check, the server process.
function looksLikeImage(buffer: Buffer): boolean {
  if (buffer.length < 16) return false;
  const png = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const jpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const webp = buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP";
  return png || jpg || webp;
}

async function recognizeLocal(buffer: Buffer): Promise<OcrResult> {
  const p = paths();
  if (!localReady()) {
    throw new Error("Local OCR engine files are missing. Install dependencies or configure OCR_PROVIDER.");
  }
  if (!looksLikeImage(buffer)) {
    throw new Error("The image could not be read. Upload a clear PNG, JPG or WEBP photo.");
  }
  const { createWorker } = await import("tesseract.js");
  let worker: any = null;
  try {
    worker = await createWorker("eng", 1, {
      workerPath: p.workerPath,
      corePath: p.corePath,
      langPath: p.langPath,
      cacheMethod: "none",
      errorHandler: () => {},
    });
    const { data } = await worker.recognize(buffer);
    return { text: String(data.text ?? ""), confidence: Math.max(0, Math.min(1, Number(data.confidence ?? 0) / 100)), engine: "tesseract-local", warnings: [] };
  } catch {
    throw new Error("The image could not be read. Check that the file is a valid photo and try again.");
  } finally {
    if (worker) await worker.terminate().catch(() => {});
  }
}

async function recognizeExternal(provider: string, buffer: Buffer, mime: string): Promise<OcrResult> {
  const key = process.env.OCR_API_KEY ?? "";
  const endpoint = (process.env.OCR_API_ENDPOINT ?? "").trim();
  if (provider === "test_mode") {
    // Deterministic offline stand-in used only for automated tests when explicitly configured.
    return { text: buffer.toString("utf8"), confidence: 0.6, engine: "test_mode", warnings: ["Test-mode OCR was used. Check every row."] };
  }
  if (provider === "google_vision") {
    const url = endpoint || `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requests: [{ image: { content: buffer.toString("base64") }, features: [{ type: "DOCUMENT_TEXT_DETECTION" }] }] }),
    });
    if (!res.ok) throw new Error(`OCR provider failed with status ${res.status}`);
    const json: any = await res.json();
    const text = json?.responses?.[0]?.fullTextAnnotation?.text ?? "";
    const conf = json?.responses?.[0]?.fullTextAnnotation?.pages?.[0]?.confidence;
    return { text, confidence: typeof conf === "number" ? conf : 0.8, engine: "google_vision", warnings: [] };
  }
  // OCR.space
  const url = endpoint || "https://api.ocr.space/parse/image";
  const form = new FormData();
  form.append("apikey", key);
  form.append("language", "eng");
  form.append("isOverlayRequired", "false");
  form.append("file", new Blob([new Uint8Array(buffer)], { type: mime || "image/png" }), "upload.png");
  const res = await fetch(url, { method: "POST", body: form });
  if (!res.ok) throw new Error(`OCR provider failed with status ${res.status}`);
  const json: any = await res.json();
  const text = (json?.ParsedResults ?? []).map((r: any) => r?.ParsedText ?? "").join("\n");
  return { text, confidence: 0.75, engine: "ocr_space", warnings: [] };
}

export async function recognizeImage(buffer: Buffer, mime: string): Promise<OcrResult> {
  const external = externalProvider();
  if (external) return await recognizeExternal(external, buffer, mime);
  return await recognizeLocal(buffer);
}
