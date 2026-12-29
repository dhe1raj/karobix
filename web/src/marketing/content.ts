export interface FaqItem {
  q: string;
  a: string;
}

export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "basics",
    title: "KAROBIX basics",
    items: [
      {
        q: "What is KAROBIX?",
        a: "KAROBIX is a connected restaurant operating system for Indian restaurants. Billing, orders, kitchen tickets, the waiter app, tables, menu, inventory, suppliers, staff, customers, expenses, reports and multi-branch control work on one shared record instead of separate tools.",
      },
      {
        q: "Who can use KAROBIX?",
        a: "KAROBIX is built for restaurants, cafes, quick-service counters, cloud kitchens and multi-outlet food businesses. A single outlet can start with billing and add more modules as it grows. The current product is focused on food businesses. KAROBIX Retail and KAROBIX Business are planned products and are not available today.",
      },
      {
        q: "Is KAROBIX only a billing screen?",
        a: "No. POS billing is one module. The same order and payment records feed kitchen tickets, stock movements, customer loyalty, reports and the owner dashboard. You can choose which modules your team uses from day one.",
      },
      {
        q: "Is KAROBIX at karobix.in affiliated with karobix.biz or other similarly named businesses?",
        a: "No. KAROBIX at karobix.in is an independent Indian restaurant software product. It is not affiliated with karobix.biz, karobix.com or any other business that uses a similar name. The official website is karobix.in and the official contact email is hello@karobix.in.",
      },
      {
        q: "How can a restaurant request a demo?",
        a: "Use the Book a demo form on this website. Tell us your restaurant name, contact details, business type, number of branches and a preferred date if you have one. Your request is saved in KAROBIX and the team contacts you personally to confirm a time. No meeting is booked automatically.",
      },
    ],
  },
  {
    id: "billing-payments",
    title: "Billing and payments",
    items: [
      {
        q: "What does the restaurant POS include?",
        a: "The billing counter shows open orders, bill requests and unpaid invoices. Cashiers can request or apply approved discounts, generate sequential GST invoices, record multiple payments against one invoice, print invoices and KOTs through the browser, and process refunds with an approval step. A split-by-seat interface is not built; the system supports several payments on one invoice.",
      },
      {
        q: "Are payments processed through live payment gateways?",
        a: "No. In the current build, KAROBIX records counter payments that staff have already collected (cash, UPI, card or other) and runs clearly labelled sandbox gateway simulations. No live provider checkout or settlement is enabled, and no real money moves through KAROBIX. Webhook handlers and gateway configuration exist for future certified integrations. Live gateway refunds are also disabled.",
      },
      {
        q: "What payment modes does KAROBIX show?",
        a: "Counter payments are staff-recorded and complete immediately. Sandbox payments start as pending and finish only when a staff member simulates success or failure in the demo simulator. Live gateway records can be configured for future use, but this build does not process live gateway payments.",
      },
      {
        q: "How do refunds work?",
        a: "A refund is requested against a successful payment and approved by a user with refund permission, such as the owner or manager. Refunds may be partial. KAROBIX calculates the remaining refundable amount from the original payment minus completed refunds, in paise, and rejects over-refunds. A refund is marked processed only after the operation succeeds. Failed refunds can be retried. Each refund creates a credit note and an audit entry, and a fully refunded payment cannot be refunded again.",
      },
      {
        q: "Does KAROBIX store card numbers?",
        a: "No. KAROBIX never collects or stores card numbers, CVV or other card credentials. Counter card payments keep only a staff-entered reference if you choose to add one. Gateway credentials are stored server-side and never returned to the browser.",
      },
      {
        q: "Can KAROBIX create GST invoices?",
        a: "Yes. You can configure tax components and rates in settings, use tax-inclusive or tax-exclusive pricing, apply CGST, SGST or IGST based on your setup, and print a tax invoice with your business details and GSTIN. Confirm your tax setup with your accountant before go-live.",
      },
    ],
  },
  {
    id: "operations",
    title: "Daily operations",
    items: [
      {
        q: "Can waiters use their Android phones?",
        a: "Yes. KAROBIX Go is an installable web app (PWA). On Android Chrome, staff can choose Install app or Add to Home screen. It opens like an app and keeps a local copy of the floor plan and menu. A native Android APK or AAB is not packaged today; KAROBIX Go runs in the phone browser and as an installed home-screen app.",
      },
      {
        q: "How does the kitchen display work?",
        a: "KAROBIX Kitchen is a full-screen board at /kitchen/board. New orders are split into tickets by kitchen station such as main kitchen, beverages, desserts or bakery. Kitchen staff move tickets from New to Accepted, Preparing, Ready and Served. The board refreshes automatically and supports a station filter. KOTs print through the browser print dialog.",
      },
      {
        q: "What happens if internet connectivity is interrupted?",
        a: "KAROBIX Go stores the menu and floor plan on the device and queues new orders in the browser while offline. The app marks them as unsynced and sends them when the connection returns, using a unique client ID so retries do not create duplicate orders. Payments are never marked paid offline, and adding a round to an existing order needs a connection. Other KAROBIX screens need network access.",
      },
      {
        q: "Can owners monitor operations?",
        a: "Yes. The owner dashboard shows sales trends, today's activity, payment mix, branch comparison, recent orders and stock warnings. Analytics and 14 reports use real transaction records and export to CSV or print to PDF. The activity log records who did what, when. KAROBIX does not use AI predictions for these figures.",
      },
      {
        q: "Does KAROBIX support multiple branches?",
        a: "Yes. Each branch has its own tables, staff assignments, devices, invoice prefix and stock balances. Owners and company administrators can view consolidated dashboards and reports across branches, while branch-scoped roles stay pinned to their own branch. Branch-specific menu prices exist in the database design, but a dedicated screen for branch-only menu pricing is not built yet.",
      },
      {
        q: "Does KAROBIX connect to Zomato, Swiggy, WhatsApp or accounting software?",
        a: "No. Online ordering connectors, WhatsApp or SMS messaging and accounting exports (such as Tally or Zoho Books) are not part of the current build. Orders are entered through KAROBIX Go and the billing counter. Notifications are in-app only. Reports can be exported as CSV for your accountant.",
      },
      {
        q: "Can I print bills and kitchen tickets?",
        a: "Yes. Invoices, credit notes and KOTs print through the browser print dialog, and Save as PDF works. Direct silent thermal or ESC-POS printer integration is not included.",
      },
    ],
  },
  {
    id: "setup-security",
    title: "Setup, imports and security",
    items: [
      {
        q: "How does onboarding work?",
        a: "After a demo request, the team contacts you to understand your setup. You can create your workspace and first branch through the onboarding steps, or use the white-glove onboarding tracker. A KAROBIX implementation specialist can help only after the owner authorises time-limited access and chooses whether financial and employee data are visible. Access can be revoked at any time. Task updates and invitations are in-app; automatic email or SMS notifications are not sent.",
      },
      {
        q: "Can I import my existing menu?",
        a: "Yes. Smart Import reads Excel, CSV, PDF files with a text layer, images through OCR (English, one image per job) or pasted text. Every row appears as a draft with a confidence score and warnings. Nothing becomes a real record until a person reviews and approves it. Scanned PDFs without a text layer should be uploaded as images or pasted as text.",
      },
      {
        q: "How does KAROBIX protect my restaurant's data?",
        a: "Passwords are hashed with Argon2id and sessions use secure HttpOnly cookies. Every API request checks permissions, branch scope and tenant ownership on the server. Each business row carries a tenant ID, and platform staff cannot open a restaurant's operational pages. Sensitive changes are written to an append-only activity log. Documents are stored privately and downloads are logged. No card data is stored.",
      },
      {
        q: "Do you send automatic emails about my enquiry or demo?",
        a: "No. This website saves your enquiry or demo request in the KAROBIX database so the team can contact you. It does not claim that an email or calendar invitation was sent. The team confirms demo timings with you directly.",
      },
    ],
  },
];

export const ALL_FAQS: FaqItem[] = FAQ_GROUPS.flatMap((group) => group.items);

export function faqPageJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: ALL_FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
  ];
}
