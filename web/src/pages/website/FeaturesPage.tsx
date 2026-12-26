import { Link } from "react-router-dom";
import { usePageMeta } from "../../marketing/seo";
import { Container, CtaBand, Eyebrow, PageIntro, PhoneShot, ProductShot } from "../../marketing/components";

type GlyphKind = "receipt" | "ticket" | "grid" | "box" | "people" | "chart" | "doc" | "branch" | "phone" | "shield";

interface Feature {
  name: string;
  what: string;
  problem: string;
  benefit: string;
  glyph: GlyphKind;
}

interface FeatureGroup {
  id: string;
  number: string;
  title: string;
  intro: string;
  image?: { src: string; label: string; alt: string; caption: string };
  phones?: boolean;
  notePanel?: { title: string; lines: string[] };
  features: Feature[];
}

const GROUPS: FeatureGroup[] = [
  {
    id: "billing",
    number: "01",
    title: "Restaurant sales and billing",
    intro: "A counter built for the pace of service: bill requests, open orders, approved discounts, clean tax invoices and payments that stay attached to the bill.",
    image: {
      src: "/product/billing.webp",
      label: "KAROBIX Control · Billing counter",
      alt: "KAROBIX billing counter showing bill requests, open orders and collection totals",
      caption: "Actual billing counter screen with sample data.",
    },
    features: [
      {
        name: "GST invoices",
        glyph: "receipt",
        what: "Generates sequential invoices with taxable value, CGST, SGST or IGST, rounding and a printable tax summary. Open any invoice and use the browser print dialog to print or save as PDF.",
        problem: "Handwritten bills and spreadsheet totals make tax calculation and reconciliation slow and unreliable.",
        benefit: "Customers get a proper invoice, and the accountant gets consistent tax records from each sale.",
      },
      {
        name: "Bill requests and open orders",
        glyph: "ticket",
        what: "Shows waiter bill requests, open orders and unpaid invoices in a prioritised counter view with today's collection alongside.",
        problem: "Cashiers otherwise chase waiters or search through tables to find out who wants to pay.",
        benefit: "The counter always knows the next bill to prepare and nothing waits unnoticed.",
      },
      {
        name: "Multiple payments per invoice",
        glyph: "receipt",
        what: "Records counter payments (cash, UPI, card, other) or a clearly labelled sandbox gateway simulation. More than one payment can be applied to the same invoice until it is paid.",
        problem: "Guests split payments between cash and UPI, or pay part now and the rest later.",
        benefit: "One invoice shows every payment and the remaining balance without a second bill.",
      },
      {
        name: "Discounts with approval",
        glyph: "shield",
        what: "Counter staff can request a percentage or flat discount. A user with approval permission accepts or rejects it, and the decision is stored with the invoice.",
        problem: "Verbal discounts are hard to verify and easy to misuse.",
        benefit: "Owners stay in control of margin while staff still serve the guest quickly.",
      },
      {
        name: "Refunds and credit notes",
        glyph: "doc",
        what: "Tracks the refundable balance in paise, allows full or partial refunds, blocks over-refunds, creates a credit note and records a failed refund attempt so it can be retried. A refund is only marked refunded when it actually succeeds.",
        problem: "Partial refunds are error-prone, and a second attempt can easily return more money than the customer paid.",
        benefit: "Accurate refund amounts, an approval step and a clear history of what was returned.",
      },
      {
        name: "Invoice cancellation",
        glyph: "doc",
        what: "Eligible invoices can be cancelled with a reason. KAROBIX issues a credit note, reverses the recorded payments and posts proportional stock reversals where recipes apply.",
        problem: "A billing mistake needs correction without deleting the original sale from the books.",
        benefit: "The original invoice stays in the audit trail while the balance is corrected properly.",
      },
    ],
  },
  {
    id: "kitchen",
    number: "02",
    title: "Orders and kitchen operations",
    intro: "The floor and the kitchen work from one order. Orders are sent once, split by station and tracked from preparation to service.",
    image: {
      src: "/product/kitchen.webp",
      label: "KAROBIX Kitchen · Board",
      alt: "KAROBIX Kitchen board with tickets grouped by status",
      caption: "Actual KAROBIX Kitchen board with sample data.",
    },
    features: [
      {
        name: "Dine-in, takeaway and delivery orders",
        glyph: "ticket",
        what: "Creates orders for dine-in tables, takeaway or delivery, with guest count, waiter and item notes where relevant.",
        problem: "Different order types need different handling, but staff should not learn three separate flows.",
        benefit: "One order flow covers the ways customers buy, and reports can separate them.",
      },
      {
        name: "Order rounds and additions",
        glyph: "ticket",
        what: "Adds new rounds to an existing order without opening a second bill. Each round is recorded and sent to the kitchen as a new ticket.",
        problem: "Guests often order more during a meal, and the kitchen needs to know only what is new.",
        benefit: "The guest keeps one bill while the kitchen gets a fresh ticket for the added items.",
      },
      {
        name: "KOT routing by station",
        glyph: "box",
        what: "When an order is sent, each item is routed to its mapped kitchen station, such as main kitchen, beverages, desserts or bakery. Only the items for that station appear on its ticket.",
        problem: "A single combined slip makes every station read the whole order and slows down the line.",
        benefit: "Each station sees only what it has to prepare, in the order it arrived.",
      },
      {
        name: "Kitchen Display System",
        glyph: "chart",
        what: "A full-screen, kitchen-only board. Tickets move through New, Accepted, Preparing, Ready and Served. Staff can filter by station and the board refreshes automatically.",
        problem: "Paper slips get lost, smudged or shouted across a noisy kitchen.",
        benefit: "Kitchen staff get a clear queue and the floor can see preparation progress without asking.",
      },
      {
        name: "Cancellations with reasons",
        glyph: "doc",
        what: "Cancels an order or item through a recorded action with a reason, keeps the history and reverses linked stock where applicable.",
        problem: "Edits made after the fact make it difficult to understand what actually happened.",
        benefit: "Managers can trace the sequence of events and see who changed an order.",
      },
    ],
  },
  {
    id: "floor-menu",
    number: "03",
    title: "Table and menu management",
    intro: "A floor plan that reflects the room right now, and a menu that prices, describes and routes dishes correctly.",
    image: {
      src: "/product/tables.webp",
      label: "KAROBIX Control · Tables",
      alt: "KAROBIX table floor plan grouped by dining area with table status",
      caption: "Actual table floor plan with sample data.",
    },
    features: [
      {
        name: "Floor plan by dining area",
        glyph: "grid",
        what: "Shows tables grouped by area with free, occupied, bill pending and reserved status, running amount and item count.",
        problem: "Hosts and waiters need to know which table needs attention at a glance during a rush.",
        benefit: "Faster seating, fewer forgotten tables and a clean handover between shifts.",
      },
      {
        name: "Reservations",
        glyph: "grid",
        what: "Stores reservations with guest name, phone, party size, date and time, plus notes, beside the floor plan.",
        problem: "Reservation notebooks get overwritten and guests get missed on busy nights.",
        benefit: "The host sees bookings next to the live floor and can plan tables before service.",
      },
      {
        name: "Menu with variants, add-ons and stations",
        glyph: "doc",
        what: "Organises categories and dishes with veg/non-veg mark, HSN code, price, tax rate, kitchen station, variants and add-on modifiers.",
        problem: "When menu details live in several places, prices, taxes or kitchen routing become wrong.",
        benefit: "The same menu prices and routes orders at the counter and in KAROBIX Go.",
      },
      {
        name: "Availability controls",
        glyph: "shield",
        what: "Lets staff mark a dish or category unavailable so it cannot be ordered until it is switched back on.",
        problem: "Sold-out dishes still get ordered and create awkward conversations at the table.",
        benefit: "Waiters and cashiers see what can actually be served.",
      },
    ],
  },
  {
    id: "inventory",
    number: "04",
    title: "Inventory and purchasing",
    intro: "Stock is treated as a ledger, not a number someone remembers to update. Sales, purchases, wastage and transfers all leave a movement.",
    image: {
      src: "/product/inventory.webp",
      label: "KAROBIX Control · Inventory",
      alt: "KAROBIX inventory showing ingredients, stock balances and reorder status",
      caption: "Actual inventory stock screen with demo restaurant sample data.",
    },
    features: [
      {
        name: "Append-only stock ledger",
        glyph: "box",
        what: "Every stock change is a ledger movement: opening stock, purchase receipt, sale deduction, reversal, wastage, adjustment or transfer. Balances are calculated from movements.",
        problem: "A month-end count shows a difference but cannot explain where the stock went.",
        benefit: "The on-hand figure has a visible trail the owner can inspect.",
      },
      {
        name: "Recipes and automatic deduction",
        glyph: "box",
        what: "Recipes link dishes to ingredients and quantities. When an invoice's first payment is confirmed, ingredient stock is deducted. Refunds and cancellations reverse the linked quantities proportionally.",
        problem: "Stock counts ignore what the kitchen actually used during service.",
        benefit: "Stock follows sales without a daily manual entry from the store room.",
      },
      {
        name: "Suppliers and purchase orders",
        glyph: "doc",
        what: "Maintains a supplier directory, purchase orders from draft to ordered, and goods receipts. Stock increases only when goods are received and the receipt posts to the ledger.",
        problem: "Purchases and deliveries are tracked in separate notebooks, so ordered is confused with received.",
        benefit: "Ordering, receiving and stock use the same record with a reference.",
      },
      {
        name: "Wastage, adjustments and transfers",
        glyph: "ticket",
        what: "Records spoilage, stock corrections and branch-to-branch transfers with quantities, reasons and the staff member who posted them.",
        problem: "Spoilage and inter-branch movement usually go unrecorded until the count reveals a gap.",
        benefit: "Owners can separate waste from theft, counting errors or transfers.",
      },
      {
        name: "Low stock and inventory reports",
        glyph: "chart",
        what: "Shows low-stock indicators against reorder levels, stock reports by branch and stock movement history.",
        problem: "The kitchen runs out of a key ingredient in the middle of service.",
        benefit: "Staff know what to reorder before the next rush.",
      },
    ],
  },
  {
    id: "employees",
    number: "05",
    title: "Employees and operations",
    intro: "People, permissions and day-to-day spending sit beside the service records. Each staff member has a clear identity and a role that fits their work.",
    notePanel: {
      title: "Access follows the person, not the device.",
      lines: [
        "Each employee has their own login and role. Shared passwords become unnecessary.",
        "Deactivation asks for confirmation and signs the staff member out of active sessions.",
        "Smart Import of employees reads work details only — never password, Aadhaar, PAN, bank or UPI columns.",
      ],
    },
    features: [
      {
        name: "Staff accounts and roles",
        glyph: "people",
        what: "Creates employee records, invites staff to set their own password by email invitation, and assigns a role and branch scope.",
        problem: "Shared logins hide who did what, and staff end up seeing screens they should not.",
        benefit: "Each person has their own login, role and audit trail.",
      },
      {
        name: "Attendance and shifts",
        glyph: "people",
        what: "Records daily attendance and shift details for each employee, filtered by branch and date.",
        problem: "Paper attendance registers are difficult to total and easy to misplace.",
        benefit: "Staffing records live in the same workspace as the rest of the operation.",
      },
      {
        name: "Branch-safe bulk changes",
        glyph: "shield",
        what: "Changing an employee's branch updates their branch-scoped roles and branch membership with confirmation. Deactivation is a separate, explicit action.",
        problem: "One careless edit to a staff member's branch can silently break their permissions.",
        benefit: "Safer admin work with fewer support calls during service.",
      },
      {
        name: "Expenses",
        glyph: "receipt",
        what: "Records expenses with category, description, vendor, amount, payment method and paid date, filtered by branch and period.",
        problem: "Cash expenses are remembered in scattered notes and missed at month end.",
        benefit: "Spending sits beside sales and stock in reports, so the owner sees the fuller picture.",
      },
    ],
  },
  {
    id: "customers-insights",
    number: "06",
    title: "Customers and business insights",
    intro: "Know regulars by more than their face, and see the business from records that were created during normal service.",
    image: {
      src: "/product/reports.webp",
      label: "KAROBIX Control · Reports",
      alt: "KAROBIX reports screen showing daily sales report figures and rows",
      caption: "Actual reports screen with demo restaurant sample data.",
    },
    features: [
      {
        name: "Customer profiles and history",
        glyph: "people",
        what: "Stores phone-based customer profiles with name, email, notes, tags, marketing consent, visit count and total spend linked to invoices.",
        problem: "Regular guests are recognised only by memory, and their preferences disappear with the staff member.",
        benefit: "Staff can see a guest's history and notes without keeping a separate notebook.",
      },
      {
        name: "Loyalty points ledger",
        glyph: "receipt",
        what: "Credits and redeems loyalty points on invoices and customers, with each change stored as a ledger entry.",
        problem: "Paper stamp cards are easy to lose and hard to reconcile.",
        benefit: "Repeat customers get consistent rewards and the owner can see the outstanding points.",
      },
      {
        name: "Owner dashboard and analytics",
        glyph: "chart",
        what: "Shows sales trend, today's figures, floor ribbon, recent orders and payment mix with branch and date filters. Analytics covers sales, payments, refunds, stock, employees and branches.",
        problem: "Owners wait for month-end summaries and cannot check a hunch when it matters.",
        benefit: "Decisions use real transaction records on a phone or a desk.",
      },
      {
        name: "Fourteen operational reports",
        glyph: "doc",
        what: "Daily, weekly and monthly sales, tax, payment breakdown, discounts, refunds, expenses, inventory, stock movements, purchases, employees, customers, branch comparison and activity. Every report exports to CSV and prints to PDF through the browser.",
        problem: "Preparing reports from several tools takes time and introduces mistakes.",
        benefit: "Month-end and accountant handover start from exports that match the system records.",
      },
      {
        name: "Activity log",
        glyph: "shield",
        what: "An append-only trail of logins, invoice changes, discounts, payments, refunds, stock movements and permission changes, with the user, time and details.",
        problem: "When something goes wrong, nobody can say who changed what.",
        benefit: "Clear accountability without rewriting history.",
      },
    ],
  },
  {
    id: "smart-import",
    number: "07",
    title: "Smart Import and documents",
    intro: "Move existing spreadsheets, menus and purchase invoices into KAROBIX quickly, without letting unchecked OCR rows become live records.",
    image: {
      src: "/product/smart-import.webp",
      label: "KAROBIX Control · Smart Import review",
      alt: "KAROBIX Smart Import review showing draft rows and confidence warnings",
      caption: "Actual Smart Import review screen from the KAROBIX application.",
    },
    features: [
      {
        name: "Nine import types",
        glyph: "doc",
        what: "Imports menu categories and products, employees, suppliers, customers, expenses, opening stock, purchase invoices, recipes or a full menu. Sources can be Excel, CSV, PDF with a text layer, image OCR (English) or pasted text.",
        problem: "Moving existing spreadsheets and menu files by hand takes hours and causes typing errors.",
        benefit: "Existing data comes in faster with fewer mistakes.",
      },
      {
        name: "Draft review before approval",
        glyph: "shield",
        what: "Every imported row shows a confidence score and warnings. Duplicates are flagged, and only rows a person approves create live records.",
        problem: "Automated imports can quietly save poor OCR results and pollute the menu or stock.",
        benefit: "A person stays in control of what enters the business records.",
      },
      {
        name: "Line-level approval and job history",
        glyph: "ticket",
        what: "Approve all, approve selected or reject rows. Each import job keeps its source, status and summary in a tracked history.",
        problem: "Once an import finishes, it is hard to know what was accepted, skipped or failed.",
        benefit: "A manager can audit an import later and correct only the rows that need attention.",
      },
      {
        name: "Private Document Centre",
        glyph: "doc",
        what: "Stores source files privately per branch with authenticated downloads, an access log and a manual purge action for expired retention.",
        problem: "Menu photos, invoices and spreadsheets end up in personal phone galleries or chat threads.",
        benefit: "One private place for source documents, with a record of who downloaded them.",
      },
    ],
  },
  {
    id: "branches",
    number: "08",
    title: "Multi-branch control",
    intro: "Let each outlet run its own floor and stock while the owner keeps one login and one reliable comparison.",
    image: {
      src: "/product/branches.webp",
      label: "KAROBIX Control · Branches",
      alt: "KAROBIX branches screen showing two outlets and registered devices",
      caption: "Actual multi-branch overview with demo restaurant sample data.",
    },
    features: [
      {
        name: "Separate branch workspaces",
        glyph: "branch",
        what: "Each branch has its own address, timings, GSTIN, invoice prefix, tables, staff and stock balances under one organisation.",
        problem: "One outlet's discounts, tables or stock edits should never affect another.",
        benefit: "Teams work independently while the owner keeps one login.",
      },
      {
        name: "Branch-scoped roles",
        glyph: "shield",
        what: "Roles can be pinned to a branch. Branch managers, cashiers, waiters and kitchen staff only see and act on their assigned outlet. Owners and company admins can switch branches.",
        problem: "A manager at one outlet should not see another outlet's sales or change its settings.",
        benefit: "Growth does not mean sharing one all-powerful password across outlets.",
      },
      {
        name: "Consolidated dashboard and reports",
        glyph: "chart",
        what: "Dashboard, analytics and reports can run for all branches or one branch, with branch comparison available from the same data.",
        problem: "Comparing outlets otherwise requires merging spreadsheets every week.",
        benefit: "Owners can see which outlet is performing and where stock or discounts need attention.",
      },
      {
        name: "Branch devices",
        glyph: "grid",
        what: "Registers POS, kitchen, waiter and tablet devices per branch and keeps invoice numbering separate for each outlet.",
        problem: "Shared numbering and unmanaged devices confuse records and make support harder.",
        benefit: "Clean books and clear ownership of the screens in each outlet.",
      },
    ],
  },
  {
    id: "mobile",
    number: "09",
    title: "Mobile staff experience",
    intro: "The floor is mobile, even when the network is not reliable. KAROBIX Go gives waiters a focused phone app and keeps unsynced work honest.",
    phones: true,
    features: [
      {
        name: "Installable KAROBIX Go web app",
        glyph: "phone",
        what: "A phone-first interface for tables, menu, cart, orders, order history and profile with bottom navigation. Staff add it to the home screen from the browser on Android or iOS.",
        problem: "Waiters need a fast screen with large touch targets, not a desktop page squeezed onto a phone.",
        benefit: "Staff use the phone they already carry and can start within minutes.",
      },
      {
        name: "Offline order queue",
        glyph: "shield",
        what: "Caches menu and floor data in the browser. New orders created offline wait on the device with a client ID, sync automatically when the connection returns and show an unsynced state until confirmed.",
        problem: "Restaurant basements and upper floors often have weak mobile signal.",
        benefit: "Service continues, and retries do not create duplicate orders. Payments are never recorded as paid offline.",
      },
      {
        name: "Kitchen screen and responsive control",
        glyph: "grid",
        what: "KAROBIX Kitchen works on a full-screen board with large ticket text, while owner and staff screens adapt to phone, tablet and desktop widths.",
        problem: "Staff move between devices during a shift and cannot learn a different system for each one.",
        benefit: "The same data is usable wherever the work happens.",
      },
      {
        name: "Honest sync states",
        glyph: "phone",
        what: "Shows when the device is offline, when orders are waiting to sync and when the kitchen has actually received them.",
        problem: "A green tick on a phone can give a waiter false confidence that the kitchen has the order.",
        benefit: "Staff know exactly when to follow up, without guessing or sending the order twice.",
      },
    ],
  },
  {
    id: "security",
    number: "10",
    title: "Security and administration",
    intro: "Restaurant records include sales, staff, customers and payment settings. Access is checked on the server, sessions are controlled and history is preserved.",
    notePanel: {
      title: "Designed to keep each business separate.",
      lines: [
        "Every business row carries a tenant ID. Cross-tenant IDs return not found, not data.",
        "Passwords are hashed with Argon2id. Sessions use HttpOnly, SameSite cookies.",
        "Gateway credentials are encrypted on the server and never returned to the browser. No card numbers or CVV are collected.",
      ],
    },
    features: [
      {
        name: "Role-based permissions",
        glyph: "shield",
        what: "Roles define what a user can view or change. The server checks the permission on every API request, and the interface hides actions the role does not have.",
        problem: "Not every staff member should approve discounts, see reports or change settings.",
        benefit: "People get the access they need and no more.",
      },
      {
        name: "Tenant and branch isolation",
        glyph: "branch",
        what: "Queries are scoped to the signed-in user's tenant, and branch-scoped users are pinned to their branch on the server, not only in the interface.",
        problem: "One accidental link or request should never expose another restaurant's sales.",
        benefit: "Separate businesses and outlets stay separate by design.",
      },
      {
        name: "Sign-in and session controls",
        glyph: "shield",
        what: "Argon2id password hashing, login history, password policy and session revocation when a password changes. Deactivated employees are signed out.",
        problem: "Weak shared passwords put the whole business at risk.",
        benefit: "Safer accounts with a clear sign-in history for the owner.",
      },
      {
        name: "Payment secrets and documents",
        glyph: "doc",
        what: "Payment gateway keys are stored encrypted on the server and masked in the interface. Document downloads require authentication and are logged.",
        problem: "Payment credentials and sensitive files are common leak points.",
        benefit: "The owner can operate KAROBIX without exposing secrets or documents.",
      },
      {
        name: "Audit trail",
        glyph: "chart",
        what: "Domain events such as invoice cancellation, discount decisions, payments, refunds, stock movements and permission changes are recorded with the actor and time.",
        problem: "Changes made without a record are impossible to investigate later.",
        benefit: "Owners and managers can answer who did what, when and why.",
      },
    ],
  },
];

