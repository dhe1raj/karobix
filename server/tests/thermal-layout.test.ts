import { describe, expect, test } from "bun:test";
import { buildKotLines, buildReceiptLines, PAPER_COLUMNS, thermalCols, thermalInr, thermalText, tWrap } from "../../web/src/lib/thermal";

const baseInvoice: any = {
  invoice_number: "INV-MAIN-0042",
  status: "PAID",
  tax_inclusive: 0,
  subtotal_paise: 50000,
  discount_paise: 5000,
  tax_paise: 2250,
  cgst_paise: 1125,
  sgst_paise: 1125,
  igst_paise: 0,
  service_charge_paise: 0,
  round_off_paise: 25,
  total_paise: 47275,
  paid_paise: 47275,
  created_at: "2026-12-27T05:10:00.000Z",
  finalized_at: "2026-12-27T05:10:00.000Z",
  profile: {
    legal_name: "Spice Garden Foods Private Limited",
    trade_name: "Spice Garden",
    address_line1: "12 MG Road",
    city: "Hyderabad",
    state: "Telangana",
    pincode: "500001",
    phone: "9876543210",
    gstin: "36AABCD1234F1Z5",
  },
  branch: { name: "Jubilee Hills", gstin: "36AABCD1234F1Z5" },
  order: { order_number: "ORD-MAIN-0007", table_number: "T12", order_type: "DINE_IN", waiter_name: "Arjun" },
  items: [
    { name: "Paneer Tikka", hsn: "996331", quantity: 2, unit_price_paise: 15000, modifier_total_paise: 5000, line_total_paise: 35000, tax_paise: 1750, notes: "No onion", modifiers: [{ name: "Extra spicy" }, { name: "Less oil" }] },
    { name: "Butter Naan", hsn: "996331", quantity: 3, unit_price_paise: 5000, modifier_total_paise: 0, line_total_paise: 15000, tax_paise: 500, notes: null },
  ],
  payments: [{ method: "UPI", status: "SUCCESS", amount_paise: 47275 }],
};

describe("thermal receipt layout", () => {
  test("58mm and 80mm column widths", () => {
    expect(PAPER_COLUMNS[58]).toBe(32);
    expect(PAPER_COLUMNS[80]).toBe(42);
    expect(thermalCols(58)).toBe(32);
    expect(thermalCols(80)).toBe(42);
  });

  test("receipt contains header, GSTIN, items, tax split, payments and total without clipping", () => {
    for (const width of [58, 80] as const) {
      const cols = thermalCols(width);
      const lines = buildReceiptLines(baseInvoice, width);
      const text = thermalText(lines);
      expect(lines.every((l) => Array.from(l).length <= cols)).toBe(true);
      expect(text).toContain("Spice Garden");
      expect(text).toContain("GSTIN: 36AABCD1234F1Z5");
      expect(text).toContain("INV-MAIN-0042");
      expect(text).toContain("Paneer Tikka");
      expect(text).toContain("No onion");
      expect(text).toContain("+ Extra spicy");
      expect(text).toContain("CGST");
      expect(text).toContain("SGST");
      expect(text).not.toContain("IGST");
      expect(text).toContain("Discount");
      expect(text).toContain("Round off");
      expect(text).toContain("Paid (UPI)");
      expect(text).toContain(thermalInr(47275));
      expect(text).toContain("Paid in full");
      expect(text).not.toContain("Balance due");
      // 58mm produces at least as many (usually more) lines than 80mm.
      expect(lines.length).toBeGreaterThanOrEqual(buildReceiptLines(baseInvoice, 80).length);
    }
  });

  test("long item names and long totals wrap and stay inside the column width", () => {
    const longInvoice = {
      ...baseInvoice,
      total_paise: 123456789,
      paid_paise: 0,
      subtotal_paise: 123456789,
      discount_paise: 0,
      tax_paise: 0,
      cgst_paise: 0,
      sgst_paise: 0,
      round_off_paise: 0,
      items: [{ name: "Extra Large Family Feast Platter With Paneer Tikka Butter Naan Dal Makhani And Gulab Jamun", quantity: 10, unit_price_paise: 12345678, modifier_total_paise: 0, line_total_paise: 123456780, tax_paise: 0, notes: "Make it extra spicy and pack the dessert separately" }],
      payments: [],
    };
    for (const width of [58, 80] as const) {
      const cols = thermalCols(width);
      const lines = buildReceiptLines(longInvoice, width);
      expect(lines.every((l) => Array.from(l).length <= cols)).toBe(true);
      const text = thermalText(lines);
      expect(text).toContain("Gulab Jamun");
      expect(text).toContain("Balance due");
      expect(text).toContain(thermalInr(123456789));
    }
  });

  test("non-taxable bill without GSTIN omits GST and uses plain GST label when only tax total exists", () => {
    const simple: any = {
      ...baseInvoice, status: "FINALIZED", paid_paise: 0, discount_paise: 0, cgst_paise: 0, sgst_paise: 0, igst_paise: 0, tax_paise: 1000, subtotal_paise: 20000, total_paise: 21000, round_off_paise: 0,
      profile: { trade_name: "Chai Point", address_line1: "Station Road" }, branch: { name: "Main" }, items: [{ name: "Masala Chai", quantity: 2, unit_price_paise: 10000, modifier_total_paise: 0, line_total_paise: 20000, tax_paise: 1000 }], payments: [],
    };
    const text = thermalText(buildReceiptLines(simple, 58));
    expect(text).not.toContain("GSTIN:");
    expect(text).toContain("GST");
    expect(text).toContain("Balance due");
    expect(text).toContain("₹210.00");
  });

  test("inter-state IGST label is used when IGST is present", () => {
    const igst: any = { ...baseInvoice, cgst_paise: 0, sgst_paise: 0, igst_paise: 2250 };
    const text = thermalText(buildReceiptLines(igst, 80));
    expect(text).toContain("IGST");
    expect(text).not.toContain("CGST");
  });

  test("wrap never clips unbroken words and respects indent", () => {
    const lines = tWrap("Supercalifragilisticexpialidociousdishname", 32, "  ");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => Array.from(l).length <= 32)).toBe(true);
    expect(lines.join("").replace(/\s/g, "")).toBe("Supercalifragilisticexpialidociousdishname");
  });
});

