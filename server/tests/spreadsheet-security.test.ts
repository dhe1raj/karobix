import { describe, expect, test } from "bun:test";
import * as XLSX from "xlsx";
import { extractFile } from "../lib/extract";

function workbookBuffer(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Menu");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("spreadsheet dependency and import safety", () => {
  test("uses a SheetJS release that includes the security fixes", () => {
    const parts = XLSX.version.split(".").map((n) => Number(n));
    const atLeast = (major: number, minor: number, patch: number) => {
      if (parts[0] !== major) return parts[0] > major;
      if (parts[1] !== minor) return parts[1] > minor;
      return parts[2] >= patch;
    };
    // CVE-2023-30533 fixed in 0.19.3; CVE-2024-22363 fixed in 0.20.2.
    expect(atLeast(0, 20, 2)).toBe(true);
  });

  test("normal XLSX workbook still extracts into table rows", async () => {
    const buf = workbookBuffer([
      ["Category", "Item name", "Price", "Tax %"],
      ["Dosa", "Masala Dosa", "120", "5"],
      ["Beverages", "Filter Coffee", "60", "5"],
    ]);
    const result = await extractFile({
      name: "menu.xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: buf,
    });
    expect(result.kind).toBe("table");
    if (result.kind === "table") {
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]["item name"]).toBe("Masala Dosa");
      expect(result.rows[1].price).toBe("60");
    }
  });

  test("malformed and truncated spreadsheets fail without crashing or returning rows", async () => {
    const valid = workbookBuffer([["Category", "Item name"], ["Mains", "Thali"]]);
    const inputs = [
      Buffer.from("PK\x03\x04this-is-not-a-real-zip"),
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0xff, 0xff, 0x00]),
      valid.subarray(0, Math.max(16, Math.floor(valid.length / 2))),
    ];
    for (const buffer of inputs) {
      let result: Awaited<ReturnType<typeof extractFile>> | null = null;
      let failed = false;
      try {
        result = await extractFile({
          name: "malformed.xlsx",
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer,
        });
      } catch {
        failed = true;
      }
      if (!failed && result?.kind === "table") expect(result.rows).toHaveLength(0);
    }
  });

  test("dangerous-looking sheet and header names do not pollute Object.prototype", async () => {
    const before = (Object.prototype as any).polluted;
    const buf = workbookBuffer([
      ["__proto__", "constructor", "prototype"],
      ["value", "value2", "value3"],
    ]);
    const result = await extractFile({
      name: "names.xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: buf,
    });
    expect(result.kind).toBe("table");
    expect((Object.prototype as any).polluted).toBe(before);
    expect(({} as any).polluted).toBeUndefined();
  });
});