function FeatureGlyph({ kind }: { kind: GlyphKind }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--mk-line)] bg-canvas text-brand-800" aria-hidden="true">
      <svg viewBox="0 0 40 40" className="h-7 w-7" {...common}>
        {kind === "receipt" && (
          <>
            <path d="M11 6h18v28l-3-2-3 2-3-2-3 2-3-2-3 2V6Z" />
            <path d="M15 13h10M15 18h10M15 23h6" />
          </>
        )}
        {kind === "ticket" && (
          <>
            <path d="M6 12h28v6a2 2 0 0 0 0 4v6H6v-6a2 2 0 0 0 0-4v-6Z" />
            <path d="M24 13v14M10.5 17h8M10.5 21h5" strokeDasharray="2 2.5" />
          </>
        )}
        {kind === "grid" && (
          <>
            <rect x="6" y="6" width="11" height="11" rx="1.5" />
            <rect x="23" y="6" width="11" height="11" rx="1.5" />
            <rect x="6" y="23" width="11" height="11" rx="1.5" />
            <rect x="23" y="23" width="11" height="11" rx="1.5" />
          </>
        )}
        {kind === "box" && (
          <>
            <path d="M7 13 20 6l13 7v14l-13 7-13-7V13Z" />
            <path d="M7 13l13 7 13-7M20 20v14M13.5 9.5l13 7" />
          </>
        )}
        {kind === "people" && (
          <>
            <circle cx="15" cy="14" r="4.5" />
            <path d="M6.5 32c.8-5 4.2-7.5 8.5-7.5s7.7 2.5 8.5 7.5" />
            <circle cx="27" cy="16" r="3.2" />
            <path d="M25 24.8c4.2-.6 7.6 1.6 8.5 6.2" />
          </>
        )}
        {kind === "chart" && (
          <>
            <path d="M7 33h26M10 33V21M17.5 33V11M25 33V17M32.5 33V8" />
          </>
        )}
        {kind === "doc" && (
          <>
            <path d="M10 5h13l7 7v23H10V5Z" />
            <path d="M23 5v7h7M15 19h10M15 24h10M15 29h6" />
          </>
        )}
        {kind === "branch" && (
          <>
            <circle cx="20" cy="9" r="3.2" />
            <circle cx="9" cy="30" r="3.2" />
            <circle cx="31" cy="30" r="3.2" />
            <path d="M20 12.2v6M11.2 27.2 18 20M28.8 27.2 22 20" />
          </>
        )}
        {kind === "phone" && (
          <>
            <rect x="12" y="5" width="16" height="30" rx="3" />
            <path d="M17 9h6M18 31h4" />
          </>
        )}
        {kind === "shield" && (
          <>
            <path d="M20 5 8.5 9.5v9.2c0 7 4.6 12.5 11.5 16.3 6.9-3.8 11.5-9.3 11.5-16.3V9.5L20 5Z" />
            <path d="m14.5 20 3.8 3.8 7.2-7.6" />
          </>
        )}
      </svg>
    </span>
  );
}

