export interface HelpArticleSeed {
  slug: string;
  title: string;
  summary: string;
  category: string;
  roles?: string[];
  contextKeys?: string[];
  body: string;
  sortOrder?: number;
}

/** Curated in-app help articles. The Help Centre also serves the markdown files in docs/. */
export const HELP_ARTICLES: HelpArticleSeed[] = [
  {
    slug: "getting-started",
    title: "Getting started with KAROBIX",
    summary: "Set up your organisation, branch, menu and team in the right order.",
    category: "Getting started",
    roles: ["owner", "admin", "branch_manager"],
    contextKeys: ["dashboard"],
    sortOrder: 1,
    body: `## First steps

1. Complete **business setup** (or ask KAROBIX to set it up for you).
2. Add your **menu** - by hand, or with **Smart Import** from Excel, CSV, PDF or a menu photo.
3. Add **tables** and invite your **team**.
4. Record **opening stock** and suppliers before you start billing.
5. Check your **tax rates** in Settings with your accountant.

## What to check before go-live

- Menu prices and GST rates are right.
- Each staff member has the right role.
- Stock opening balances are entered.
- A test bill is generated and paid in each payment mode you accept.`,
  },
  {
    slug: "smart-import",
    title: "Smart Import Centre: how imports work",
    summary: "Upload files, review draft rows, then approve. Nothing is saved until you approve.",
    category: "Smart Import",
    roles: ["owner", "admin", "branch_manager", "inventory_manager"],
    contextKeys: ["imports", "menu", "inventory", "employees", "suppliers", "customers", "expenses"],
    sortOrder: 2,
    body: `## The flow

1. **Choose a category** - menu, product catalogue, employees, suppliers, customers, expenses, opening stock, purchase invoices or recipes.
2. **Add your file or paste text** - Excel, CSV, PDF (with a text layer) or an image (OCR). You can also paste CSV or plain text by hand.
3. **Review the draft rows** - every row shows a confidence score and warnings. Edit any field. Duplicate rows are flagged.
4. **Approve selected rows** - only approved rows create real records.

## Good to know

- Imports never publish data by themselves. Approval is always a separate step by a person.
- Employee files cannot contain passwords, Aadhaar, PAN or bank details. Those columns are ignored on purpose.
- A purchase invoice creates a **draft purchase order**. Stock goes up only after you confirm the goods receipt.
- If the OCR engine is not available, the screen says so. You can paste text or CSV instead.`,
  },
  {
    slug: "menu-import",
    title: "Import a menu from Excel, CSV, PDF or a photo",
    summary: "Supported columns, price format and how categories are matched.",
    category: "Smart Import",
    roles: ["owner", "admin", "branch_manager", "inventory_manager"],
    contextKeys: ["imports", "menu"],
    sortOrder: 3,
    body: `## Columns

| Column | Required | Notes |
| --- | --- | --- |
| Category | No | Created if it does not exist. Default: "Imported Menu" |
| Name | Yes | Product name |
| Price | Yes | In rupees, e.g. 280 or 280.50 |
| Tax % | No | Defaults to your default GST rate |
| Veg | No | yes/no or veg/non-veg |
| Station | No | Kitchen station code or name, e.g. MAIN |

## PDF and photo rules

- In a text or OCR result, a line with a trailing number is read as **item + price**.
- A short line without a number is read as a **category heading**.
- OCR can misread characters. Always check low-confidence rows before approval.`,
  },
  {
    slug: "employee-import",
    title: "Bulk import employees safely",
    summary: "What is imported, what is ignored, and how invitations work.",
    category: "Smart Import",
    roles: ["owner", "admin", "branch_manager"],
    contextKeys: ["imports", "employees"],
    sortOrder: 4,
    body: `## Columns

Name (required), Phone, Email, Role, Branch, Salary, Joined date.

## Security rules

- **Passwords are never read from spreadsheets.** Each employee with an email gets a secure invitation link to set their own password.
- **Aadhaar, PAN, bank account, IFSC and UPI columns are not extracted.** They are listed as skipped in the review screen.
- Employees without an email are created without a login. You can invite them later.

## Bulk changes

Use **Bulk actions** on the Employees page to change branch or deactivate several people. Deactivation needs a second confirmation and signs them out.`,
  },
  {
    slug: "purchase-invoice",
    title: "Import a purchase invoice (draft purchase order)",
    summary: "Invoices create DRAFT purchase orders. Stock changes only after goods receipt.",
    category: "Smart Import",
    roles: ["owner", "admin", "branch_manager", "inventory_manager"],
    contextKeys: ["imports", "inventory", "suppliers"],
    sortOrder: 5,
    body: `## Flow

1. Import the invoice file or paste its line items.
2. Review supplier, invoice number and line items. Missing suppliers or ingredients are created on approval.
3. Approve - KAROBIX creates a **DRAFT purchase order** and keeps the original bill attached to it.
4. When goods actually arrive, open the purchase order and **confirm goods received**.

## Stock rule

The draft purchase order does **not** change stock. Only the goods receipt posts stock movements. Every movement is written to the stock ledger with the receipt as its reference.`,
  },
  {
    slug: "opening-stock",
    title: "Import opening stock",
    summary: "Enter your real stock on the day you start using KAROBIX.",
    category: "Smart Import",
    roles: ["owner", "admin", "branch_manager", "inventory_manager"],
    contextKeys: ["imports", "inventory"],
    sortOrder: 6,
    body: `Columns: Ingredient name, Unit (g, ml or pcs), Quantity, Unit cost (₹), Reorder level, Branch.

On approval, KAROBIX creates missing ingredients and posts an **OPENING** stock movement in the stock ledger. If a balance already exists for that branch, the quantity is added to it. Approve opening stock once - do not import it twice.`,
  },
  {
    slug: "billing-and-payments",
    title: "Billing, invoices and payments",
    summary: "How KAROBIX builds an invoice and records payments.",
    category: "Daily operations",
    roles: ["owner", "admin", "branch_manager", "cashier", "accountant"],
    contextKeys: ["billing", "invoices", "payments", "go", "tables", "orders"],
    sortOrder: 7,
    body: `- Open orders appear on **Billing**. Generate the invoice when the bill is requested.
- An invoice is **FINALIZED** when created. It can be paid partially or in full.
- Cash and counter payments are recorded at once. Online payments start as **PENDING** until the gateway confirms them.
- Refunds and cancellations are never silent. They create credit notes and audit entries.
- All amounts are stored in paise. Tax rates are stored in basis points (500 = 5%).`,
  },
  {
    slug: "inventory-and-purchases",
    title: "Stock, recipes and goods receipts",
    summary: "Stock changes only through approved ledger movements.",
    category: "Daily operations",
    roles: ["owner", "admin", "branch_manager", "inventory_manager"],
    contextKeys: ["inventory", "suppliers"],
    sortOrder: 8,
    body: `- **Stock balances** are per branch and ingredient.
- Every change is a row in the **stock ledger** (opening, purchase, sale deduction, adjustment, wastage).
- Sales deduct stock using the recipe linked to the product.
- Purchase orders start as **DRAFT**. Sending an order sets it to ORDERED. Receiving goods creates a goods receipt (GRN) and posts PURCHASE movements.
- Imported invoices stay in DRAFT and do not move stock until you confirm goods received.`,
  },
  {
    slug: "white-glove-onboarding",
    title: "White-glove onboarding and your specialist",
    summary: "What a KAROBIX Implementation Specialist can see and do, and how you stay in control.",
    category: "Onboarding",
    roles: ["owner", "admin"],
    contextKeys: ["onboarding", "onboarding-tracker", "onboarding-settings"],
    sortOrder: 9,
    body: `## You stay in control

- A specialist can work on your setup **only after you authorise access**.
- You choose the **number of days**. Access ends automatically when the time runs out.
- You choose separately whether the specialist may view **financial data** and **employee data**.
- Every specialist session is visible in your tracker. You can **revoke access** at any time.
- Specialists never see passwords, payment credentials or gateway secrets. They cannot sign in as you.
- Every action is written to your **Activity log**.

## Progress tracking

Your setup is split into 10 phases. Each task has a status: Not started, In progress, Waiting for owner, Waiting for support, Needs review, Completed or Blocked. You and your specialist can comment on tasks.

The **launch checklist** has 18 items. The request can move to **Ready for launch** only when every item is done.`,
  },
  {
    slug: "reports-and-audit",
    title: "Reports, analytics and the activity log",
    summary: "Where to find sales, stock and audit information.",
    category: "Daily operations",
    roles: ["owner", "admin", "branch_manager", "accountant", "auditor"],
    contextKeys: ["reports", "analytics", "audit"],
    sortOrder: 10,
    body: `- **Analytics** shows 14-day sales trends and branch comparison.
- **Reports** exports sales, tax, stock and expense reports as CSV.
- **Activity log** shows who did what, when, with a correlation id. Audit rows cannot be edited or deleted.
- Document downloads are also logged in the Document Centre.`,
  },
];
