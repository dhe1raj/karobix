export interface ArticleSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface ArticleFaq {
  q: string;
  a: string;
}

export interface ArticleDef {
  slug: string;
  path: string;
  title: string;
  description: string;
  eyebrow: string;
  h1: string;
  lead: string;
  datePublished: string;
  dateModified: string;
  readMinutes: number;
  sections: ArticleSection[];
  faqs: ArticleFaq[];
  related: string[];
  keyword: string;
}

const CORE_ARTICLES: ArticleDef[] = [
  {
    slug: "how-to-choose-restaurant-pos-software-india",
    path: "/resources/how-to-choose-restaurant-pos-software-india",
    keyword: "how to choose restaurant POS software India",
    title: "How to Choose Restaurant POS Software in India | KAROBIX",
    description:
      "A practical checklist for choosing restaurant POS software in India: billing and GST, kitchen tickets, offline behaviour, stock, staff roles, support and honest limits.",
    eyebrow: "Guide · Choosing software",
    h1: "How to choose restaurant POS software in India",
    lead:
      "Most POS demos look similar for ten minutes. The differences show up on a busy Friday night. This checklist helps owners compare systems on the work that actually matters.",
    datePublished: "2026-12-29",
    dateModified: "2026-12-29",
    readMinutes: 7,
    sections: [
      {
        heading: "Start with your service, not the feature list",
        paragraphs: [
          "A 30-seat dine-in restaurant, a takeaway counter and a cloud kitchen do not have the same bottleneck. Before comparing software, write down how an order moves today: who takes it, who prepares it, who bills it, who collects payment and who checks the numbers at the end of the day.",
          "Then mark the three places where the day usually goes wrong. It may be bill requests during peak hours, kitchen coordination between stations, or stock that never matches purchases. Use those three problems to score every demo.",
        ],
      },
      {
        heading: "Check billing and GST handling closely",
        bullets: [
          "Does the POS create sequential invoices with your branch prefix?",
          "Can you set tax-inclusive or tax-exclusive pricing to match your menu?",
          "Does it support CGST and SGST for intra-state sales and IGST where needed?",
          "Can a bill have more than one payment, such as part cash and part UPI?",
          "Are discounts approved by a manager or owner and stored with the invoice?",
          "Are refunds and cancellations recorded as credit notes instead of deleting the original bill?",
          "Does the product say clearly whether it files GST returns or connects to e-invoicing? Most restaurant POS tools create invoices; they do not replace your filing process.",
        ],
        paragraphs: [
          "Always confirm your tax setup with your accountant. A demo with sample tax rates is not a substitute for checking your own rates, HSN codes and invoice wording.",
        ],
      },
      {
        heading: "Watch how the order reaches the kitchen",
        paragraphs: [
          "The kitchen is where a weak POS shows itself. Ask how an order becomes a kitchen ticket. Ideally the same order record creates tickets split by station, such as main kitchen, beverages and desserts, so each section only reads what it has to prepare.",
          "Ask what happens when a guest adds a round. A good system adds a new ticket to the same bill rather than opening a second order. Ask how a cancelled item is recorded, and whether the kitchen sees the cancellation.",
        ],
      },
      {
        heading: "Ask what happens when the internet drops",
        paragraphs: [
          "Mobile signal inside a restaurant is rarely perfect. Find out exactly what works offline. Some systems queue new orders on the waiter's phone and sync when the connection returns; others stop completely.",
          "Ask how duplicates are prevented when an order syncs twice. A unique client ID per order is a simple safeguard. Also confirm whether payments can ever be marked paid while offline. Recording a payment without a connection is risky.",
        ],
      },
      {
        heading: "Compare stock, staff access and reports",
        bullets: [
          "Stock: is there a ledger behind the balance, so you can see purchases, usage, wastage and transfers?",
          "Recipes: does the system deduct ingredients automatically when a sale is paid, and reverse them on a refund?",
          "Access: does each staff member have their own login, role and branch scope?",
          "Audit: are sensitive actions such as discounts, refunds and stock corrections recorded with the user and time?",
          "Reports: do the numbers come from real transactions, and can you export them to CSV for your accountant?",
        ],
      },
      {
        heading: "Check the limits before you sign",
        paragraphs: [
          "Every product has limits. A trustworthy vendor lists them plainly. Ask specifically about live payment gateways, food aggregator connections, WhatsApp messaging, accounting software sync, native mobile apps and thermal printer control.",
          "If a feature is planned, treat it as planned. Do not pay for a roadmap. Choose a system that runs your core billing, kitchen and reporting flow well today, and ask how it will handle a second outlet when you grow.",
        ],
      },
      {
        heading: "A fair demo script to use with every vendor",
        bullets: [
          "Load three dishes with different tax rates and at least one variant or add-on.",
          "Take one dine-in order, send it to the kitchen and check that station tickets split correctly.",
          "Request the bill, apply a discount that needs approval, record part UPI and part cash, then print the invoice.",
          "Refund one item and check the credit note, payment reversal and stock reversal in reports.",
          "Open the system on the phone your waiters use and test what happens when the connection drops.",
          "Ask the vendor to write down three current limits and one planned feature.",
        ],
      },
      {
        heading: "Use a short trial before go-live",
        paragraphs: [
          "Load your real menu, not a sample one. Run one full cycle for a table: order, kitchen ticket, bill request, invoice, payment and refund. Test the waiter app on the actual phones and network your staff use.",
          "A trial that includes one refund, one cancelled item and one offline order teaches you more than any brochure. Ask for a walkthrough that focuses on your three bottleneck problems from the start.",
        ],
      },
    ],
    faqs: [
      { q: "How long does it take to set up restaurant POS software?", a: "It depends on menu size and how much data you import. Start with your menu, tables, staff and one service flow. KAROBIX includes Smart Import for menus and staff lists, and a guided onboarding checklist. Many teams can complete a first test service without adding every module at once." },
      { q: "Do I need offline billing in India?", a: "It helps to know what works without internet. KAROBIX Go queues new waiter orders on the device and syncs when the connection returns. Payments are never marked paid offline. Billing, kitchen and reports need a connection." },
      { q: "Should I choose a POS with Swiggy and Zomato integration?", a: "If you rely on delivery aggregators, check whether the integration is official and active. KAROBIX does not connect to Swiggy, Zomato or ONDC today; direct ordering is built in. Treat partner connectors as unavailable until approved credentials exist." },
      { q: "Which restaurant POS software is best for a small Indian restaurant?", a: "There is no single best answer for every outlet. Compare systems on GST invoicing, station-wise KOTs, payment recording, stock deduction and current limits. KAROBIX is built for Indian restaurants and lets a single outlet start with billing, ordering and kitchen tickets before adding stock or more branches. Check that current limits, such as no Swiggy or Zomato connector and no live payment gateway, fit your needs before you choose." },
    ],
    related: ["/restaurant-pos-software", "/restaurant-management-software", "/restaurant-billing-software"],
  },
  {
    slug: "restaurant-gst-billing-guide",
    path: "/resources/restaurant-gst-billing-guide",
    keyword: "restaurant GST billing software",
    title: "Restaurant GST Billing: Invoices, Tax Rates and Checks | KAROBIX",
    description:
      "A practical guide to restaurant GST billing: invoice details, CGST and SGST, tax-inclusive menus, discounts, credit notes and what to confirm with your accountant.",
    eyebrow: "Guide · Billing and GST",
    h1: "Restaurant GST billing: invoices, tax rates and practical checks",
    lead:
      "GST billing is not only a tax column on a bill. It affects how prices are shown on the menu, how discounts are recorded and how your accountant reconciles the month. This guide covers the basics and the questions worth asking before go-live.",
    datePublished: "2026-12-29",
    dateModified: "2026-12-29",
    readMinutes: 7,
    sections: [
      {
        heading: "What a restaurant tax invoice should show",
        paragraphs: [
          "A proper tax invoice lets a customer or auditor trace the sale. While the exact format depends on your registration and your accountant's advice, common details include the supplier's name and GSTIN, the invoice number and date, the place of supply, the description of goods, HSN codes where required, taxable value, tax rate and tax amount, and the total.",
          "In a restaurant, the bill also shows the table or order type, the items ordered and any discount. A POS should store these details with the invoice, not only print them once.",
        ],
      },
      {
        heading: "CGST, SGST and IGST",
        paragraphs: [
          "For most restaurant sales within the same state, the tax is split between CGST and SGST. For inter-state sales, IGST applies. The rates that apply to your restaurant depend on your registration, the nature of your supply and current law.",
          "This guide does not give tax advice or declare rates. Set your tax components in the software with your accountant, then test a sample invoice to confirm the split and totals look correct before your first live bill.",
        ],
      },
      {
        heading: "Tax-inclusive versus tax-exclusive menus",
        paragraphs: [
          "Many Indian menus show a price that already includes tax. Others show a base price and add tax at billing. Both can be valid depending on how you display prices and how your accountant wants the invoice presented.",
          "A good POS supports both approaches and calculates the tax breakdown clearly. In KAROBIX you can choose tax-inclusive or tax-exclusive pricing and configure tax components and rates in settings. Whichever you choose, keep the menu and the billing screen consistent so guests are not surprised.",
        ],
      },
      {
        heading: "Discounts, service charge and rounding",
        paragraphs: [
          "Discounts reduce the taxable value when applied before tax. That is why it matters whether a POS stores discounts on the invoice and who approved them. Informal discounts entered after printing create reconciliation problems.",
          "Service charge, if your restaurant applies one, should be handled according to the advice of your accountant and current rules. Rounding should be visible on the invoice so the total is easy to explain. KAROBIX stores the discount decision with the invoice and handles rounding in the totals.",
        ],
      },
      {
        heading: "Corrections: refunds, cancellations and credit notes",
        bullets: [
          "Do not delete or rewrite an issued invoice to hide a correction.",
          "A refund should be recorded against the original payment, with the remaining refundable amount tracked.",
          "A cancellation should issue a credit note and reverse linked records such as recorded payments or stock deduction.",
          "Partial refunds must not exceed what was actually paid. Over-refunds should be rejected by the system.",
          "Every correction should create an audit entry with the user and time.",
        ],
        paragraphs: [
          "KAROBIX follows this additive approach: refunds and cancellations create credit notes, reversals and audit entries while the original invoice remains in history.",
        ],
      },
      {
        heading: "What POS software does not do for GST",
        paragraphs: [
          "A restaurant POS creates invoices and reports; it does not file your GST returns or replace an e-invoicing or accounting system by default. Check whether your software connects to the GST portal or e-invoicing, and do not assume it does.",
          "KAROBIX does not file GST returns or connect to the GST portal or e-invoicing system. Its invoices can be printed or saved as PDF, and reports can be exported as CSV for your accountant or filing tool.",
        ],
      },
      {
        heading: "A pre-go-live GST checklist",
        bullets: [
          "Confirm your legal business name, address, GSTIN and invoice prefix with your accountant.",
          "Set tax components and rates, and decide inclusive or exclusive pricing.",
          "Check HSN codes on your menu categories or dishes where required.",
          "Generate a test invoice, a discounted invoice, a refunded invoice and a cancelled invoice.",
          "Confirm the credit note and refund totals against the original payment.",
          "Export a sales and tax report and review it with your accountant.",
        ],
      },
    ],
    faqs: [
      { q: "Does KAROBIX calculate CGST, SGST and IGST?", a: "Yes. You configure tax components and rates in settings, choose tax-inclusive or tax-exclusive pricing, and KAROBIX prints the tax breakdown on the invoice. Confirm your rates and setup with your accountant before go-live." },
      { q: "Can KAROBIX file GST returns?", a: "No. KAROBIX does not file GST returns or connect to the GST portal or e-invoicing system. It creates invoices and exports reports as CSV so your accountant or filing tool can use the data." },
      { q: "How are refunds shown in GST billing?", a: "A successful refund creates a credit note and an audit entry. The original invoice and payment remain in history. Partial refunds are tracked in paise, and over-refunds are rejected." },
      { q: "What should I check on a restaurant GST invoice before go-live?", a: "Check the business name and GSTIN, invoice number and prefix, date, item description, HSN code where required, tax rate, CGST/SGST or IGST split, discount, rounding and total. Generate a normal bill, a discounted bill, a refund and a cancelled bill, then export a tax report and review it with your accountant. KAROBIX creates invoices and CSV reports but does not file GST returns." },
    ],
    related: ["/restaurant-billing-software", "/restaurant-pos-software", "/restaurant-management-software"],
  },
];

import { ARTICLES_MORE_1 } from "./articles-more1";
import { ARTICLES_MORE_2 } from "./articles-more2";
import { ARTICLES_MORE_3 } from "./articles-more3";

export const ARTICLES: ArticleDef[] = [...CORE_ARTICLES, ...ARTICLES_MORE_1, ...ARTICLES_MORE_2, ...ARTICLES_MORE_3];