describe("KOT layout", () => {
  const ticket: any = {
    kot_no: 14,
    ticket_type: "NEW",
    order_number: "ORD-MAIN-0007",
    table_number: "T12",
    order_type: "DINE_IN",
    waiter_name: "Arjun",
    station_name: "Main Kitchen",
    created_at: "2026-12-27T05:10:00.000Z",
    notes: "Serve starters first",
    items: [
      { name: "Paneer Tikka", variant_name: "Full", quantity: 2, modifiers: [{ name: "Extra spicy" }, { name: "Less oil" }], notes: "No onion" },
      { name: "Butter Naan", quantity: 3, modifiers: [], notes: "" },
    ],
  };

  test("KOT has kitchen details, no payment or price information, fits 58mm and 80mm", () => {
    for (const width of [58, 80] as const) {
      const cols = thermalCols(width);
      const lines = buildKotLines(ticket, width, { restaurantName: "Spice Garden", branchName: "Jubilee Hills" });
      const text = thermalText(lines);
      expect(lines.every((l) => Array.from(l).length <= cols)).toBe(true);
      expect(text).toContain("KITCHEN ORDER TICKET");
      expect(text).toContain("KOT #14");
      expect(text).toContain("ORD-MAIN-0007");
      expect(text).toContain("Table T12");
      expect(text).toContain("Main Kitchen");
      expect(text).toContain("2 x Paneer Tikka (Full)");
      expect(text).toContain("+ Extra spicy");
      expect(text).toContain("** No onion **");
      expect(text).toContain("ORDER NOTE: Serve starters first");
      expect(text).not.toContain("₹");
      expect(text).not.toContain("Paid");
      expect(text).not.toContain("INV-");
    }
  });

  test("long KOT item names wrap instead of clipping", () => {
    const longTicket = { ...ticket, items: [{ name: "Extra Large Family Feast Platter With Paneer Tikka Butter Naan Dal Makhani And Gulab Jamun", quantity: 1, modifiers: [], notes: "" }] };
    const lines = buildKotLines(longTicket, 58);
    expect(lines.every((l) => Array.from(l).length <= 32)).toBe(true);
    expect(thermalText(lines)).toContain("Gulab Jamun");
    // Wrapped continuation lines stay indented under the dish name, not pushed to the right edge.
    const first = lines.findIndex((l) => l.startsWith("1 x Extra Large Family"));
    expect(first).toBeGreaterThan(-1);
    expect(lines[first + 1].startsWith("    ")).toBe(true);
    expect(lines[first + 1]).not.toContain("Gulab Jamun");
  });

  test("very large totals keep the TOTAL label", () => {
    const huge = { ...baseInvoice, status: "FINALIZED", paid_paise: 0, subtotal_paise: 12345678900, tax_paise: 0, cgst_paise: 0, sgst_paise: 0, discount_paise: 0, round_off_paise: 0, total_paise: 12345678900 };
    const lines = buildReceiptLines(huge, 58);
    expect(lines.every((l) => Array.from(l).length <= 32)).toBe(true);
    expect(lines.some((l) => l.startsWith("TOTAL"))).toBe(true);
    expect(lines.filter((l) => l.includes("₹12,34,56,789.00")).length).toBeGreaterThan(0);
  });
});
