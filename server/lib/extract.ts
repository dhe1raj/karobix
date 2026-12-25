import * as XLSX from "xlsx";
import { recognizeImage, ocrStatus } from "./ocr";

export type Extracted =
  | { kind: "table"; rows: Record<string, string>[]; text: string; engine: string; confidence: number; warnings: string[] }
  | { kind: "lines"; lines: string[]; text: string; engine: string; confidence: number; warnings: string[] };

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "text/csv": "csv",
  "application/csv": "csv",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/plain": "txt",
};

export function kindFromName(name: string, mime: string): "pdf" | "image" | "sheet" | "text" | null {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) return "image";
  if (["csv", "xlsx", "xls"].includes(ext) || mime.includes("spreadsheet") || mime.includes("ms-excel") || mime === "text/csv") return "sheet";
  if (mime === "text/plain" || ext === "txt") return "text";
  return null;
}

function toTable(rows: string[][]): Record<string, string>[] {
  const headerIdx = rows.findIndex((r) => r.filter((c) => String(c ?? "").trim() !== "").length >= 2);
  if (headerIdx < 0) return [];
  const headers = rows[headerIdx].map((h) => normHeader(String(h ?? "")));
  const out: Record<string, string>[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((c) => String(c ?? "").trim() !== "")) continue;
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (!h) return;
      rec[h] = String(r[idx] ?? "").trim();
    });
    out.push(rec);
  }
  return out;
}

// CSV text is split by hand so values stay exactly as written. XLSX re-formats
// ISO dates such as 2026-01-10 into a US date string, which swaps day and month.
function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function parseDelimited(text: string, delimiter: string, engine: string): Extracted {
  const rows = splitDelimited(text, delimiter);
  const table = toTable(rows);
  return {
    kind: "table",
    rows: table,
    text,
    engine,
    confidence: 0.95,
    warnings: table.length ? [] : ["No rows with a header line were found."],
  };
}

function parseSheet(buffer: Buffer | string, type: "buffer" | "string"): Extracted {
  const wb = XLSX.read(buffer, { type, raw: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return { kind: "table", rows: [], text: "", engine: "xlsx", confidence: 1, warnings: ["The workbook has no sheets."] };
  const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: "", raw: false });
  const table = toTable(rows as unknown as string[][]);
  const text = rows.map((r) => (r as unknown as string[]).join("\t")).join("\n");
  return { kind: "table", rows: table, text, engine: type === "string" ? "csv-text" : "xlsx", confidence: 1, warnings: table.length ? [] : ["No rows with a header line were found."] };
}

export function extractFromText(text: string): Extracted {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return { kind: "lines", lines: [], text: "", engine: "manual-text", confidence: 0, warnings: ["No text was provided."] };
  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
  // Comma / tab / semicolon separated text is treated as a table.
  if (lines.some((l) => l.includes(",") || l.includes("\t") || l.includes(";"))) {
    try {
      if (lines[0].includes("\t") && !lines[0].includes(",")) {
        const parsed = parseDelimited(clean, "\t", "manual-text");
        if (parsed.kind === "table" && parsed.rows.length) return parsed;
      }
      if (lines[0].includes(";") && !lines[0].includes(",")) {
        const parsed = parseDelimited(clean, ";", "manual-text");
        if (parsed.kind === "table" && parsed.rows.length) return parsed;
      }
      const parsed = parseDelimited(clean, ",", "manual-csv");
      if (parsed.kind === "table" && parsed.rows.length) return parsed;
    } catch {
      // Fall through to plain lines.
    }
  }
  return { kind: "lines", lines, text: clean, engine: "manual-text", confidence: 0.9, warnings: [] };
}

export async function extractFile(input: { name: string; mime: string; buffer: Buffer }): Promise<Extracted> {
  const kind = kindFromName(input.name, input.mime);
  if (!kind) throw new Error("Unsupported file type. Use Excel, CSV, PDF, PNG/JPG or TXT.");
  const ext = (input.name.split(".").pop() ?? "").toLowerCase();
  if (kind === "sheet" && (ext === "csv" || input.mime === "text/csv" || input.mime === "application/csv")) {
    return { ...extractFromText(input.buffer.toString("utf8")), engine: "csv-file" };
  }
  if (kind === "sheet") return parseSheet(input.buffer, "buffer");
  if (kind === "text") return extractFromText(input.buffer.toString("utf8"));
  if (kind === "pdf") {
    let text = "";
    try {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(input.buffer));
      const res: any = await extractText(pdf, { mergePages: true });
      text = typeof res === "string" ? res : Array.isArray(res?.text) ? res.text.join("\n") : String(res?.text ?? "");
    } catch {
      throw new Error("The PDF could not be read. Check that it is a valid, unlocked PDF file.");
    }
    if (!text.trim()) {
      throw new Error("This PDF has no text layer (it looks like a scanned image). Upload a clear image instead, or paste the text by hand.");
    }
    const clean = text.replace(/\r\n/g, "\n").trim();
    const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
    return { kind: "lines", lines, text: clean, engine: "unpdf-text", confidence: 0.9, warnings: [] };
  }
  // Image OCR - never faked. If no engine is available the caller gets a clear error.
  const status = ocrStatus();
  if (!status.available) throw new Error(status.message);
  const ocr = await recognizeImage(input.buffer, input.mime);
  const lines = ocr.text.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const warnings = [...ocr.warnings];
  if (lines.length) warnings.push("OCR text can misread names, prices and quantities. Check every row against the original image before approving.");
  if (!lines.length) warnings.push("OCR returned no text. Try a clearer image or paste the text by hand.");
  return { kind: "lines", lines, text: ocr.text, engine: ocr.engine, confidence: ocr.confidence, warnings };
}
