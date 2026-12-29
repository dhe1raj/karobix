export interface LandingFaq {
  q: string;
  a: string;
}

export interface LandingProblem {
  title: string;
  text: string;
}

export interface LandingStep {
  title: string;
  text: string;
}

export interface LandingShot {
  src: string;
  label: string;
  alt: string;
  caption: string;
}

export interface LandingUseCase {
  title: string;
  text: string;
}

export interface LandingPageDef {
  path: string;
  keyword: string;
  title: string;
  description: string;
  eyebrow: string;
  h1: string;
  h1Accent: string;
  lead: string;
  facts: string[];
  problemsTitle: string;
  problems: LandingProblem[];
  featuresTitle: string;
  features: string[];
  limits: string[];
  steps: LandingStep[];
  checksTitle?: string;
  checks?: string[];
  useCases?: LandingUseCase[];
  faqs: LandingFaq[];
  related: string[];
  articleSlugs: string[];
  shot?: LandingShot;
  moreShots?: LandingShot[];
  priority: string;
}

const CORE_LANDING_PAGES: LandingPageDef[] = [
  {
    path: "/restaurant-pos-software",
    keyword: "restaurant POS software India",
    title: "Restaurant POS Software in India Built for Service | KAROBIX",
    description:
      "Restaurant POS software for Indian restaurants: counter billing, GST invoices, KOT routing, table service, payments and reports on one shared record.",
    eyebrow: "Restaurant POS software",
    h1: "POS software that keeps the counter,",
    h1Accent: "kitchen and floor together.",
    lead:
      "KAROBIX is a restaurant POS and operating system for Indian restaurants. The billing counter sees every open order, bill request and unpaid invoice, while the same order feeds the kitchen and the owner's dashboard.",
    facts: ["Built for Indian food businesses", "GST-ready sequential invoices", "Dine-in, takeaway and delivery"],
    problemsTitle: "Why a billing-only POS slows a busy service",
    problems: [
      { title: "Orders get retyped", text: "A waiter writes an order, the kitchen hears another version and the cashier rebuilds it at billing time." },
      { title: "Bill requests wait", text: "Cashiers hunt through tables for who wants to pay, while guests wait for the bill." },
      { title: "Discounts go unchecked", text: "Verbal or informal discounts are hard to verify and easy to misuse during a rush." },
      { title: "The owner sees the day late", text: "Sales, payments and stock arrive in a spreadsheet after service, not while the day is running." },
    ],
    featuresTitle: "What the KAROBIX POS does",
    features: [
      "Bill request queue, open orders and unpaid invoices in one counter view",
      "Discount requests with a manager or owner approval step",
      "Cash, UPI, card or other counter payments recorded against the invoice, with several payments allowed on one bill",
      "Sequential GST invoices with CGST, SGST or IGST, rounding and a printable tax summary",
      "Refunds and cancellations with approval, credit notes and an audit entry",
      "Orders split into KOTs by kitchen station as soon as they are sent",
      "Tables with areas, live status and reservations beside the counter",
      "KAROBIX Go on Android phones for waiters taking orders at the table",
    ],
    limits: [
      "Card numbers and CVV are never collected or stored. Counter card payments keep only an optional staff-entered reference.",
      "Live payment gateway checkout, settlement and live gateway refunds are not enabled. The build records counter payments and runs clearly labelled sandbox simulations.",
      "Invoices and KOTs print through the browser print dialog. Direct silent thermal or ESC-POS printer control is not included.",
      "Swiggy, Zomato and ONDC connectors are not available until official partner approval and credentials are in place.",
    ],
    steps: [
      { title: "Take the order", text: "A waiter uses KAROBIX Go or the cashier uses the counter. Dishes, variants, add-ons and notes are priced and taxed from the menu." },
      { title: "Send it to the kitchen", text: "KAROBIX creates kitchen tickets by station in the same transaction, so the line only sees what it has to prepare." },
      { title: "Bill the table", text: "The bill request reaches the counter. An approved discount and a GST invoice take seconds, not a second entry." },
      { title: "Record payment", text: "Counter payments complete immediately. On the first confirmed payment, recipe-linked stock is deducted through the ledger." },
    ],
    faqs: [
      { q: "Is KAROBIX a billing-only POS?", a: "No. POS billing is one module. The same order and payment records feed kitchen tickets, stock movements, customer loyalty, reports and the owner dashboard." },
      { q: "Does the POS create GST invoices?", a: "Yes. You can configure tax components and rates, use tax-inclusive or tax-exclusive pricing, apply CGST, SGST or IGST, and print a tax invoice with your business details and GSTIN. Confirm your tax setup with your accountant before go-live." },
      { q: "Can a bill be split across several payments?", a: "Yes. More than one payment can be recorded against the same invoice until it is paid in full. A guided split-by-seat interface is not built." },
      { q: "What hardware do I need?", a: "KAROBIX runs in a modern web browser on a desktop, laptop, tablet or Android phone. KAROBIX Go is an installable web app for phones, not a native Android package." },
      { q: "Are payments processed through a live gateway?", a: "No. The current build records counter payments and runs labelled sandbox simulations. No real money moves through KAROBIX today." },
      { q: "Can waiters keep taking orders when the network drops?", a: "KAROBIX Go can queue new waiter orders on the phone while offline and sync them when the connection returns, using a unique client ID to prevent duplicates. The kitchen board, billing counter and reports need a network connection." },
    ],
    related: ["/restaurant-billing-software", "/kot-and-kitchen-display-software", "/restaurant-inventory-management-software"],
    articleSlugs: ["how-to-choose-restaurant-pos-software-india", "restaurant-gst-billing-guide", "small-restaurant-pos-software-india", "petpooja-alternatives-india-restaurant-software"],
    useCases: [
      { title: "Small dine-in restaurant", text: "A single dining room with a counter, waiters and a kitchen. One order moves from the table to the KOT and back to the bill without being written twice." },
      { title: "Takeaway and delivery counter", text: "Walk-in parcels, phone orders and direct online orders use the same menu and bill. Counter staff see what is pending and record payment in one place." },
      { title: "Cafe or quick-service outlet", text: "Fast counter service with variants, add-ons and quick payments. Tables are optional and the kitchen still gets station-wise tickets." },
    ],
    checksTitle: "Questions to ask before choosing a restaurant POS",
    checks: [
      "Does the POS create sequential GST invoices with your branch prefix and show CGST, SGST or IGST clearly?",
      "Does sending an order create station-wise kitchen tickets in the same step?",
      "Can you record part cash and part UPI on one invoice without rewriting it?",
      "Are discounts, cancellations and refunds approved and stored with an audit trail?",
      "Does stock deduct only when a bill is paid, not when an order is opened?",
      "Does the vendor state its current limits in writing, such as aggregator connectors and thermal printing?",
    ],
    shot: {
      src: "/product/billing.webp",
      label: "KAROBIX Control · Billing counter",
      alt: "KAROBIX restaurant POS billing counter showing bill requests, open orders and collection totals with demo data",
      caption: "Actual KAROBIX billing counter screen with sample data.",
    },
    moreShots: [
      {
        src: "/product/tables.webp",
        label: "KAROBIX Control · Tables",
        alt: "KAROBIX tables screen showing live floor status and bill states with sample data",
        caption: "Actual KAROBIX tables screen with sample data. The floor and counter work from the same open orders.",
      },
    ],
    priority: "0.9",
  },
  {
    path: "/restaurant-management-software",
    keyword: "restaurant management software",
    title: "Restaurant Management Software for India | KAROBIX",
    description:
      "Restaurant management software that connects orders, kitchen, billing, stock, staff and reports on one shared record. Built for Indian restaurants and small food businesses.",
    eyebrow: "Restaurant management software",
    h1: "One restaurant management system",
    h1Accent: "instead of five disconnected tools.",
    lead:
      "KAROBIX is restaurant management software for Indian restaurants, cafes, quick-service counters, cloud kitchens and multi-outlet food businesses. Every module reads and writes the same orders, invoices, stock movements and staff records.",
    facts: ["One shared record", "Start with one module and add more", "Made for small and growing businesses"],
    problemsTitle: "The real cost of separate tools",
    problems: [
      { title: "Different tools disagree", text: "The billing app, the kitchen slip, the stock sheet and the owner's notebook show different versions of the same shift." },
      { title: "Repeated entry wastes time", text: "Staff type the same order at the counter and again for the kitchen or stock record." },
      { title: "Growth adds complexity", text: "A second outlet usually means a second set of spreadsheets and no reliable comparison between branches." },
      { title: "Owners lack a clear view", text: "Without connected records, reports are assembled by hand and cannot be traced back to a bill." },
    ],
    featuresTitle: "Modules that work as one system",
    features: [
      "POS and billing with bill requests, GST invoices, multiple payments and refunds",
      "Orders and KOT routing to kitchen stations, with a full-screen kitchen display",
      "Tables, reservations and menu management with variants, add-ons and availability",
      "Inventory with an append-only ledger, recipes, suppliers, purchase orders and goods receipts",
      "Employees, branch-scoped roles, attendance, shifts and expenses",
      "Customers with visit history and a loyalty points ledger",
      "Fourteen reports, an owner dashboard and CSV export from real transactions",
      "Smart Import for menus, staff lists, suppliers and opening stock as reviewable drafts",
    ],
    limits: [
      "KAROBIX is focused on food businesses today. KAROBIX Retail and KAROBIX Business are planned products and are not available.",
      "Accounting software sync (Tally, Zoho Books and similar) is not built. Reports export to CSV.",
      "WhatsApp and SMS notifications are not sent. Notifications are in-app only.",
      "The current build does not process live payment gateway transactions or aggregate Swiggy, Zomato or ONDC orders.",
    ],
    steps: [
      { title: "Start with service", text: "Set up your menu, tables, staff roles and billing. Run the core order-to-kitchen-to-bill loop for a few services." },
      { title: "Add stock control", text: "Enter ingredients, recipes and opening stock, then receive purchases so stock follows real sales." },
      { title: "Review and expand", text: "Use the owner dashboard and reports, add approvals, import existing records and add branches when ready." },
    ],
    faqs: [
      { q: "Who is KAROBIX for?", a: "KAROBIX is built for Indian restaurants, cafes, quick-service counters, cloud kitchens and multi-outlet food businesses. A single outlet can start with billing and add modules as it grows." },
      { q: "Do I have to use every module from day one?", a: "No. Every module works on its own, and the value grows when they share the same database. Most teams start with menu, tables, orders, kitchen and billing." },
      { q: "Does KAROBIX work for small restaurants?", a: "Yes. A single outlet with a small team can use only the screens it needs. Staff accounts, roles and branch scope are included, so a shared password is not necessary." },
      { q: "Can I import my existing menu and staff list?", a: "Yes. Smart Import reads Excel, CSV, PDF files with a text layer, images through English OCR or pasted text. Every row stays a draft until a person reviews and approves it." },
      { q: "Is there a mobile app?", a: "KAROBIX Go is an installable web app for Android and iOS home screens. A native Android APK or AAB is not packaged today." },
      { q: "Does KAROBIX handle billing and inventory in one system?", a: "Yes. Billing creates the invoice and payment records, and recipe-linked ingredients are deducted when the first payment on an invoice is confirmed. Stock increases only when goods receipts are posted, and refunds reverse linked ingredients proportionally. Recipes must be configured for the dishes you want to track. The current build does not sync with Tally or Zoho Books, and reports export as CSV." },
    ],
    related: ["/restaurant-pos-software", "/restaurant-billing-software", "/multi-outlet-restaurant-management-software"],
    articleSlugs: ["how-to-choose-restaurant-pos-software-india", "recipe-linked-restaurant-inventory", "petpooja-alternatives-india-restaurant-software"],
    useCases: [
      { title: "Single outlet, growing team", text: "Start with menu, tables, orders, kitchen and billing. Add stock, staff roles and reports when the team is ready." },
      { title: "Small restaurant group", text: "Separate branches with their own staff, stock and invoice series, and one owner view across outlets." },
      { title: "Cloud kitchen or takeaway-first business", text: "Run takeaway and delivery orders without a dining-room floor plan. Tickets go by station and recipes feed stock." },
    ],
    checksTitle: "Questions to ask before choosing restaurant management software",
    checks: [
      "Can billing, kitchen tickets, inventory and reports read the same order and invoice records?",
      "Can you start with the modules you need and add more without moving data?",
      "Are staff roles and branch access enforced on the server, not only hidden in the menu?",
      "Does the system state which integrations are live today and which are planned?",
      "Can you export reports to CSV for your accountant?",
      "Is there a readable audit trail for discounts, refunds, stock changes and permissions?",
    ],
    shot: {
      src: "/product/dashboard.webp",
      label: "KAROBIX Control · Today's sales",
      alt: "KAROBIX owner dashboard showing sales trend, today's figures and floor activity with sample data",
      caption: "Actual KAROBIX Control dashboard with demo restaurant sample data.",
    },
    moreShots: [
      {
        src: "/product/reports.webp",
        label: "KAROBIX Control · Reports",
        alt: "KAROBIX reports screen showing sales, tax and payment figures from sample transactions",
        caption: "Actual KAROBIX reports screen with sample data. Reports read the same invoices, payments and stock records.",
      },
    ],
    priority: "0.9",
  },
  {
    path: "/restaurant-billing-software",
    keyword: "restaurant billing software GST",
    title: "Restaurant Billing Software with GST Invoices | KAROBIX",
    description:
      "Restaurant billing software for Indian restaurants: GST invoices, bill requests, approved discounts, multiple payments, refunds with credit notes and daily collection.",
    eyebrow: "Restaurant billing and GST",
    h1: "Restaurant billing that stays clean",
    h1Accent: "from bill request to GST invoice.",
    lead:
      "KAROBIX keeps the cashier's queue in order. Bill requests, open orders and unpaid invoices sit beside approvals and today's collection, and every invoice carries its own tax breakdown and payment history.",
    facts: ["CGST, SGST or IGST", "Tax-inclusive or tax-exclusive pricing", "Credit notes and approval trail"],
    problemsTitle: "Where restaurant billing usually breaks",
    problems: [
      { title: "Bill requests get missed", text: "A waiter asks for the bill, the counter is busy and the table waits with no visible queue." },
      { title: "Tax totals are inconsistent", text: "Handwritten bills and spreadsheet totals make tax calculation and reconciliation slow." },
      { title: "Partial payments confuse the bill", text: "Guests split between cash and UPI, or pay part now and the rest later, without a single clear record." },
      { title: "Mistakes are hard to correct", text: "A wrong bill is often rewritten or discarded instead of being corrected with a proper credit note." },
    ],
    featuresTitle: "What is included in KAROBIX billing",
    features: [
      "Bill request queue, open orders and unpaid invoices with today's collection",
      "Sequential invoice numbering per branch with your invoice prefix",
      "Configurable tax components and rates, tax-inclusive or tax-exclusive pricing and HSN codes on dishes",
      "CGST, SGST or IGST handling printed as a clear tax summary on the invoice",
      "Discount requests with a percentage or flat value and an approval decision stored on the invoice",
      "Multiple payments against one invoice, in cash, UPI, card or another recorded mode",
      "Refunds with approval, partial refunds, over-refund rejection, credit notes and proportional stock reversal",
      "Invoice cancellation with a reason, a credit note and reversed recorded payments",
      "Print or save invoices and KOTs as PDF through the browser",
    ],
    limits: [
      "KAROBIX creates invoices and reports; it does not file GST returns or connect to the GST portal or e-invoicing system. Use the printed invoice or CSV exports with your accountant or filing tool.",
      "Tax rates and business details must be configured by you. Confirm your tax setup with your accountant before going live.",
      "Live payment gateway processing and live gateway refunds are not enabled. Counter payments are recorded by staff and sandbox simulations are clearly labelled.",
      "A guided split-by-seat billing screen is not built. Several payments can still be recorded on one invoice.",
    ],
    steps: [
      { title: "Request the bill", text: "The waiter marks the table ready for billing. The order moves to the cashier's bill request queue without retyping." },
      { title: "Apply approved discounts", text: "If a discount is needed, the counter raises a request and a manager or owner accepts or rejects it." },
      { title: "Generate the invoice", text: "KAROBIX prices the items, applies tax, assigns the next invoice number and stores the invoice with its breakdown." },
      { title: "Record payment and print", text: "One or more payments are recorded against the invoice, and the tax invoice can be printed or saved as PDF." },
    ],
    faqs: [
      { q: "Can KAROBIX create GST invoices?", a: "Yes. Configure tax components and rates, choose tax-inclusive or tax-exclusive pricing, apply CGST, SGST or IGST, and print a tax invoice with your business details and GSTIN." },
      { q: "Does KAROBIX file GST returns or use e-invoicing?", a: "No. KAROBIX does not file returns or connect to the GST portal or e-invoicing system. It creates the invoice and exports reports as CSV for your accountant or filing tool." },
      { q: "How do refunds and cancelled invoices work?", a: "A refund is requested against a successful payment and approved by a user with refund permission. KAROBIX tracks the remaining refundable amount in paise, rejects over-refunds, creates a credit note and writes an audit entry. Cancelled invoices keep their history and are corrected with a credit note." },
      { q: "Does KAROBIX store card details?", a: "No. Card numbers, CVV and other card credentials are never collected or stored. A staff-entered reference can be added to a card payment if you choose." },
      { q: "Can I print bills on my existing printer?", a: "Invoices and KOTs print through the browser print dialog on any printer your browser supports, and Save as PDF works. Direct silent thermal or ESC-POS integration is not included." },
      { q: "Can one bill have dishes with different GST rates?", a: "Yes. Tax rates and HSN codes can be set on dishes, and the invoice shows the tax breakdown for the bill. Confirm your rates, HSN codes and invoice wording with your accountant before go-live. KAROBIX creates the invoice and CSV reports; it does not file GST returns." },
    ],
    related: ["/restaurant-pos-software", "/restaurant-inventory-management-software", "/kot-and-kitchen-display-software"],
    articleSlugs: ["restaurant-gst-billing-guide", "how-to-choose-restaurant-pos-software-india"],
    useCases: [
      { title: "Busy dine-in counter", text: "Waiters send bill requests from the floor. The cashier works from one queue instead of hunting for tables." },
      { title: "Counter with mixed payments", text: "A guest pays part by UPI and the rest in cash. Both payments stay attached to one tax invoice." },
      { title: "Owner checking daily collection", text: "Cash, UPI and card totals match the invoices and refunds recorded that day, ready to export." },
    ],
    checksTitle: "Questions to ask before choosing restaurant billing software",
    checks: [
      "Can you set tax-inclusive or tax-exclusive prices to match your printed menu?",
      "Does the invoice show HSN details, tax rates, CGST/SGST or IGST and a clear total?",
      "How are discounts approved, and who can see who approved them?",
      "What happens to a paid invoice when a guest returns part of the order?",
      "Does the software file GST returns, or only create invoices and exports?",
      "Are card numbers and CVV kept out of the system?",
    ],
    shot: {
      src: "/product/invoice.webp",
      label: "KAROBIX Control · Tax invoice",
      alt: "KAROBIX GST tax invoice with item rows, tax breakdown and totals using sample data",
      caption: "Actual KAROBIX invoice screen with demo restaurant sample data.",
    },
    moreShots: [
      {
        src: "/product/billing.webp",
        label: "KAROBIX Control · Billing counter",
        alt: "KAROBIX billing counter with bill requests, open orders and collection totals using sample data",
        caption: "Actual KAROBIX billing counter with sample data. Bill requests and unpaid invoices sit in one queue.",
      },
    ],
    priority: "0.9",
  },
];

import { LANDING_PAGES_MORE_1 } from "./landing-pages-more1";
import { LANDING_PAGES_MORE_2 } from "./landing-pages-more2";

export const LANDING_PAGES: LandingPageDef[] = [...CORE_LANDING_PAGES, ...LANDING_PAGES_MORE_1, ...LANDING_PAGES_MORE_2];
