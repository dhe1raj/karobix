export interface ModuleInfo {
  slug: string;
  name: string;
  short: string;
  description: string;
  points: string[];
  image?: string;
  imageLabel?: string;
  imageAlt?: string;
  imageCaption?: string;
}

export const MODULES: ModuleInfo[] = [
  {
    slug: "owner-control",
    name: "Owner Control Centre",
    short: "Live sales, floor activity, approvals and branch performance in one place.",
    description:
      "The owner workspace opens on today's numbers, not a monthly export. Sales trends, payment mix, active tables, kitchen tickets, stock warnings and recent orders read from the same transaction records your staff create during service.",
    points: [
      "Sales trend and today's figures with branch and date filters",
      "Live floor ribbon for occupied tables, bill requests, kitchen tickets and low stock",
      "Branch comparison, recent orders and payment method totals",
      "Quick actions for new invoice, product, employee, inventory and reports",
    ],
    image: "/product/dashboard.webp",
    imageLabel: "KAROBIX Control · Today's sales",
    imageAlt: "KAROBIX Control owner dashboard showing sales trend, today's figures and floor activity with sample data",
    imageCaption: "Actual KAROBIX Control dashboard with demo restaurant sample data.",
  },
  {
    slug: "pos-billing",
    name: "POS and Billing",
    short: "A counter screen for bill requests, open orders, invoices and payments.",
    description:
      "The billing counter keeps the cashier's queue in order. Bill requests and open orders sit beside unpaid invoices, approvals and today's collection, so the next action is always visible.",
    points: [
      "Bill request queue, open orders and unpaid invoices",
      "Discount requests with manager or owner approval",
      "Counter payments recorded at once, plus clearly labelled sandbox gateway simulations",
      "Sequential GST invoices, multiple payments per invoice, refunds with credit notes and browser printing",
    ],
    image: "/product/billing.webp",
    imageLabel: "KAROBIX Control · Billing counter",
    imageAlt: "KAROBIX billing counter showing bill requests, open orders and collection totals",
    imageCaption: "Actual billing counter screen with sample data.",
  },
  {
    slug: "orders-kot",
    name: "Orders and KOT",
    short: "Orders that split into kitchen tickets the moment they are sent.",
    description:
      "Every order carries its table, order type, waiter, items and status history. When an order is sent, KAROBIX creates kitchen tickets by station in the same transaction, so the kitchen and the floor never work from different versions.",
    points: [
      "Dine-in, takeaway and delivery order types",
      "Rounds and item cancellation keep the original order record",
      "Kitchen tickets routed to main kitchen, beverages, desserts or bakery stations",
      "Bill request moves the order to the cashier's queue without retyping",
    ],
  },
  {
    slug: "tables",
    name: "Table Management",
    short: "A live floor plan by dining area, with reservations.",
    description:
      "Tables are grouped by dining area and show availability, occupancy, running amount and bill status. The same floor data is used by the host, the billing counter and KAROBIX Go.",
    points: [
      "Floor plan with areas, seats and live status",
      "Reservation records with guest count and notes",
      "Occupied, available and bill pending states",
      "Organised by branch so each outlet has its own floor",
    ],
    image: "/product/tables.webp",
    imageLabel: "KAROBIX Control · Tables",
    imageAlt: "KAROBIX table management floor plan with available, occupied and bill pending tables",
    imageCaption: "Actual table floor plan with sample data.",
  },
  {
    slug: "menu",
    name: "Menu Management",
    short: "Categories, dishes, variants, add-ons, taxes and kitchen stations.",
    description:
      "A menu is more than a price list. KAROBIX stores each dish with its category, tax rate, kitchen station, variants, add-ons and availability so orders are priced and routed correctly.",
    points: [
      "Categories and products with veg/non-veg mark, HSN and price",
      "Variants and modifiers with their own prices",
      "Kitchen station mapping for ticket routing",
      "Availability toggles and price change history",
    ],
  },
  {
    slug: "go",
    name: "KAROBIX Go for Waiters",
    short: "An installable phone app for tables, orders and offline service.",
    description:
      "KAROBIX Go is the mobile waiter workspace. Staff pick a table from the live floor plan, build an order from the menu, add notes and send it to the kitchen. On weak networks, orders wait safely on the device and sync when the connection returns.",
    points: [
      "Installable web app for Android and iOS home screens",
      "Floor plan, menu search, categories, variants and add-ons",
      "Offline order queue with duplicate-safe sync by client ID",
      "Shift and attendance status in the header",
    ],
    image: "/product/go-tables.webp",
    imageLabel: "KAROBIX Go · Floor plan",
    imageAlt: "KAROBIX Go waiter app showing table tiles with free, occupied and bill due states",
    imageCaption: "Actual KAROBIX Go waiter screen with sample data.",
  },
  {
    slug: "kitchen",
    name: "Kitchen Display System",
    short: "A full-screen, station-wise KOT board that refreshes on its own.",
    description:
      "KAROBIX Kitchen replaces paper slips with a clear screen built for a busy line. Kitchen staff sign in separately and see only kitchen tickets, grouped by status and station.",
    points: [
      "Tickets move from New to Accepted, Preparing, Ready and Served",
      "Station filter for main kitchen, beverages, desserts or bakery",
      "Automatic refresh so new orders appear without a manual reload",
      "Print-only KOT layout through the browser print dialog",
    ],
    image: "/product/kitchen.webp",
    imageLabel: "KAROBIX Kitchen · Board",
    imageAlt: "KAROBIX Kitchen display board with kitchen tickets grouped by preparation status",
    imageCaption: "Actual KAROBIX Kitchen board with sample data.",
  },
  {
    slug: "inventory",
    name: "Inventory Management",
    short: "Stock balances per branch, backed by an append-only ledger.",
    description:
      "KAROBIX keeps a stock balance for every ingredient in every branch and writes every change as a ledger movement. When a paid invoice includes a recipe-linked dish, the ingredients are deducted automatically.",
    points: [
      "Ingredients, units, cost per unit and reorder levels",
      "Stock ledger for opening stock, purchases, sale deductions, reversals, wastage, adjustments and transfers",
      "Recipe builder that links dishes to ingredients",
      "Low stock indicators and stock reports",
    ],
    image: "/product/inventory.webp",
    imageLabel: "KAROBIX Control · Inventory",
    imageAlt: "KAROBIX inventory screen showing ingredient stock, costs and reorder status",
    imageCaption: "Actual inventory stock screen with demo restaurant sample data.",
  },
  {
    slug: "suppliers",
    name: "Suppliers and Purchasing",
    short: "Purchase orders, goods receipts and stock that changes only on receipt.",
    description:
      "Suppliers, purchase orders and goods receipts live next to stock. A purchase order is a plan; stock moves only when goods are actually received and a goods receipt posts to the ledger.",
    points: [
      "Supplier directory with contact and GST details",
      "Purchase orders from draft to ordered, partially received, received or cancelled",
      "Goods receipts increase stock through the ledger with a reference",
      "Imported purchase invoices stay as draft purchase orders until receipt",
    ],
  },
  {
    slug: "expenses",
    name: "Expenses",
    short: "Daily spend by category with branch and date filters.",
    description:
      "Record day-to-day restaurant expenses such as rent, utilities, supplies or repairs. Expenses are available beside sales and stock reports so the owner sees more than revenue.",
    points: [
      "Category, description, amount, payment method, vendor and paid date",
      "Branch and date filtering",
      "Included in expense reports and summary figures",
      "Accounting software sync is not built; use CSV exports instead",
    ],
  },
  {
    slug: "employees",
    name: "Employees and Attendance",
    short: "Staff accounts, branch roles, shifts and attendance.",
    description:
      "KAROBIX connects people to permissions. Each employee can be linked to a login and a role, and branch-scoped roles stay pinned to their own outlet. Attendance and shift records sit beside the employee file.",
    points: [
      "Employee records, login invitations and role assignment",
      "Branch-scoped access for managers, cashiers, waiters and kitchen staff",
      "Attendance and shift records",
      "Bulk branch changes, deactivation confirmation and employee activity history",
    ],
  },
  {
    slug: "customers",
    name: "Customer Management",
    short: "Customer profiles, visit history and loyalty points.",
    description:
      "Attach a customer to an invoice and KAROBIX keeps their visits, spending and loyalty points together. Staff can add notes and tags, and the owner can see who keeps coming back.",
    points: [
      "Phone-based profiles with notes, tags and marketing consent",
      "Visit and spend history linked to invoices",
      "Loyalty earn and redeem ledger",
      "Customer segments and visit counts",
    ],
  },
  {
    slug: "reports",
    name: "Reports and Analytics",
    short: "Fourteen reports and a live owner dashboard from real transactions.",
    description:
      "KAROBIX reports are built from the same invoice, payment, stock and expense rows your team creates. Nothing is hand-entered for a presentation deck. Export any report to CSV or print it to PDF.",
    points: [
      "Sales, tax, payment mix, discounts, refunds, expenses, inventory, employees and branch reports",
      "Date, branch and report filters",
      "CSV export and browser print to PDF",
      "Activity log records who changed what and when",
    ],
    image: "/product/reports.webp",
    imageLabel: "KAROBIX Control · Reports",
    imageAlt: "KAROBIX reports screen showing daily sales report figures and rows",
    imageCaption: "Actual reports screen with demo restaurant sample data.",
  },
  {
    slug: "smart-import",
    name: "Smart Import and OCR",
    short: "Bring menus, staff lists, suppliers and opening stock in as reviewable drafts.",
    description:
      "Smart Import reads scattered files and turns them into draft rows. Nothing becomes a live record until a person checks the confidence score and warnings and approves the rows they trust.",
    points: [
      "Nine import types including menu, employees, suppliers, customers, expenses, opening stock and purchase invoices",
      "Excel, CSV, PDF with a text layer, image OCR (English) or pasted text",
      "Draft review with confidence scores, duplicate flags and line-level approval",
      "Document Centre stores source files privately and logs downloads",
    ],
    image: "/product/smart-import.webp",
    imageLabel: "KAROBIX Control · Smart Import review",
    imageAlt: "KAROBIX Smart Import review screen with draft rows and confidence warnings",
    imageCaption: "Actual Smart Import review screen from the KAROBIX application.",
  },
  {
    slug: "branches",
    name: "Multi-Branch Management",
    short: "Separate branch operations with one consolidated view for owners.",
    description:
      "Each branch keeps its own floor, staff, devices, invoice prefix and stock. Owners and company administrators can compare branches and switch filters, while branch managers only see their assigned outlet.",
    points: [
      "Branches with timings, address, GSTIN, invoice prefix and devices",
      "Branch-specific tables, staff roles and stock balances",
      "All-branches and single-branch dashboard and report views",
      "Branch-scoped permissions enforced on the server",
    ],
    image: "/product/branches.webp",
    imageLabel: "KAROBIX Control · Branches",
    imageAlt: "KAROBIX branches screen showing two outlets and their registered devices",
    imageCaption: "Actual multi-branch overview with demo restaurant sample data.",
  },
  {
    slug: "onboarding-support",
    name: "Onboarding and Support",
    short: "A guided setup tracker, role-aware help and controlled specialist access.",
    description:
      "KAROBIX is more than a login. A white-glove onboarding tracker lists setup phases and tasks, and an implementation specialist can help only after the owner authorises time-limited access and chooses what data is visible.",
    points: [
      "Phased onboarding tracker with an 18-item launch checklist",
      "Specialist access approved by the owner, with separate financial and employee data permissions",
      "Task comments, approvals and shared documents",
      "Help Centre articles and screen-specific guidance inside the app",
    ],
  },
];