export default function FeaturesPage() {
  usePageMeta("/features");

  return (
    <>
      <PageIntro
        eyebrow="Features"
        title={
          <>
            Every feature, with the problem <span className="italic text-brand-700">it actually solves.</span>
          </>
        }
        lead="Ten groups of features, each explained in plain terms: what it does, which restaurant problem it addresses and what staff or owners get from it. Product views are real screens from the current KAROBIX build."
      >
        <nav aria-label="Feature groups" className="grid gap-x-6 gap-y-1.5 border-t border-[color:var(--mk-line)] pt-5 text-[13px] font-semibold text-ink-700 sm:grid-cols-2 lg:grid-cols-5">
          {GROUPS.map((group) => (
            <a key={group.id} href={`#${group.id}`} className="flex items-baseline gap-2 py-1 hover:text-brand-800 hover:underline hover:underline-offset-4">
              <span className="text-[10.5px] font-bold tabular-nums text-brand-700">{group.number}</span>
              <span>{group.title}</span>
            </a>
          ))}
        </nav>
      </PageIntro>

      {GROUPS.map((group, index) => (
        <section key={group.id} id={group.id} className={`scroll-mt-24 border-b border-[color:var(--mk-line)] ${index % 2 === 0 ? "bg-white" : "bg-canvas"}`}>
          <Container className="py-14 sm:py-20">
            <div className="grid gap-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.88fr)] lg:items-start lg:gap-14">
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="mk-serif text-[24px] italic leading-none text-brand-600" aria-hidden="true">{group.number}</span>
                  <Eyebrow>Feature group {group.number}</Eyebrow>
                </div>
                <h2 className="mk-display-sm mt-3 text-[clamp(1.8rem,1.35rem+1.8vw,2.7rem)]">{group.title}</h2>
                <p className="mk-lead mt-4 max-w-2xl">{group.intro}</p>
              </div>
              <div>
                {group.image && (
                  <ProductShot
                    src={group.image.src}
                    label={group.image.label}
                    alt={group.image.alt}
                    caption={group.image.caption}
                  />
                )}
                {group.phones && (
                  <div className="grid grid-cols-2 gap-4 sm:gap-6">
                    <PhoneShot src="/product/go-tables.webp" alt="KAROBIX Go floor plan on a phone showing table status" caption="KAROBIX Go · Tables and live status" />
                    <PhoneShot className="mt-8" src="/product/go-menu.webp" alt="KAROBIX Go menu on a phone showing dishes and add buttons" caption="KAROBIX Go · Menu and ordering" />
                  </div>
                )}
                {group.notePanel && (
                  <div className="border-t-2 border-ink-900 bg-canvas p-5 sm:p-6">
                    <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-brand-800">Design note</p>
                    <h3 className="mk-serif mt-2 text-[21px] leading-snug text-ink-900">{group.notePanel.title}</h3>
                    <ul className="mt-4 space-y-2.5">
                      {group.notePanel.lines.map((line) => (
                        <li key={line} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-600">
                          <span className="mt-[7px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-10 border-t-2 border-ink-900">
              {group.features.map((feature) => (
                <article key={feature.name} className="grid gap-5 border-b border-[color:var(--mk-line)] py-7 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)] lg:gap-12">
                  <div className="flex items-start gap-4">
                    <FeatureGlyph kind={feature.glyph} />
                    <div>
                      <h3 className="text-[18px] font-bold leading-snug text-ink-900">{feature.name}</h3>
                      <p className="mb-1.5 mt-3 text-[10.5px] font-bold uppercase tracking-[0.13em] text-brand-800">What it does</p>
                      <p className="text-[14px] leading-relaxed text-ink-600">{feature.what}</p>
                    </div>
                  </div>
                  <div className="grid gap-5 pl-[60px] sm:grid-cols-2 sm:pl-0">
                    <div>
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">The problem it solves</p>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">{feature.problem}</p>
                    </div>
                    <div className="border-l-2 border-brand-500 pl-4">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-ink-900">The benefit</p>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-700">{feature.benefit}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </Container>
        </section>
      ))}

      <section className="bg-ink-900 text-white">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-300">Use what fits today</p>
              <h2 className="mk-display-sm mt-4 !text-white">Start with the floor. Add the rest as you go.</h2>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[rgba(244,239,230,0.68)]">
                You do not have to switch on every module on day one. Many restaurants begin with billing, tables and the kitchen board, then bring inventory, recipes and reports into the routine once staff are comfortable.
              </p>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row lg:justify-end">
              <Link to="/book-demo" className="inline-flex min-h-12 items-center justify-center rounded-[8px] bg-brand-500 px-6 text-[14px] font-bold text-ink-900 hover:bg-brand-400">
                Book a demo
              </Link>
              <Link to="/product" className="inline-flex min-h-12 items-center justify-center rounded-[8px] border border-[rgba(244,239,230,0.28)] px-6 text-[14px] font-bold text-white hover:border-brand-300 hover:text-brand-300">
                Explore the modules
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="See it with your workflow"
        title="Bring your menu and floor. We will show the matching screens."
        text="A demo is a working walkthrough of the product, not a slide deck. Tell us what you want to see."
      />
    </>
  );
}
