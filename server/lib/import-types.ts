import { all, get, run } from "../db";
import { fail, now, uid } from "./util";
import type { Extracted } from "./extract";

export type ImportTypeKey =
  | "menu"
  | "product_catalogue"
  | "employees"
  | "suppliers"
  | "customers"
  | "expenses"
  | "opening_stock"
  | "purchase_invoices"
  | "recipes";

export interface FieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
  hint?: string;
}

export interface ImportTypeDef {
  key: ImportTypeKey;
  label: string;
  description: string;
  fields: FieldDef[];
  forbidden?: string[];
  sample: string;
  notes: string[];
}

export interface DraftRow {
  rowNumber: number;
  data: Record<string, string>;
  confidence: number;
  warnings: string[];
  duplicateOf: string | null;
}

export interface CommitContext {
  tenantId: string;
  branchId: string | null;
  userId: string;
  userName: string;
  jobId: string;
  documentId: string | null;
}

const FORBIDDEN_COLUMNS = [
  "password", "passcode", "pin", "aadhaar", "aadhar", "aadhaar number", "aadhar number", "pan", "pan number",
  "bank", "bank account", "account number", "account no", "ifsc", "upi", "upi id", "card", "card number", "cvv",
];

export const IMPORT_TYPES: Record<ImportTypeKey, ImportTypeDef> = {
  menu: {
    key: "menu",
    label: "Menu",
    description: "Categories, dishes and prices from Excel, CSV, PDF or a menu photo.",
    fields: [
      { key: "category", label: "Category", aliases: ["category", "cat", "section", "menu group", "group"] },
      { key: "name", label: "Item name", required: true, aliases: ["name", "item", "item name", "product", "product name", "dish", "dish name"] },
      { key: "price", label: "Price (₹)", required: true, aliases: ["price", "rate", "selling price", "mrp", "amount", "price inr", "price rs"] },
      { key: "tax_percent", label: "Tax %", aliases: ["tax", "tax %", "gst", "gst %", "tax percent", "tax rate"] },
      { key: "veg", label: "Veg", aliases: ["veg", "vegetarian", "type", "veg nonveg", "veg non veg", "food type"] },
      { key: "station", label: "Kitchen station", aliases: ["station", "kitchen station", "kitchen"] },
      { key: "description", label: "Description", aliases: ["description", "desc", "details"] },
    ],
    sample: "Category,Name,Price,Tax %,Veg\nStarters,Paneer Tikka,280,5,yes\nBeverages,Masala Chai,40,5,yes",
    notes: ["Price is in rupees.", "OCR/PDF: a short line without a number is read as a category heading.", "Duplicate dish names are flagged and skipped by default."],
  },
  product_catalogue: {
    key: "product_catalogue",
    label: "Product catalogue",
    description: "Retail or packaged products with SKU, price and tax.",
    fields: [
      { key: "name", label: "Product name", required: true, aliases: ["name", "product", "product name", "item", "item name"] },
      { key: "sku", label: "SKU", aliases: ["sku", "code", "product code", "item code"] },
      { key: "category", label: "Category", aliases: ["category", "cat", "group", "section"] },
      { key: "price", label: "Price (₹)", required: true, aliases: ["price", "rate", "mrp", "selling price", "amount"] },
      { key: "tax_percent", label: "Tax %", aliases: ["tax", "tax %", "gst", "gst %", "tax rate"] },
      { key: "veg", label: "Veg", aliases: ["veg", "vegetarian", "type"] },
      { key: "description", label: "Description", aliases: ["description", "desc", "details"] },
    ],
    sample: "Product Name,SKU,Category,Price,Tax %,Veg\nWater Bottle 1L,WB-1L,Beverages,20,18,yes",
    notes: ["Category defaults to 'Imported Catalogue'.", "SKU is optional and stored as given."],
  },
  employees: {
    key: "employees",
    label: "Employees",
    description: "Bulk add staff. Passwords and identity or bank columns are never read.",
    fields: [
      { key: "name", label: "Name", required: true, aliases: ["name", "employee name", "employee", "full name", "staff name"] },
      { key: "phone", label: "Phone", aliases: ["phone", "mobile", "contact", "phone number", "mobile number"] },
      { key: "email", label: "Email", aliases: ["email", "email address", "e mail"] },
      { key: "role", label: "Role", aliases: ["role", "designation", "position", "role code"] },
      { key: "branch", label: "Branch", aliases: ["branch", "branch code", "branch name", "location"] },
      { key: "salary", label: "Salary (₹/month)", aliases: ["salary", "monthly salary", "salary inr"] },
      { key: "joined_date", label: "Joined date", aliases: ["joined", "joined date", "joining date", "date of joining", "doj"] },
    ],
    forbidden: FORBIDDEN_COLUMNS,
    sample: "Name,Phone,Email,Role,Branch,Salary,Joined Date\nRavi Kumar,9849000111,ravi@example.com,waiter,HYD,22000,2026-01-10",
    notes: [
      "Passwords are never imported. Staff with an email get a secure invitation link to set their own password.",
      "Aadhaar, PAN, bank account, IFSC and UPI columns are blocked and listed as skipped.",
      "Roles: waiter, cashier, kitchen, branch_manager, inventory_manager. Unknown roles become waiter after review.",
    ],
  },
  suppliers: {
    key: "suppliers",
    label: "Suppliers",
    description: "Vendors with contact person, phone, GSTIN and address.",
    fields: [
      { key: "name", label: "Supplier name", required: true, aliases: ["name", "supplier", "supplier name", "vendor", "vendor name", "firm"] },
      { key: "contact_person", label: "Contact person", aliases: ["contact", "contact person", "person", "contact name"] },
      { key: "phone", label: "Phone", aliases: ["phone", "mobile", "phone number", "contact number"] },
      { key: "email", label: "Email", aliases: ["email", "email address"] },
      { key: "gstin", label: "GSTIN", aliases: ["gstin", "gst no", "gst number", "gst"] },
      { key: "address", label: "Address", aliases: ["address", "location", "city"] },
    ],
    sample: "Supplier Name,Contact Person,Phone,Email,GSTIN,Address\nFresh Farms,Ramesh,9848012345,orders@fresh.example,36AABCD1234E1Z2,Hyderabad",
    notes: ["Existing suppliers with the same name are flagged as duplicates."],
  },
  customers: {
    key: "customers",
    label: "Customers",
    description: "Customer names and phone numbers with marketing consent.",
    fields: [
      { key: "name", label: "Name", required: true, aliases: ["name", "customer", "customer name", "full name"] },
      { key: "phone", label: "Phone", required: true, aliases: ["phone", "mobile", "contact", "phone number", "mobile number", "number"] },
      { key: "email", label: "Email", aliases: ["email", "email address"] },
      { key: "consent", label: "Marketing consent", aliases: ["consent", "marketing consent", "whatsapp consent", "opt in"] },
      { key: "tags", label: "Tags", aliases: ["tags", "tag", "segment", "group"] },
    ],
    sample: "Name,Phone,Email,Consent,Tags\nAnanya Rao,9849011001,ananya@example.com,yes,regular",
    notes: ["Phone number is required and must be unique.", "Consent defaults to no."],
  },
  expenses: {
    key: "expenses",
    label: "Expenses",
    description: "Bills and day-to-day spending from receipts or a spreadsheet.",
    fields: [
      { key: "date", label: "Date", aliases: ["date", "expense date", "paid at", "paid date"] },
      { key: "category", label: "Category", required: true, aliases: ["category", "type", "expense category", "head"] },
      { key: "description", label: "Description", aliases: ["description", "desc", "details", "particulars", "notes"] },
      { key: "amount", label: "Amount (₹)", required: true, aliases: ["amount", "value", "total", "cost"] },
      { key: "payment_method", label: "Payment method", aliases: ["payment method", "method", "payment mode", "paid via", "mode"] },
      { key: "vendor", label: "Vendor", aliases: ["vendor", "paid to", "supplier", "merchant"] },
    ],
    sample: "Date,Category,Description,Amount,Payment Method,Vendor\n2026-12-20,Utilities,Electricity bill,6500,UPI,TSSPDCL",
    notes: ["Amounts are in rupees and converted to paise.", "Date defaults to today when empty."],
  },
  opening_stock: {
    key: "opening_stock",
    label: "Opening stock",
    description: "Ingredients and their real stock on the day you go live.",
    fields: [
      { key: "ingredient_name", label: "Ingredient", required: true, aliases: ["ingredient", "ingredient name", "item", "item name", "name", "product"] },
      { key: "unit", label: "Unit (g/ml/pcs)", aliases: ["unit", "uom"] },
      { key: "quantity", label: "Quantity", required: true, aliases: ["quantity", "qty", "opening qty", "opening stock", "stock"] },
      { key: "unit_cost", label: "Unit cost (₹)", aliases: ["unit cost", "cost", "cost per unit", "rate", "price"] },
      { key: "reorder_level", label: "Reorder level", aliases: ["reorder", "reorder level", "minimum", "min qty"] },
      { key: "branch", label: "Branch", aliases: ["branch", "branch code", "branch name"] },
    ],
    sample: "Ingredient,Unit,Quantity,Unit Cost,Reorder Level\nBasmati Rice,g,25000,0.12,5000",
    notes: ["Unit is g, ml or pcs (default g). kg is converted to g and l to ml.", "Approval posts an OPENING stock movement. Existing stock is increased, not replaced."],
  },
  purchase_invoices: {
    key: "purchase_invoices",
    label: "Purchase invoices",
    description: "Supplier bills become DRAFT purchase orders. Stock changes only after goods receipt.",
    fields: [
      { key: "supplier_name", label: "Supplier", required: true, aliases: ["supplier", "supplier name", "vendor", "vendor name", "party", "party name", "seller"] },
      { key: "supplier_phone", label: "Supplier phone", aliases: ["supplier phone", "vendor phone", "phone"] },
      { key: "invoice_number", label: "Invoice number", aliases: ["invoice no", "invoice number", "bill no", "bill number", "invoice", "bill"] },
      { key: "invoice_date", label: "Invoice date", aliases: ["invoice date", "bill date", "date"] },
      { key: "item_name", label: "Item", required: true, aliases: ["item", "item name", "description", "product", "ingredient", "particulars"] },
      { key: "quantity", label: "Quantity", required: true, aliases: ["qty", "quantity"] },
      { key: "unit", label: "Unit", aliases: ["unit", "uom"] },
      { key: "unit_cost", label: "Rate (₹)", required: true, aliases: ["rate", "unit cost", "unit price", "price", "cost"] },
      { key: "line_total", label: "Line total (₹)", aliases: ["amount", "total", "line total"] },
    ],
    sample: "Supplier Name,Invoice No,Invoice Date,Item,Quantity,Unit,Rate\nDeccan Fresh Foods,DF-2026-091,2026-12-20,Paneer,5000,g,0.34",
    notes: [
      "Approval creates ONE draft purchase order for all approved lines and keeps the original bill attached.",
      "Stock does not change here. Confirm goods received on the purchase order to post stock.",
      "The same invoice number from the same supplier is flagged as a duplicate.",
    ],
  },
  recipes: {
    key: "recipes",
    label: "Recipes",
    description: "Map menu products to ingredients for automatic stock deduction.",
    fields: [
      { key: "product_name", label: "Product", required: true, aliases: ["product", "product name", "item", "item name", "menu item", "dish"] },
      { key: "ingredient_name", label: "Ingredient", required: true, aliases: ["ingredient", "ingredient name", "raw material", "component"] },
      { key: "quantity", label: "Quantity", required: true, aliases: ["quantity", "qty", "quantity per portion", "grams", "amount"] },
      { key: "yield_qty", label: "Yield", aliases: ["yield", "yield qty", "serves", "portions"] },
    ],
    sample: "Product,Ingredient,Quantity\nPaneer Tikka,Paneer,160\nPaneer Tikka,Curd,40",
    notes: ["The product must exist. Missing ingredients are created with unit g, so check units after approval."],
  },
};

export const IMPORT_TYPE_KEYS = Object.keys(IMPORT_TYPES) as ImportTypeKey[];

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
}

function matchHeader(fields: FieldDef[], header: string): { key: string; score: number } | null {
  const h = norm(header);
  if (!h) return null;
  let best: { key: string; score: number } | null = null;
  for (const f of fields) {
    for (const alias of f.aliases) {
      const a = norm(alias);
      let score = 0;
      if (h === a) score = 1;
      else if (h.startsWith(a + " ") || h.endsWith(" " + a) || h.includes(a)) score = 0.85;
      else if (a.length >= 4 && a.includes(h)) score = 0.72;
      if (score && (!best || score > best.score)) best = { key: f.key, score };
    }
  }
  return best;
}

function money(v: string | undefined): number | null {
  if (v === undefined || v === null) return null;
  const s = String(v).replace(/[₹,\s]/g, "").replace(/^(rs\.?|inr)/i, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function percent(v: string | undefined): number | null {
  if (!v) return null;
  const n = Number(String(v).replace(/[%\s]/g, ""));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

function vegValue(v: string | undefined): "1" | "0" | null {
  if (!v) return null;
  const s = v.toLowerCase().trim();
  if (["veg", "vegetarian", "yes", "y", "true", "1", "green"].includes(s)) return "1";
  if (["non-veg", "nonveg", "non veg", "no", "n", "false", "0", "egg", "red"].includes(s)) return "0";
  return null;
}

function parseDate(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.trim().split(" ")[0];
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const y = m[1], mo = Number(m[2]), d = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return null;
  }
  m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    // Spreadsheet apps often export US dates (MM/DD). Indian users write DD/MM. Decide from the values.
    let day: number, month: number;
    if (a > 12 && b <= 12) { day = a; month = b; }
    else if (b > 12 && a <= 12) { day = b; month = a; }
    else { day = a; month = b; }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

function normUnit(v: string | undefined, qty = 1): { unit: "g" | "ml" | "pcs" | null; factor: number } {
  const s = (v ?? "").toLowerCase().trim();
  if (!s) return { unit: null, factor: 1 };
  if (["g", "gm", "gms", "gram", "grams"].includes(s)) return { unit: "g", factor: 1 };
  if (["kg", "kgs", "kilogram", "kilograms"].includes(s)) return { unit: "g", factor: 1000 };
  if (["ml", "millilitre", "milliliter"].includes(s)) return { unit: "ml", factor: 1 };
  if (["l", "lt", "ltr", "litre", "liter", "liters", "litres"].includes(s)) return { unit: "ml", factor: 1000 };
  if (["pcs", "pc", "nos", "no", "piece", "pieces", "unit", "units", "bottle", "bottles"].includes(s)) return { unit: "pcs", factor: 1 };
  void qty;
  return { unit: null, factor: 1 };
}

function lineTableToRecords(def: ImportTypeDef, lines: string[]): { records: Record<string, string>[]; skipped: string[] } {
  // If the first data line looks like a header, use the table parser.
  const first = lines[0] ?? "";
  const sep = first.includes("\t") ? "\t" : first.includes("|") ? "|" : /\s{2,}/.test(first) ? "  " : null;
  if (sep) {
    const split = (l: string) => l.split(sep).map((s) => s.trim());
    const headerCells = split(first);
    const mapped = headerCells.map((c) => matchHeader(def.fields, c));
    if (mapped.filter((m) => m && m.score >= 0.85).length >= Math.min(2, def.fields.filter((f) => f.required).length)) {
      const recs = lines.slice(1).map((l) => {
        const cells = split(l);
        const rec: Record<string, string> = {};
        mapped.forEach((m, i) => {
          if (m && cells[i] !== undefined) rec[m.key] = cells[i];
        });
        return rec;
      });
      return { records: recs, skipped: [] };
    }
  }
  return { records: [], skipped: [] };
}

function parseMenuLines(def: ImportTypeDef, lines: string[]) {
  const rows: { data: Record<string, string>; confidence: number; warnings: string[] }[] = [];
  let category = "";
  for (const raw of lines) {
    const line = raw.replace(/^[\s•*–-]+/, "").trim();
    if (!line) continue;
    if (/^(menu|price list|rates?)$/i.test(line) || /^page\s+\d+/i.test(line) || /\bpage\s+\d+\s*$/i.test(line)) continue;
    if (/^(gst|tax)\s*[:\-]?\s*\d/i.test(line)) continue;
    const m = /^(.*?)[\s.:–-]*\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*\/?-?\s*$/i.exec(line);
    if (m && m[1].trim()) {
      rows.push({ data: { category, name: m[1].replace(/[\s.:–-]+$/, "").trim(), price: m[2] }, confidence: 1, warnings: [] });
    } else if (line.length <= 42 && !/\d/.test(line) && line.split(/\s+/).length <= 6) {
      category = line.replace(/:$/, "").trim();
    } else {
      rows.push({ data: { category, name: line, price: "" }, confidence: 0.4, warnings: ["No price found on this line"] });
    }
  }
  return rows;
}

function parseOpeningStockLines(lines: string[]) {
  const rows: { data: Record<string, string>; confidence: number; warnings: string[] }[] = [];
  for (const line of lines) {
    const parts = line.split(/\s{2,}|\t|\s*\|\s*|,\s*/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) {
      const m = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(g|kg|ml|l|pcs|nos)?\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)?\s*$/i.exec(line);
      if (m) rows.push({ data: { ingredient_name: m[1].trim(), quantity: m[2], unit: m[3] ?? "g", unit_cost: m[4] ?? "", reorder_level: "", branch: "" }, confidence: 0.85, warnings: [] });
      else rows.push({ data: { ingredient_name: line, quantity: "", unit: "", unit_cost: "", reorder_level: "", branch: "" }, confidence: 0.3, warnings: ["Could not read quantity"] });
      continue;
    }
    const data: Record<string, string> = { ingredient_name: parts[0], unit: "g", quantity: "", unit_cost: "", reorder_level: "", branch: "" };
    const nums: string[] = [];
    let unitSet = false;
    for (const p of parts.slice(1)) {
      const u = normUnit(p).unit;
      if (u && !unitSet && !/^\d/.test(p)) { data.unit = p; unitSet = true; continue; }
      if (money(p) !== null) nums.push(p);
      else if (p && p.length <= 24) data.branch = p;
    }
    data.quantity = nums[0] ?? "";
    data.unit_cost = nums[1] ?? "";
    data.reorder_level = nums[2] ?? "";
    rows.push({ data, confidence: 0.85, warnings: [] });
  }
  return rows;
}

function parseRecipeLines(lines: string[]) {
  const rows: { data: Record<string, string>; confidence: number; warnings: string[] }[] = [];
  for (const line of lines) {
    let productName = "", rest = "";
    if (line.includes(":")) {
      const idx = line.indexOf(":");
      productName = line.slice(0, idx).trim();
      rest = line.slice(idx + 1).trim();
    } else {
      const parts = line.split(/\s{2,}|\t|\s*\|\s*|,\s*/).map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 3) {
        rows.push({ data: { product_name: parts[0], ingredient_name: parts[1], quantity: parts[2].replace(/[a-z]+$/i, ""), yield_qty: "" }, confidence: 0.85, warnings: [] });
        continue;
      }
      const m = /^(.+?)\s+(.+?)\s+(\d+(?:\.\d+)?)\s*$/i.exec(line);
      if (m) rows.push({ data: { product_name: m[1].trim(), ingredient_name: m[2].trim(), quantity: m[3], yield_qty: "" }, confidence: 0.75, warnings: [] });
      else rows.push({ data: { product_name: line, ingredient_name: "", quantity: "", yield_qty: "" }, confidence: 0.3, warnings: ["Could not read ingredient and quantity"] });
      continue;
    }
    const pieces = rest.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    for (const p of pieces) {
      const m = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(?:g|gm|ml|pcs)?\s*$/i.exec(p);
      if (m) rows.push({ data: { product_name: productName, ingredient_name: m[1].trim(), quantity: m[2], yield_qty: "" }, confidence: 0.85, warnings: [] });
      else rows.push({ data: { product_name: productName, ingredient_name: p, quantity: "", yield_qty: "" }, confidence: 0.35, warnings: ["Could not read quantity"] });
    }
  }
  return rows;
}

function parsePurchaseInvoiceLines(lines: string[]) {
  const meta: Record<string, string> = {};
  const rows: { data: Record<string, string>; confidence: number; warnings: string[] }[] = [];
  for (const line of lines) {
    const inv = /invoice\s*(?:no|number|#)?\s*[:\-]?\s*([A-Za-z0-9\/\-]+)/i.exec(line);
    if (inv && !meta.invoice_number) meta.invoice_number = inv[1];
    const sup = /(?:supplier|vendor|seller|from|bill from)\s*[:\-]\s*(.+)/i.exec(line);
    if (sup && !meta.supplier_name) meta.supplier_name = sup[1].trim();
    const dt = /(?:invoice\s*date|bill\s*date|date)\s*[:\-]\s*([0-9]{1,4}[\/\-\.][0-9]{1,2}[\/\-\.][0-9]{2,4})/i.exec(line);
    if (dt && !meta.invoice_date) meta.invoice_date = dt[1];
    const gst = /gstin\s*[:\-]?\s*([0-9A-Z]{15})/i.exec(line);
    if (gst) meta.gstin = gst[1];
    if (/^(invoice|supplier|vendor|date|gstin|total|subtotal|tax|cgst|sgst|igst|bill|grand total|amount in words|thank)/i.test(line)) continue;
    // "Item name  2  x  120" or "Item name 120"
    let m = /^(.+?)\s+(\d+(?:\.\d+)?)\s*(g|kg|ml|l|pcs|nos)?\s*(?:@|x|at|\*)\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)?\s*$/i.exec(line);
    if (m) {
      rows.push({ data: { ...meta, item_name: m[1].trim(), quantity: m[2], unit: m[3] ?? "", unit_cost: m[4], line_total: m[5] ?? "" }, confidence: 0.8, warnings: [] });
      continue;
    }
    m = /^(.+?)\s+(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*$/i.exec(line);
    if (m && m[1].trim().length >= 2 && !/^(total|subtotal|grand total|tax|gst|round)/i.test(m[1].trim())) {
      rows.push({ data: { ...meta, item_name: m[1].trim(), quantity: "1", unit: "", unit_cost: m[2], line_total: "" }, confidence: 0.55, warnings: ["Quantity and rate were not clear; check quantity and rate before approval"] });
    }
  }
  return rows;
}

// Receipt photos usually come as "Label: value" lines. Map those labels into one row.
function parseExpenseReceiptLines(lines: string[]): { data: Record<string, string>; confidence: number; warnings: string[] }[] {
  const data: Record<string, string> = {};
  let hits = 0;
  const set = (key: string, value: string) => {
    if (!data[key] && value) { data[key] = value; hits++; }
  };
  for (const raw of lines) {
    const line = raw.replace(/^[\s•*\-]+/, "").trim();
    const m = /^([A-Za-z][A-Za-z /()]{1,28}?)\s*[:\-]\s*(.+)$/.exec(line);
    if (!m) continue;
    const label = m[1].toLowerCase().replace(/\s+/g, " ").trim();
    const value = m[2].trim();
    if (/^(date|bill date|receipt date|paid on)$/.test(label)) set("date", value);
    else if (/^(category|expense type|head)$/.test(label)) set("category", value);
    else if (/^(vendor|supplier|merchant|shop|paid to|store)$/.test(label)) set("vendor", value);
    else if (/^(description|particulars|narration|item|for|details)$/.test(label)) set("description", value);
    else if (/^(amount|total|grand total|amount paid|bill amount|net amount)$/.test(label)) {
      const num = money(value);
      if (num !== null) set("amount", String(num));
    } else if (/^(payment method|payment mode|mode|paid by|payment)$/.test(label)) {
      const v = value.toLowerCase();
      const pm = /upi/.test(v) ? "UPI" : /card/.test(v) ? "CARD" : /cash/.test(v) ? "CASH" : "OTHER";
      set("payment_method", pm);
    }
  }
  if (hits < 2 || !data.amount) return [];
  const warnings = ["Read from a receipt image or plain text. Check amount, date and vendor before approval."];
  if (!data.category) { data.category = "General"; warnings.push("Category was not found; General is used. Change it if needed."); }
  return [{ data, confidence: 0.8, warnings }];
}

function parseGenericLines(def: ImportTypeDef, lines: string[]): { data: Record<string, string>; confidence: number; warnings: string[] }[] {
  const rows: { data: Record<string, string>; confidence: number; warnings: string[] }[] = [];
  for (const line of lines) {
    let parts = line.split(/\s{2,}|\t|\s*\|\s*|;\s*|,\s*/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) {
      const phone = /(?:^|\s)([6-9]\d{9})(?:\s|$)/.exec(line);
      if (phone) {
        const rest = line.replace(phone[0], " ").trim();
        parts = [rest, phone[1]];
      } else {
        parts = line.split(/\s+/);
      }
    }
    const data: Record<string, string> = {};
    if (def.key === "employees") {
      const phoneIdx = parts.findIndex((p) => /^[6-9]\d{9}$/.test(p.replace(/\D/g, "")));
      const emailIdx = parts.findIndex((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
      const used = new Set<number>();
      if (phoneIdx >= 0) { data.phone = parts[phoneIdx]; used.add(phoneIdx); }
      if (emailIdx >= 0) { data.email = parts[emailIdx]; used.add(emailIdx); }
      data.name = parts.filter((_, i) => !used.has(i)).join(" ").trim();
      rows.push({ data, confidence: 0.6, warnings: ["Only name, phone and email were read from this line. Add role and branch in review."] });
    } else if (def.key === "expenses") {
      const date = parseDate(parts[0]) ? parts[0] : "";
      const idx = date ? 1 : 0;
      const amountIdx = parts.findIndex((p, i) => i >= idx && money(p.replace(/[^\d.]/g, "")) !== null);
      if (date) data.date = date;
      data.category = parts[idx] ?? "";
      if (amountIdx >= 0) {
        data.amount = parts[amountIdx].replace(/[^\d.]/g, "");
        data.description = parts.slice(idx + 1, amountIdx).join(" ");
        data.vendor = parts.slice(amountIdx + 1).join(" ");
      }
      rows.push({ data, confidence: 0.65, warnings: ["Check category, amount and vendor before approval."] });
    } else if (def.key === "customers") {
      const phoneIdx = parts.findIndex((p) => /^\d{10}$/.test(p.replace(/\D/g, "")));
      if (phoneIdx >= 0) { data.phone = parts[phoneIdx]; data.name = parts.filter((_, i) => i !== phoneIdx).join(" ").trim(); }
      else data.name = parts.join(" ");
      rows.push({ data, confidence: 0.6, warnings: ["Phone number was not clear. Check this row."] });
    } else if (def.key === "suppliers") {
      data.name = parts[0] ?? "";
      data.phone = parts.find((p) => /^\d{10}$/.test(p.replace(/\D/g, ""))) ?? "";
      const email = parts.find((p) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p));
      if (email) data.email = email;
      const gst = parts.find((p) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(p));
      if (gst) data.gstin = gst.toUpperCase();
      rows.push({ data, confidence: 0.6, warnings: ["Check supplier details before approval."] });
    }
  }
  return rows;
}

export function parseExtracted(def: ImportTypeDef, extracted: Extracted): { rows: { data: Record<string, string>; confidence: number; warnings: string[] }[]; skippedColumns: string[]; notes: string[] } {
  const notes: string[] = [];
  const skippedColumns: string[] = [];
  const base = extracted.confidence || (extracted.kind === "table" ? 1 : 0.8);
  let parsed: { data: Record<string, string>; confidence: number; warnings: string[] }[] = [];

  if (extracted.kind === "table") {
    const headers = extracted.rows.length ? Object.keys(extracted.rows[0]) : [];
    const forbidden = def.forbidden ?? [];
    const skipped: string[] = [];
    const mapping: { header: string; key: string | null; score: number }[] = headers.map((h) => {
      const n = norm(h);
      if (forbidden.some((f) => n === norm(f) || n.includes(norm(f)))) {
        skipped.push(h);
        return { header: h, key: null, score: 0 };
      }
      const m = matchHeader(def.fields, h);
      return { header: h, key: m?.key ?? null, score: m?.score ?? 0 };
    });
    if (skipped.length) {
      skippedColumns.push(...skipped);
      notes.push(`These columns were ignored for security or privacy: ${skipped.join(", ")}.`);
    }
    const unknown = mapping.filter((m) => !m.key && !skipped.includes(m.header)).map((m) => m.header);
    if (unknown.length) notes.push(`Unrecognised columns were ignored: ${unknown.join(", ")}.`);
    const matchedFields = new Set(mapping.map((m) => m.key).filter(Boolean));
    const missingRequired = def.fields.filter((f) => f.required && !matchedFields.has(f.key)).map((f) => f.label);
    if (missingRequired.length) notes.push(`Required columns not found in the header: ${missingRequired.join(", ")}.`);
    parsed = extracted.rows.map((rec) => {
      const data: Record<string, string> = {};
      let minScore = 1;
      let anyMatched = false;
      for (const m of mapping) {
        if (!m.key) continue;
        if (rec[m.header] !== undefined) {
          data[m.key] = String(rec[m.header] ?? "").trim();
          if (data[m.key]) { anyMatched = true; minScore = Math.min(minScore, m.score); }
        }
      }
      const conf = base * (anyMatched ? 0.6 + 0.38 * minScore : 0.5);
      return { data, confidence: conf, warnings: [] };
    });
  } else {
    if (def.key === "menu" || def.key === "product_catalogue") parsed = parseMenuLines(def, extracted.lines);
    else if (def.key === "opening_stock") parsed = parseOpeningStockLines(extracted.lines);
    else if (def.key === "recipes") parsed = parseRecipeLines(extracted.lines);
    else if (def.key === "purchase_invoices") parsed = parsePurchaseInvoiceLines(extracted.lines);
    else if (def.key === "expenses") {
      const receipt = parseExpenseReceiptLines(extracted.lines);
      if (receipt.length) parsed = receipt;
      else {
        const tableLike = lineTableToRecords(def, extracted.lines);
        parsed = tableLike.records.length
          ? tableLike.records.map((data) => ({ data, confidence: base * 0.95, warnings: [] }))
          : parseGenericLines(def, extracted.lines);
      }
    } else {
      const tableLike = lineTableToRecords(def, extracted.lines);
      parsed = tableLike.records.length
        ? tableLike.records.map((data) => ({ data, confidence: base * 0.95, warnings: [] }))
        : parseGenericLines(def, extracted.lines);
    }
    parsed = parsed.map((r) => ({ ...r, confidence: r.confidence * (base || 0.8) }));
  }
  return { rows: parsed, skippedColumns, notes };
}

/** Validate and enrich one parsed row for a tenant. */
export async function validateDraftRow(def: ImportTypeDef, tenantId: string, row: { data: Record<string, string>; confidence: number; warnings: string[] }, allRows?: { data: Record<string, string> }[]): Promise<DraftRow> {
  const warnings = [...row.warnings];
  let confidence = row.confidence;
  const data: Record<string, string> = {};
  for (const f of def.fields) data[f.key] = String(row.data[f.key] ?? "").trim();

  const branchList = await all<any>(`SELECT id, code, name FROM branches WHERE tenant_id = ? ORDER BY created_at`, tenantId);
  const resolveBranch = (v: string): string => {
    if (!v) return "";
    const found = branchList.find((b) => b.code.toLowerCase() === v.toLowerCase() || b.name.toLowerCase() === v.toLowerCase());
    if (found) return found.id;
    warnings.push(`Branch "${v}" was not found; the default branch will be used`);
    return "";
  };
  const isDup = async (table: string, where: string, ...params: any[]): Promise<string | null> => {
    const r = await get<any>(`SELECT id FROM ${table} WHERE tenant_id = ? AND ${where} LIMIT 1`, tenantId, ...params);
    return r?.id ?? null;
  };

  if (def.key === "menu" || def.key === "product_catalogue") {
    if (!data.category) data.category = def.key === "menu" ? "Imported Menu" : "Imported Catalogue";
    const p = money(data.price);
    if (p === null) { warnings.push("Price is missing or not a number"); confidence = Math.min(confidence, 0.4); data.price = ""; }
    else data.price = String(p);
    if (data.tax_percent) {
      const t = percent(data.tax_percent);
      if (t === null) { warnings.push("Tax % is not valid; default tax rate will be used"); data.tax_percent = ""; } else data.tax_percent = String(t);
    }
    if (data.veg) {
      const v = vegValue(data.veg);
      if (v === null) { warnings.push("Veg value not recognised; default is Veg"); data.veg = ""; } else data.veg = v === "1" ? "yes" : "no";
    }
    if (data.station) {
      const st = await get<any>(`SELECT code FROM kitchen_stations WHERE tenant_id = ? AND (lower(code) = lower(?) OR lower(name) = lower(?))`, tenantId, data.station, data.station);
      if (st) data.station = st.code; else { warnings.push(`Kitchen station "${data.station}" not found; the default station will be used`); data.station = ""; }
    }
  } else if (def.key === "employees") {
    const roleMap: Record<string, string> = {
      waiter: "waiter", server: "waiter", steward: "waiter", cashier: "cashier", billing: "cashier", kitchen: "kitchen", chef: "kitchen", cook: "kitchen",
      branch_manager: "branch_manager", manager: "branch_manager", "branch manager": "branch_manager", inventory_manager: "inventory_manager", inventory: "inventory_manager", store: "inventory_manager", "inventory manager": "inventory_manager",
    };
    const raw = norm(data.role || "waiter");
    if (raw && raw !== "waiter" && !roleMap[raw]) warnings.push(`Role "${data.role}" is not recognised; waiter will be used - change it in review`);
    data.role = roleMap[raw] ?? "waiter";
    if (data.branch) data.branch = resolveBranch(data.branch);
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { warnings.push("Email is not valid and will be ignored"); data.email = ""; }
    if (data.salary) {
      const s = money(data.salary);
      if (s === null) { warnings.push("Salary is not a valid number and will be 0"); data.salary = ""; }
    }
    if (data.joined_date) {
      const d = parseDate(data.joined_date);
      if (!d) { warnings.push("Joined date is not valid; today will be used"); data.joined_date = ""; } else data.joined_date = d;
    }
  } else if (def.key === "suppliers") {
    if (data.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i.test(data.gstin)) { warnings.push("GSTIN format looks wrong; it will be kept as entered"); }
  } else if (def.key === "customers") {
    data.phone = data.phone.replace(/[^\d+]/g, "");
    if (data.consent !== undefined && data.consent !== "") {
      const c = data.consent.toLowerCase();
      if (["yes", "y", "true", "1", "consented"].includes(c)) data.consent = "yes";
      else if (["no", "n", "false", "0", ""].includes(c)) data.consent = "no";
      else { warnings.push("Consent not recognised; set to no"); data.consent = "no"; }
    } else data.consent = "no";
  } else if (def.key === "expenses") {
    if (data.date) {
      const d = parseDate(data.date);
      if (!d) { warnings.push("Date is not valid; today will be used"); data.date = ""; } else data.date = d;
    }
    const a = money(data.amount);
    if (a === null || a <= 0) { warnings.push("Amount must be greater than zero"); confidence = Math.min(confidence, 0.4); data.amount = ""; }
    else data.amount = String(a);
    const method = (data.payment_method || "CASH").toUpperCase();
    if (["CASH", "UPI", "CARD", "OTHER"].includes(method)) data.payment_method = method;
    else { warnings.push("Payment method not recognised; CASH will be used"); data.payment_method = "CASH"; }
  } else if (def.key === "opening_stock") {
    const u = normUnit(data.unit);
    if (!u.unit) { warnings.push("Unit not recognised; g will be used"); data.unit = "g"; }
    const q = money(data.quantity);
    if (q === null || q <= 0) { warnings.push("Quantity must be greater than zero"); confidence = Math.min(confidence, 0.4); data.quantity = ""; }
    else if (u.unit) {
      data.unit = u.unit;
      data.quantity = String(q * u.factor);
      if (u.factor !== 1 && money(data.unit_cost) !== null) data.unit_cost = String(Number(money(data.unit_cost)) / u.factor);
    }
    if (data.unit_cost) {
      const c = money(data.unit_cost);
      if (c === null) { warnings.push("Unit cost is not valid and will be 0"); data.unit_cost = ""; } else data.unit_cost = String(c);
    } else data.unit_cost = "0";
    if (data.reorder_level) {
      const r = money(data.reorder_level);
      data.reorder_level = r === null ? "" : String(r);
    } else data.reorder_level = "0";
    if (data.branch) data.branch = resolveBranch(data.branch);
  } else if (def.key === "purchase_invoices") {
    if (data.invoice_date) {
      const d = parseDate(data.invoice_date);
      if (!d) { warnings.push("Invoice date is not valid"); data.invoice_date = ""; } else data.invoice_date = d;
    }
    const q = money(data.quantity);
    if (q === null || q <= 0) { warnings.push("Quantity must be greater than zero"); confidence = Math.min(confidence, 0.4); data.quantity = ""; } else data.quantity = String(q);
    const c = money(data.unit_cost);
    if (c === null) { warnings.push("Rate is missing or not a number"); confidence = Math.min(confidence, 0.4); data.unit_cost = ""; } else data.unit_cost = String(c);
    const u = normUnit(data.unit || "g");
    if (!u.unit) warnings.push("Unit not recognised; g will be used");
    data.unit = u.unit ?? "g";
    if (u.factor !== 1) {
      if (data.quantity) data.quantity = String(Number(data.quantity) * u.factor);
      if (data.unit_cost) data.unit_cost = String(Number(data.unit_cost) / u.factor);
      warnings.push(`Unit ${data.unit} converted to g/ml`);
    }
  } else if (def.key === "recipes") {
    const q = money(data.quantity);
    if (q === null || q <= 0) { warnings.push("Quantity must be greater than zero"); confidence = Math.min(confidence, 0.4); data.quantity = ""; } else data.quantity = String(q);
    if (data.yield_qty) {
      const y = money(data.yield_qty);
      data.yield_qty = y && y >= 1 ? String(Math.round(y)) : "1";
    } else data.yield_qty = "1";
  }

  // Required fields.
  for (const f of def.fields) {
    if (f.required && !data[f.key]) {
      if (!warnings.some((w) => w.toLowerCase().includes(f.label.toLowerCase()))) warnings.push(`${f.label} is required`);
      confidence = Math.min(confidence, 0.3);
    }
  }

  // Duplicate detection.
  let duplicateOf: string | null = null;
  if (def.key === "menu" || def.key === "product_catalogue") {
    if (data.name) duplicateOf = await isDup("products", "lower(name) = lower(?)", data.name);
  } else if (def.key === "employees") {
    if (data.email) duplicateOf = await isDup("employees", "lower(email) = lower(?)", data.email);
    if (!duplicateOf && data.phone) duplicateOf = await isDup("employees", "phone = ?", data.phone);
  } else if (def.key === "suppliers") {
    if (data.name) duplicateOf = await isDup("suppliers", "lower(name) = lower(?)", data.name);
  } else if (def.key === "customers") {
    if (data.phone) duplicateOf = await isDup("customers", "phone = ?", data.phone);
  } else if (def.key === "purchase_invoices") {
    if (data.invoice_number && data.supplier_name) {
      const r = await get<any>(`SELECT id FROM purchase_orders WHERE tenant_id = ? AND lower(notes) LIKE lower(?) LIMIT 1`, tenantId, `%invoice ${data.invoice_number.toLowerCase()}%`);
      if (r) duplicateOf = r.id;
    }
  } else if (def.key === "recipes") {
    if (data.product_name) {
      const r = await get<any>(`SELECT rc.id FROM recipes rc JOIN products p ON p.id = rc.product_id WHERE p.tenant_id = ? AND lower(p.name) = lower(?) LIMIT 1`, tenantId, data.product_name);
      if (r) duplicateOf = r.id;
    }
  } else if (def.key === "opening_stock") {
    if (data.ingredient_name) {
      const r = await get<any>(
        `SELECT sm.id FROM stock_movements sm JOIN ingredients i ON i.id = sm.ingredient_id WHERE sm.tenant_id = ? AND sm.movement_type = 'OPENING' AND lower(i.name) = lower(?) LIMIT 1`,
        tenantId, data.ingredient_name,
      );
      if (r) duplicateOf = r.id;
    }
  }
  if (!duplicateOf && allRows) {
    // In-batch duplicate check on the main natural key.
    const keyField = def.key === "opening_stock" ? "ingredient_name" : def.key === "recipes" ? "product_name" : def.key === "purchase_invoices" ? "item_name" : def.key === "customers" ? "phone" : def.key === "employees" ? (data.email ? "email" : "name") : "name";
    if (def.key !== "purchase_invoices") {
      const idx = allRows.indexOf(row as any);
      if (idx > 0 && data[keyField]) {
        const prev = allRows.slice(0, idx).findIndex((r) => String((r.data as any)[keyField] ?? "").toLowerCase() === data[keyField].toLowerCase());
        if (prev >= 0) duplicateOf = `row ${prev + 1}`;
      }
    }
  }
  if (duplicateOf) {
    warnings.push(`Possible duplicate (${duplicateOf.startsWith("row ") ? `same as ${duplicateOf}` : "already exists"})`);
    confidence = Math.min(confidence, 0.6);
  }

  const finalConfidence = Math.max(0, Math.min(1, Number(confidence.toFixed(2))));
  return { rowNumber: 0, data, confidence: finalConfidence, warnings, duplicateOf };
}

// ---------- Commit approved rows to business records ----------

async function nextNumber(tenantId: string, table: string, column: string, prefix: string): Promise<string> {
  const rows = await all<any>(`SELECT ${column} AS n FROM ${table} WHERE tenant_id = ?`, tenantId);
  let max = 0;
  for (const r of rows) {
    const m = new RegExp(`^${prefix}(\\d+)$`).exec(String(r.n ?? ""));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${String(max + 1).padStart(5, "0")}`;
}

async function findOrCreateCategory(tenantId: string, name: string): Promise<string> {
  const existing = await get<any>(`SELECT id FROM categories WHERE tenant_id = ? AND lower(name) = lower(?)`, tenantId, name);
  if (existing) return existing.id;
  const id = uid();
  const max = (await get<{ m: number }>(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories WHERE tenant_id = ?`, tenantId))?.m ?? 0;
  await run(`INSERT INTO categories (id, tenant_id, name, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?)`, id, tenantId, name.slice(0, 60), max + 1, 1, now());
  return id;
}

export interface CommitOutcome {
  targetId: string | null;
  invites?: { employeeId: string; email: string; token: string }[];
}

export async function commitRow(def: ImportTypeDef, ctx: CommitContext, data: Record<string, string>, rowIds: string[]): Promise<CommitOutcome> {
  const ts = now();
  const { tenantId } = ctx;
  switch (def.key) {
    case "menu":
    case "product_catalogue": {
      const categoryId = await findOrCreateCategory(tenantId, data.category || "Imported Menu");
      const station = data.station
        ? await get<any>(`SELECT id FROM kitchen_stations WHERE tenant_id = ? AND lower(code) = lower(?)`, tenantId, data.station)
        : await get<any>(`SELECT id FROM kitchen_stations WHERE tenant_id = ? ORDER BY sort_order LIMIT 1`, tenantId);
      const taxComp = await get<any>(`SELECT rate_bps FROM tax_components WHERE tenant_id = ? AND is_default = 1 ORDER BY rate_bps LIMIT 1`, tenantId) ?? await get<any>(`SELECT rate_bps FROM tax_components WHERE tenant_id = ? ORDER BY rate_bps LIMIT 1`, tenantId);
      const taxBps = data.tax_percent ? Math.round(Number(data.tax_percent) * 100) : taxComp?.rate_bps ?? 500;
      const id = uid();
      const veg = data.veg ? vegValue(data.veg) === "1" : true;
      const pricePaise = Math.round(Number(data.price) * 100);
      const sku = data.sku || null;
      const max = (await get<{ m: number }>(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM products WHERE tenant_id = ?`, tenantId))?.m ?? 0;
      await run(
        `INSERT INTO products (id, tenant_id, category_id, station_id, name, sku, description, price_paise, tax_rate_bps, is_veg, is_available, color, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, tenantId, categoryId, station?.id ?? null, data.name, sku, data.description || null, pricePaise, taxBps, veg ? 1 : 0, 1, veg ? "#15803d" : "#b45309", max + 1, ts, ts,
      );
      if (station?.id) await run(`INSERT OR IGNORE INTO product_station_mappings (product_id, station_id) VALUES (?,?)`, id, station.id);
      await run(`INSERT INTO menu_price_history (id, tenant_id, product_id, old_price_paise, new_price_paise, changed_by, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, id, null, pricePaise, ctx.userName || "Import", ts);
      return { targetId: id };
    }
    case "employees": {
      const branchId = data.branch || ctx.branchId || (await get<any>(`SELECT id FROM branches WHERE tenant_id = ? ORDER BY created_at LIMIT 1`, tenantId))?.id;
      if (!branchId) throw new Error("No branch exists for this organisation");
      let seq = ((await get<{ c: number }>(`SELECT COUNT(*) AS c FROM employees WHERE tenant_id = ?`, tenantId))?.c ?? 0) + 1;
      let code = `EMP${String(seq).padStart(3, "0")}`;
      while (await get(`SELECT id FROM employees WHERE tenant_id = ? AND code = ?`, tenantId, code)) { seq++; code = `EMP${String(seq).padStart(3, "0")}`; }
      const id = uid();
      const roleTitle = data.role.split("_").map((s) => s[0].toUpperCase() + s.slice(1)).join(" ");
      const salaryPaise = data.salary ? Math.round(Number(data.salary) * 100) : 0;
      await run(
        `INSERT INTO employees (id, tenant_id, branch_id, user_id, code, name, role_title, phone, email, salary_paise, joined_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, tenantId, branchId, null, code, data.name, roleTitle, data.phone || null, data.email || null, salaryPaise, data.joined_date || ts.slice(0, 10), 1, ts,
      );
      const invites: { employeeId: string; email: string; token: string }[] = [];
      if (data.email) {
        const roleId = `role_${data.role}`;
        const token = await createInvitation(tenantId, branchId, id, data.email, roleId, ctx.userId);
        invites.push({ employeeId: id, email: data.email, token });
      }
      return { targetId: id, invites };
    }
    case "suppliers": {
      const id = uid();
      await run(
        `INSERT INTO suppliers (id, tenant_id, name, contact_person, phone, email, gstin, address, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        id, tenantId, data.name, data.contact_person || null, data.phone || null, data.email || null, data.gstin ? data.gstin.toUpperCase() : null, data.address || null, 1, ts,
      );
      return { targetId: id };
    }
    case "customers": {
      const id = uid();
      await run(
        `INSERT INTO customers (id, tenant_id, name, phone, email, tags, marketing_consent, created_at) VALUES (?,?,?,?,?,?,?,?)`,
        id, tenantId, data.name, data.phone, data.email || null, data.tags || null, data.consent === "yes" ? 1 : 0, ts,
      );
      return { targetId: id };
    }
    case "expenses": {
      const branchId = ctx.branchId || (await get<any>(`SELECT id FROM branches WHERE tenant_id = ? ORDER BY created_at LIMIT 1`, tenantId))?.id;
      if (!branchId) throw new Error("No branch exists for this organisation");
      const id = uid();
      const amountPaise = Math.round(Number(data.amount) * 100);
      if (!(amountPaise > 0)) throw new Error("Amount must be greater than zero");
      const paidAt = new Date(`${data.date || ts.slice(0, 10)}T12:00:00+05:30`).toISOString();
      await run(
        `INSERT INTO expenses (id, tenant_id, branch_id, category, description, amount_paise, payment_method, vendor, paid_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        id, tenantId, branchId, data.category || "General", data.description || "Imported expense", amountPaise, data.payment_method || "CASH", data.vendor || null, paidAt, ctx.userId, ts,
      );
      return { targetId: id };
    }
    case "opening_stock": {
      const branchId = data.branch || ctx.branchId || (await get<any>(`SELECT id FROM branches WHERE tenant_id = ? ORDER BY created_at LIMIT 1`, tenantId))?.id;
      if (!branchId) throw new Error("No branch exists for this organisation");
      const unit = (data.unit === "ml" || data.unit === "pcs" ? data.unit : "g") as "g" | "ml" | "pcs";
      const unitCost = Math.round(Number(data.unit_cost || 0) * 100);
      let ing = await get<any>(`SELECT * FROM ingredients WHERE tenant_id = ? AND lower(name) = lower(?)`, tenantId, data.ingredient_name);
      if (!ing) {
        const ingId = uid();
        await run(`INSERT INTO ingredients (id, tenant_id, name, sku, unit, cost_per_unit_paise, reorder_level, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, ingId, tenantId, data.ingredient_name, null, unit, unitCost, Number(data.reorder_level || 0), 1, ts);
        ing = { id: ingId };
      }
      const qty = Number(data.quantity);
      if (!(qty > 0)) throw new Error("Quantity must be greater than zero");
      const bal = await get<any>(`SELECT * FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?`, branchId, ing.id);
      const after = (bal?.quantity ?? 0) + qty;
      if (bal) await run(`UPDATE stock_balances SET quantity = ?, updated_at = ? WHERE id = ?`, after, ts, bal.id);
      else await run(`INSERT INTO stock_balances (id, tenant_id, branch_id, ingredient_id, quantity, updated_at) VALUES (?,?,?,?,?,?)`, uid(), tenantId, branchId, ing.id, after, ts);
      await run(
        `INSERT INTO stock_movements (id, tenant_id, branch_id, ingredient_id, movement_type, quantity_delta, balance_after, unit_cost_paise, reason, reference_type, reference_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        uid(), tenantId, branchId, ing.id, "OPENING", qty, after, unitCost, "Opening stock (Smart Import)", "IMPORT", ctx.jobId, ctx.userId, ts,
      );
      return { targetId: ing.id };
    }
    case "recipes": {
      const product = await get<any>(`SELECT id FROM products WHERE tenant_id = ? AND lower(name) = lower(?)`, tenantId, data.product_name);
      if (!product) throw new Error(`Product not found: ${data.product_name}`);
      let ing = await get<any>(`SELECT id FROM ingredients WHERE tenant_id = ? AND lower(name) = lower(?)`, tenantId, data.ingredient_name);
      if (!ing) {
        const ingId = uid();
        await run(`INSERT INTO ingredients (id, tenant_id, name, sku, unit, cost_per_unit_paise, reorder_level, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, ingId, tenantId, data.ingredient_name, null, "g", 0, 0, 1, ts);
        ing = { id: ingId };
      }
      let recipe = await get<any>(`SELECT id FROM recipes WHERE product_id = ?`, product.id);
      if (!recipe) {
        const rid = uid();
        await run(`INSERT INTO recipes (id, tenant_id, product_id, yield_qty, notes, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, rid, tenantId, product.id, Number(data.yield_qty || 1), "Created from Smart Import", 1, ts);
        recipe = { id: rid };
      }
      const existingItem = await get<any>(`SELECT id FROM recipe_items WHERE recipe_id = ? AND ingredient_id = ?`, recipe.id, ing.id);
      if (existingItem) await run(`UPDATE recipe_items SET quantity = ? WHERE id = ?`, Number(data.quantity), existingItem.id);
      else await run(`INSERT INTO recipe_items (id, recipe_id, ingredient_id, quantity) VALUES (?,?,?,?)`, uid(), recipe.id, ing.id, Number(data.quantity));
      return { targetId: recipe.id };
    }
    default:
      throw new Error("Unsupported import type");
  }
}

/** Purchase invoices: all approved rows become ONE draft purchase order. No stock movement. */
export async function commitPurchaseInvoice(ctx: CommitContext, rows: { id: string; data: Record<string, string> }[]): Promise<string> {
  if (!rows.length) fail(400, "No rows are selected for approval", "VALIDATION");
  const tenantId = ctx.tenantId;
  const ts = now();
  const branchId = ctx.branchId || (await get<any>(`SELECT id FROM branches WHERE tenant_id = ? ORDER BY created_at LIMIT 1`, tenantId))?.id;
  if (!branchId) fail(400, "No branch exists for this organisation", "VALIDATION");
  const first = rows[0].data;
  const supplierName = first.supplier_name?.trim();
  if (!supplierName) fail(400, "Supplier name is required for a purchase invoice", "VALIDATION");
  let supplier = await get<any>(`SELECT * FROM suppliers WHERE tenant_id = ? AND lower(name) = lower(?)`, tenantId, supplierName);
  if (!supplier) {
    const sid = uid();
    await run(`INSERT INTO suppliers (id, tenant_id, name, contact_person, phone, email, gstin, address, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, sid, tenantId, supplierName, null, first.supplier_phone || null, null, first.gstin || null, null, 1, ts);
    supplier = { id: sid, name: supplierName };
  }
  let total = 0;
  const lines: { ingredientId: string; quantity: number; unitCostPaise: number }[] = [];
  for (const r of rows) {
    const d = r.data;
    if (!d.item_name) fail(400, `Row ${r.id}: item name is required`, "VALIDATION");
    const qty = Number(d.quantity);
    const costRupees = Number(d.unit_cost);
    if (!(qty > 0) || !(costRupees >= 0)) fail(400, `Row ${r.id}: quantity and rate must be valid`, "VALIDATION");
    let ing = await get<any>(`SELECT * FROM ingredients WHERE tenant_id = ? AND lower(name) = lower(?)`, tenantId, d.item_name);
    const unit = d.unit === "ml" || d.unit === "pcs" ? d.unit : "g";
    if (!ing) {
      const iid = uid();
      await run(`INSERT INTO ingredients (id, tenant_id, name, sku, unit, cost_per_unit_paise, reorder_level, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, iid, tenantId, d.item_name, null, unit, Math.round(costRupees * 100), 0, 1, ts);
      ing = { id: iid };
    }
    const unitCostPaise = Math.round(costRupees * 100);
    lines.push({ ingredientId: ing.id, quantity: qty, unitCostPaise });
    total += Math.round(qty * unitCostPaise);
  }
  const poId = uid();
  const poNumber = await nextNumber(tenantId, "purchase_orders", "po_number", "PO-");
  const invNo = first.invoice_number ? `Invoice ${first.invoice_number}` : "Invoice (number not provided)";
  const invDate = first.invoice_date ? ` dated ${first.invoice_date}` : "";
  const billRef = ctx.documentId ? ` Original bill attached (document ${ctx.documentId}).` : "";
  const notes = `Imported from ${invNo}${invDate}.${billRef} Draft only - confirm goods received to move stock.`.slice(0, 480);
  await run(
    `INSERT INTO purchase_orders (id, tenant_id, branch_id, po_number, supplier_id, status, total_paise, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
    poId, tenantId, branchId, poNumber, supplier.id, "DRAFT", total, notes, ctx.userId, ts,
  );
  for (const l of lines) {
    await run(`INSERT INTO purchase_order_items (id, purchase_order_id, ingredient_id, quantity, unit_cost_paise, received_qty) VALUES (?,?,?,?,?,?)`, uid(), poId, l.ingredientId, l.quantity, l.unitCostPaise, 0);
  }
  return poId;
}

export async function createInvitation(
  tenantId: string,
  branchId: string,
  employeeId: string,
  email: string,
  roleId: string,
  invitedBy: string,
  opts: { ttlHours?: number; kind?: "OWNER" | "STAFF" } = {},
): Promise<string> {
  const token = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
  const tokenHash = new Bun.CryptoHasher("sha256").update(token).digest("hex");
  const id = uid();
  const ttlHours = Math.min(168, Math.max(1, Number(opts.ttlHours ?? 72) || 72));
  const expires = new Date(Date.now() + ttlHours * 3600000).toISOString();
  await run(
    `INSERT INTO employee_invitations (id, tenant_id, branch_id, employee_id, email, role_id, token_hash, status, expires_at, invited_by, invite_kind, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, tenantId, branchId, employeeId, email.toLowerCase(), roleId, tokenHash, "PENDING", expires, invitedBy, opts.kind ?? "STAFF", now(),
  );
  return token;
}
