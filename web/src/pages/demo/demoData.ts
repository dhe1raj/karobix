/**
 * Synthetic data and role catalogue for demo.karobix.in.
 *
 * Everything in this folder is local sample data. It never calls the KAROBIX API, never touches
 * production data and never moves money. Role definitions mirror server/seed.ts ROLE_PERMISSIONS
 * and the labels/routes in web/src/App.tsx and AdminLayout.tsx.
 */

export type RoleId =
  | "platform_admin"
  | "implementation_specialist"
  | "owner"
  | "admin"
  | "accountant"
  | "auditor"
  | "branch_manager"
  | "cashier"
  | "waiter"
  | "kitchen"
  | "inventory_manager";

export type RoleGroup = "platform" | "leadership" | "management" | "operations";

export interface RoleInfo {
  id: RoleId;
  code: string;
  name: string;
  short: string;
  group: RoleGroup;
  groupLabel: string;
  scope: string;
  verified: "live" | "synthetic";
  who: string;
  responsible: string;
  canDo: string[];
  /** Operations the live role cannot perform (mirrors server/seed.ts ROLE_PERMISSIONS). */
  restricted: string[];
  learn: string[];
  minutes: string;
  landing: string;
  /** Role-specific home page, in plain words. */
  homePage: string;
  navGuide: string;
  accent: string;
  initials: string;
}

export const ROLE_GROUP_LABELS: Record<RoleGroup, string> = {
  platform: "KAROBIX platform",
  leadership: "Ownership and administration",
  management: "Management and finance",
  operations: "Counter, floor, kitchen and stock",
};

export const ROLES: RoleInfo[] = [
  {
    id: "platform_admin",
    code: "platform_admin",
    name: "Platform Administrator",
    short: "Platform admin",
    group: "platform",
    groupLabel: "KAROBIX platform",
    scope: "KAROBIX platform",
    verified: "synthetic",
    who: "KAROBIX staff who run the platform and bring new restaurants onboard.",
    responsible: "Controls tenant setup, the onboarding pipeline, implementation staff and platform health.",
    canDo: ["Review tenants and the onboarding pipeline", "Provision a new restaurant tenant", "Create the first owner invitation and activation", "Assign implementation specialists and check platform activity"],
    restricted: ["Restaurant orders, bills, stock and staff records", "Editing a customer menu, prices or bills", "Creating a workspace without an owner invitation"],
    homePage: "Platform console · /platform",
    learn: ["How the controlled onboarding process works", "Why KAROBIX has no public self-service signup", "How each restaurant tenant stays separate"],
    minutes: "6 min",
    landing: "/platform",
    navGuide: "Platform console · /platform",
    accent: "#3f4b5c",
    initials: "PA",
  },
  {
    id: "implementation_specialist",
    code: "implementation_specialist",
    name: "KAROBIX Implementation Specialist",
    short: "Implementation",
    group: "platform",
    groupLabel: "KAROBIX platform",
    scope: "KAROBIX platform",
    verified: "synthetic",
    who: "KAROBIX staff who prepare a new restaurant for launch and train its team.",
    responsible: "Learns how the restaurant works, configures KAROBIX around it and completes handover.",
    canDo: ["Capture the restaurant's operation and service model", "Configure menu, taxes, staff, kitchen and printing", "Run a pre-launch rehearsal and record training", "Complete the handover checklist"],
    restricted: ["Platform console: tenant status, provisioning and platform people", "Any customer not assigned to you", "Customer records before the owner authorises access or after it is revoked"],
    homePage: "Implementation workspace · /implementation (assigned customers only)",
    learn: ["How the restaurant's preferred model shapes setup", "How to set up waiter, counter or mixed service", "What must be checked before handover"],
    minutes: "7 min",
    landing: "/implementation",
    navGuide: "Implementation workspace · /implementation (assigned customers only)",
    accent: "#5c4b6d",
    initials: "IS",
  },
  {
    id: "owner",
    code: "owner",
    name: "Company Owner",
    short: "Owner",
    group: "leadership",
    groupLabel: "Ownership and administration",
    scope: "All branches",
    verified: "live",
    who: "The restaurant's owner or main decision maker.",
    responsible: "Owns the full setup, staff access, prices, operating preferences and business performance.",
    canDo: ["Change service model, printer width, GST and invoice settings", "Manage menu, branches, staff and roles", "Review sales, stock, audit and reports", "Decide whether cashier is a separate role or owner bills personally"],
    restricted: ["Platform console and tenant provisioning", "Another restaurant tenant's data"],
    homePage: "Owner dashboard · /dashboard (all branches)",
    learn: ["How to set up KAROBIX around your service style", "How staff permissions control billing, discounts and reports", "How one order flows to the kitchen, bill, stock and reports"],
    minutes: "8 min",
    landing: "/dashboard",
    navGuide: "Overview → quick actions; Settings, Menu, Team, Reports and Audit in the sidebar",
    accent: "#b6562d",
    initials: "CO",
  },
  {
    id: "admin",
    code: "admin",
    name: "Company Administrator",
    short: "Company admin",
    group: "leadership",
    groupLabel: "Ownership and administration",
    scope: "All branches",
    verified: "live",
    who: "The person who runs day-to-day configuration and office work for the restaurant company.",
    responsible: "Keeps menus, staff, branch setup and daily operations running smoothly.",
    canDo: ["Manage menu, categories and prices", "Add staff and assign roles within the company", "Configure branches, POS preferences and settings", "Oversee orders, billing, inventory and reports"],
    restricted: ["Platform console and tenant provisioning", "Removing the company owner", "Platform-wide settings"],
    homePage: "Dashboard · /dashboard (all branches)",
    learn: ["What company administration covers", "How it differs from KAROBIX platform administration", "How branch access limits what staff can see"],
    minutes: "6 min",
    landing: "/dashboard",
    navGuide: "Overview → Menu, Team, Branches, Settings and Reports",
    accent: "#9d4522",
    initials: "CA",
  },
  {
    id: "accountant",
    code: "accountant",
    name: "Accountant",
    short: "Accountant",
    group: "management",
    groupLabel: "Management and finance",
    scope: "All branches",
    verified: "live",
    who: "The person who keeps invoices, payments, expenses and reports accurate.",
    responsible: "Reviews financial records, records manual payments and expenses, and exports reports.",
    canDo: ["Review invoices, tax splits and payment records", "Record customer payments and business expenses", "Record refunds and check outstanding amounts", "Export financial summaries and reports"],
    restricted: ["Creating or editing orders", "Preparing or cancelling bills", "Recording payments or refunds", "Changing menu, stock, staff or settings"],
    homePage: "Billing · /billing (all branches, read-only for bills and payments)",
    learn: ["Manual payment records vs payment-gateway settlement", "How to read an invoice and payment trail", "How refunds and expenses are recorded"],
    minutes: "6 min",
    landing: "/billing",
    navGuide: "Billing / Invoices → Payments → Expenses → Reports",
    accent: "#2c6e52",
    initials: "AC",
  },
  {
    id: "auditor",
    code: "auditor",
    name: "Auditor",
    short: "Auditor",
    group: "management",
    groupLabel: "Management and finance",
    scope: "All branches",
    verified: "live",
    who: "An internal or external reviewer who checks records without changing them.",
    responsible: "Inspects orders, invoices, payments, stock history, user activity and reports in read-only mode.",
    canDo: ["Read orders, invoices and payment records", "Review stock movements and audit logs", "Identify who changed what and when", "Export reports without editing records"],
    restricted: ["Creating or editing orders", "Preparing bills, recording payments or refunds", "Changing menu, stock, staff or settings"],
    homePage: "Reports · /reports (read-only)",
    learn: ["What read-only access means", "How to trace a transaction across records", "Which actions are blocked for auditors"],
    minutes: "5 min",
    landing: "/reports",
    navGuide: "Reports → Audit → Orders, Invoices, Payments and Stock (read-only)",
    accent: "#423d37",
    initials: "AU",
  },
  {
    id: "branch_manager",
    code: "branch_manager",
    name: "Branch Manager",
    short: "Branch manager",
    group: "management",
    groupLabel: "Management and finance",
    scope: "One branch",
    verified: "live",
    who: "The person who runs one restaurant branch during a shift.",
    responsible: "Runs the floor, kitchen coordination, billing, staff and stock for one branch.",
    canDo: ["Manage tables, reservations, orders and kitchen flow for the branch", "Oversee billing, payments and discounts", "Manage branch staff, attendance, stock and expenses", "Read branch reports within branch scope"],
    restricted: ["Other branches' orders, staff, stock or reports", "Company-wide setup outside the branch", "Platform console"],
    homePage: "Orders · /orders (own branch only)",
    learn: ["How branch-only data stays separate", "How to run a busy service from one screen", "When a branch action is blocked"],
    minutes: "7 min",
    landing: "/orders",
    navGuide: "Orders → Tables → Kitchen → Billing → Team → Stock → Reports (branch scope)",
    accent: "#8a5a1f",
    initials: "BM",
  },
  {
    id: "cashier",
    code: "cashier",
    name: "Cashier",
    short: "Cashier",
    group: "operations",
    groupLabel: "Counter, floor, kitchen and stock",
    scope: "One branch",
    verified: "live",
    who: "Optional counter staff who take orders and settle bills.",
    responsible: "Finds orders, prepares bills, records payments and hands over receipts.",
    canDo: ["Take a counter or takeaway order", "Find an existing order and prepare the bill", "Apply allowed discounts and add GST", "Record cash, UPI or card payments", "Preview and reprint receipts"],
    restricted: ["Approving a discount above the cashier limit", "Cancelling a bill", "Approving refunds", "Changing menu, staff or settings"],
    homePage: "Take order · /pos (own branch)",
    learn: ["How to settle a bill quickly at the counter", "What is a manual record vs a gateway charge", "Why a reprint is written to the audit trail"],
    minutes: "5 min",
    landing: "/pos",
    navGuide: "Take order (/pos); Billing (/billing) → Invoices; Payments",
    accent: "#1f6b6b",
    initials: "CS",
  },
  {
    id: "waiter",
    code: "waiter",
    name: "Waiter",
    short: "Waiter",
    group: "operations",
    groupLabel: "Counter, floor, kitchen and stock",
    scope: "One branch",
    verified: "live",
    who: "Floor staff who take orders at tables.",
    responsible: "Takes table orders, sends them to the kitchen and checks order status.",
    canDo: ["See table availability and open orders", "Add dishes, quantities, modifiers and preparation notes", "Send new and added items to the kitchen", "Check kitchen status and order history"],
    restricted: ["Billing, payments and refunds", "Discounts", "Changing menu, stock, staff or settings"],
    homePage: "Tables · /go/tables (KAROBIX Go waiter app)",
    learn: ["The fastest way to take a table order", "How changes reach the kitchen", "Which actions a waiter cannot do (no billing or payments)"],
    minutes: "5 min",
    landing: "/go/tables",
    navGuide: "KAROBIX Go → Tables → Menu → Orders → History (phone workspace)",
    accent: "#2f6f8f",
    initials: "WT",
  },
  {
    id: "kitchen",
    code: "kitchen",
    name: "Kitchen Staff",
    short: "Kitchen",
    group: "operations",
    groupLabel: "Counter, floor, kitchen and stock",
    scope: "One branch",
    verified: "live",
    who: "Kitchen staff who cook and pass tickets.",
    responsible: "Accepts kitchen tickets, prepares dishes and marks them ready or served.",
    canDo: ["Read every item, quantity, modifier and preparation note", "Accept, start preparing, mark ready and serve", "Acknowledge order changes and additions", "Print or reprint a kitchen order ticket"],
    restricted: ["Billing, payments and receipts", "Viewing sales reports", "Changing menu, stock, staff or settings"],
    homePage: "Kitchen board · /kitchen/board",
    learn: ["How a ticket moves through the kitchen", "How additions and changes stand out", "Why a KOT never shows prices or payment details"],
    minutes: "4 min",
    landing: "/kitchen/board",
    navGuide: "Kitchen board · /kitchen/board",
    accent: "#b05a1e",
    initials: "KS",
  },
  {
    id: "inventory_manager",
    code: "inventory_manager",
    name: "Inventory Manager",
    short: "Inventory",
    group: "operations",
    groupLabel: "Counter, floor, kitchen and stock",
    scope: "One branch",
    verified: "live",
    who: "The person who keeps ingredients and supplies ready for service.",
    responsible: "Tracks stock levels, records movements, buys from suppliers and reviews stock reports.",
    canDo: ["Add or deduct stock with a reason", "Maintain suppliers and purchase orders", "Receive goods and check low-stock items", "Review recipes and stock reports"],
    restricted: ["Orders, kitchen, bills and payments", "Changing menu prices (view only)", "Staff or company settings"],
    homePage: "Stock · /inventory (own branch)",
    learn: ["How every stock movement is recorded", "How recipe-linked ingredients deduct when a bill is paid", "When to reorder low-stock items"],
    minutes: "6 min",
    landing: "/inventory",
    navGuide: "Stock (/inventory) → Suppliers → Reports",
    accent: "#4f6b2c",
    initials: "IM",
  },
];

export const ROLE_BY_ID: Record<RoleId, RoleInfo> = Object.fromEntries(ROLES.map((r) => [r.id, r])) as Record<RoleId, RoleInfo>;

// ---------------------------------------------------------------------------
// Restaurant, menu, stock and sample service data
// ---------------------------------------------------------------------------

export interface Modifier {
  id: string;
  name: string;
  pricePaise: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  pricePaise: number;
  veg: boolean;
  station: string;
  hsn: string;
  description: string;
  modifiers: Modifier[];
  available: boolean;
}

export const MENU_CATEGORIES = ["Starters", "Biryani & Rice", "Main Course", "Breads", "Beverages", "Desserts"];
export const KITCHEN_STATIONS = ["Main Kitchen", "Tandoor", "Beverages", "Desserts"];

export const MENU: MenuItem[] = [
  { id: "paneer-tikka", name: "Paneer Tikka", category: "Starters", pricePaise: 28000, veg: true, station: "Main Kitchen", hsn: "996331", description: "Char-grilled cottage cheese with peppers", modifiers: [{ id: "extra-spicy", name: "Extra spicy", pricePaise: 2000 }, { id: "extra-mint", name: "Extra mint chutney", pricePaise: 1500 }], available: true },
  { id: "chicken-65", name: "Chicken 65", category: "Starters", pricePaise: 32000, veg: false, station: "Main Kitchen", hsn: "996331", description: "Crisp, curry-leaf tempered", modifiers: [{ id: "extra-spicy", name: "Extra spicy", pricePaise: 2000 }], available: true },
  { id: "veg-manchurian", name: "Veg Manchurian", category: "Starters", pricePaise: 22000, veg: true, station: "Main Kitchen", hsn: "996331", description: "Crisp vegetable dumplings in Indo-Chinese sauce", modifiers: [], available: true },
  { id: "chicken-biryani", name: "Hyderabadi Chicken Biryani", category: "Biryani & Rice", pricePaise: 38000, veg: false, station: "Main Kitchen", hsn: "996331", description: "Long-grain rice, dum cooked with chicken", modifiers: [{ id: "extra-raita", name: "Extra raita", pricePaise: 3000 }, { id: "less-spicy", name: "Less spicy", pricePaise: 0 }], available: true },
  { id: "veg-biryani", name: "Veg Dum Biryani", category: "Biryani & Rice", pricePaise: 29000, veg: true, station: "Main Kitchen", hsn: "996331", description: "Seasonal vegetables and basmati rice", modifiers: [{ id: "extra-raita", name: "Extra raita", pricePaise: 3000 }], available: true },
  { id: "family-biryani", name: "Extra Large Family Feast Hyderabadi Dum Biryani with Raita and Salan", category: "Biryani & Rice", pricePaise: 98000, veg: false, station: "Main Kitchen", hsn: "996331", description: "Serves four · long dish name shows thermal wrapping", modifiers: [{ id: "less-spicy", name: "Less spicy", pricePaise: 0 }], available: true },
  { id: "butter-chicken", name: "Butter Chicken", category: "Main Course", pricePaise: 38000, veg: false, station: "Main Kitchen", hsn: "996331", description: "Tomato, cream and butter gravy", modifiers: [{ id: "extra-butter", name: "Extra butter", pricePaise: 2000 }, { id: "less-spicy", name: "Less spicy", pricePaise: 0 }], available: true },
  { id: "dal-makhani", name: "Dal Makhani", category: "Main Course", pricePaise: 26000, veg: true, station: "Main Kitchen", hsn: "996331", description: "Slow-cooked black lentils", modifiers: [], available: true },
  { id: "paneer-butter-masala", name: "Paneer Butter Masala", category: "Main Course", pricePaise: 30000, veg: true, station: "Main Kitchen", hsn: "996331", description: "Paneer in a creamy tomato gravy", modifiers: [{ id: "less-spicy", name: "Less spicy", pricePaise: 0 }], available: true },
  { id: "kadai-chicken", name: "Kadai Chicken", category: "Main Course", pricePaise: 34000, veg: false, station: "Main Kitchen", hsn: "996331", description: "Chicken tossed with peppers and kadai masala", modifiers: [{ id: "extra-spicy", name: "Extra spicy", pricePaise: 2000 }], available: true },
  { id: "butter-naan", name: "Butter Naan", category: "Breads", pricePaise: 6000, veg: true, station: "Tandoor", hsn: "996331", description: "Tandoor bread brushed with butter", modifiers: [{ id: "extra-butter", name: "Extra butter", pricePaise: 1000 }], available: true },
  { id: "garlic-naan", name: "Garlic Naan", category: "Breads", pricePaise: 8000, veg: true, station: "Tandoor", hsn: "996331", description: "Tandoor bread with garlic and coriander", modifiers: [], available: true },
  { id: "tandoori-roti", name: "Tandoori Roti", category: "Breads", pricePaise: 4000, veg: true, station: "Tandoor", hsn: "996331", description: "Whole-wheat tandoor bread", modifiers: [], available: true },
  { id: "mango-lassi", name: "Mango Lassi", category: "Beverages", pricePaise: 12000, veg: true, station: "Beverages", hsn: "996331", description: "Chilled yoghurt and mango", modifiers: [{ id: "less-sugar", name: "Less sugar", pricePaise: 0 }], available: true },
  { id: "masala-chai", name: "Masala Chai", category: "Beverages", pricePaise: 5000, veg: true, station: "Beverages", hsn: "996331", description: "Spiced milk tea", modifiers: [], available: true },
  { id: "sweet-lime-soda", name: "Sweet Lime Soda", category: "Beverages", pricePaise: 6000, veg: true, station: "Beverages", hsn: "996331", description: "Fresh lime, soda and a pinch of salt", modifiers: [], available: true },
  { id: "gulab-jamun", name: "Gulab Jamun (2 pcs)", category: "Desserts", pricePaise: 9000, veg: true, station: "Desserts", hsn: "996331", description: "Warm milk dumplings in cardamom syrup", modifiers: [], available: true },
  { id: "rasmalai", name: "Rasmalai", category: "Desserts", pricePaise: 11000, veg: true, station: "Desserts", hsn: "996331", description: "Poached paneer discs in saffron milk", modifiers: [], available: true },
];

export interface RecipeLine {
  ingredientId: string;
  qty: number;
}

/** Recipe links let a paid invoice deduct ingredients. This mirrors the app's recipe deduction feature. */
export const RECIPES: Record<string, RecipeLine[]> = {
  "paneer-tikka": [{ ingredientId: "paneer", qty: 0.2 }],
  "chicken-biryani": [{ ingredientId: "chicken", qty: 0.22 }, { ingredientId: "rice", qty: 0.18 }],
  "veg-biryani": [{ ingredientId: "rice", qty: 0.18 }],
  "family-biryani": [{ ingredientId: "chicken", qty: 0.45 }, { ingredientId: "rice", qty: 0.35 }],
  "butter-chicken": [{ ingredientId: "chicken", qty: 0.25 }, { ingredientId: "tomato", qty: 0.2 }, { ingredientId: "butter", qty: 0.05 }, { ingredientId: "cream", qty: 0.08 }],
  "dal-makhani": [{ ingredientId: "butter", qty: 0.03 }, { ingredientId: "cream", qty: 0.05 }],
  "butter-naan": [{ ingredientId: "flour", qty: 0.12 }, { ingredientId: "butter", qty: 0.02 }],
  "garlic-naan": [{ ingredientId: "flour", qty: 0.12 }],
  "mango-lassi": [{ ingredientId: "milk", qty: 0.15 }, { ingredientId: "mango", qty: 0.08 }, { ingredientId: "sugar", qty: 0.03 }],
  "masala-chai": [{ ingredientId: "milk", qty: 0.1 }, { ingredientId: "tea", qty: 0.01 }, { ingredientId: "sugar", qty: 0.02 }],
};

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  qty: number;
  par: number;
  step: number;
  costPaise: number;
}

export const INITIAL_STOCK: Ingredient[] = [
  { id: "paneer", name: "Paneer", unit: "kg", qty: 4.2, par: 3, step: 0.5, costPaise: 38000 },
  { id: "chicken", name: "Chicken", unit: "kg", qty: 6, par: 4, step: 0.5, costPaise: 26000 },
  { id: "rice", name: "Basmati rice", unit: "kg", qty: 12.5, par: 5, step: 1, costPaise: 12000 },
  { id: "milk", name: "Milk", unit: "L", qty: 2.5, par: 4, step: 0.5, costPaise: 6000 },
  { id: "tomato", name: "Tomatoes", unit: "kg", qty: 8, par: 3, step: 1, costPaise: 4000 },
  { id: "butter", name: "Butter", unit: "kg", qty: 5.2, par: 2, step: 0.25, costPaise: 56000 },
  { id: "cream", name: "Fresh cream", unit: "L", qty: 1.5, par: 1, step: 0.25, costPaise: 21000 },
  { id: "flour", name: "Wheat flour", unit: "kg", qty: 10, par: 4, step: 1, costPaise: 4500 },
  { id: "sugar", name: "Sugar", unit: "kg", qty: 5, par: 2, step: 0.5, costPaise: 4200 },
  { id: "tea", name: "Tea leaves", unit: "kg", qty: 0.8, par: 1, step: 0.1, costPaise: 42000 },
  { id: "mango", name: "Mango pulp", unit: "kg", qty: 2, par: 1.5, step: 0.25, costPaise: 18000 },
];

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  phone: string;
  supplies: string;
}

export const INITIAL_SUPPLIERS: Supplier[] = [
  { id: "sup-amul", name: "Amul Dairy Distributors", contact: "Imran Shaikh", phone: "90000 00011", supplies: "Paneer, Butter, Milk, Cream" },
  { id: "sup-veg", name: "Jubilee Fresh Vegetables", contact: "Lakshmi Rao", phone: "90000 00012", supplies: "Tomatoes, Onion, Coriander" },
  { id: "sup-grains", name: "Deccan Grains & Spices", contact: "Sandeep Verma", phone: "90000 00013", supplies: "Basmati rice, Flour, Tea, Sugar" },
];

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  roleId: RoleId;
  roleLabel: string;
  branch: string;
  status: "Active" | "Present" | "Away";
  synthetic?: boolean;
}

export const INITIAL_STAFF: StaffMember[] = [
  { id: "st-owner", name: "Rajesh Sharma", email: "owner@karobix.demo", roleId: "owner", roleLabel: "Company Owner", branch: "All branches", status: "Active" },
  { id: "st-admin", name: "Ritu Shah", email: "ritu.shah@karobix.demo", roleId: "admin", roleLabel: "Company Administrator", branch: "All branches", status: "Active" },
  { id: "st-accountant", name: "Neha Menon", email: "neha.menon@karobix.demo", roleId: "accountant", roleLabel: "Accountant", branch: "All branches", status: "Active" },
  { id: "st-auditor", name: "Sanjay Gupta", email: "sanjay.gupta@karobix.demo", roleId: "auditor", roleLabel: "Auditor", branch: "All branches", status: "Active" },
  { id: "st-manager", name: "Priya Reddy", email: "priya.reddy@karobix.demo", roleId: "branch_manager", roleLabel: "Branch Manager", branch: "Jubilee Hills", status: "Present" },
  { id: "st-cashier", name: "Kavya Nair", email: "kavya.nair@karobix.demo", roleId: "cashier", roleLabel: "Cashier", branch: "Jubilee Hills", status: "Present" },
  { id: "st-waiter", name: "Arjun Kumar", email: "arjun.kumar@karobix.demo", roleId: "waiter", roleLabel: "Waiter", branch: "Jubilee Hills", status: "Present" },
  { id: "st-kitchen", name: "Chef Suresh", email: "suresh@karobix.demo", roleId: "kitchen", roleLabel: "Kitchen Staff", branch: "Jubilee Hills", status: "Present" },
  { id: "st-inventory", name: "Ramesh Iyer", email: "ramesh.iyer@karobix.demo", roleId: "inventory_manager", roleLabel: "Inventory Manager", branch: "Jubilee Hills", status: "Present" },
];

export const PLATFORM_STAFF = [
  { id: "pf-meera", name: "Meera Krishnan", email: "meera@karobix.demo", roleLabel: "Platform Administrator", synthetic: true },
  { id: "pf-kiran", name: "Kiran Desai", email: "kiran@karobix.demo", roleLabel: "KAROBIX Implementation Specialist", synthetic: true },
];

// ---------------------------------------------------------------------------
// Demo state types
// ---------------------------------------------------------------------------

export type OrderStatus = "OPEN" | "SENT_TO_KITCHEN" | "SERVED" | "BILLED" | "PAID" | "CANCELLED";
export type TicketStatus = "NEW" | "ACCEPTED" | "PREPARING" | "READY" | "SERVED";
export type TicketType = "NEW" | "ADDITION" | "MODIFICATION";
export type PaymentMethod = "CASH" | "UPI" | "CARD";

export interface OrderLine {
  id: string;
  productId: string;
  name: string;
  category: string;
  station: string;
  hsn: string;
  qty: number;
  unitPricePaise: number;
  modifiers: Modifier[];
  notes: string;
}

export interface DemoOrder {
  id: string;
  number: string;
  tableId: string | null;
  tableNumber: string | null;
  type: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  channel: "WAITER" | "COUNTER";
  waiterName: string | null;
  status: OrderStatus;
  lines: OrderLine[];
  notes: string;
  createdAt: string;
  cancelReason?: string;
  source?: string;
}

export interface KitchenTicket {
  id: string;
  kotNo: number;
  orderId: string;
  ticketType: TicketType;
  stationName: string;
  status: TicketStatus;
  lines: OrderLine[];
  notes: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  method: PaymentMethod;
  amountPaise: number;
  reference: string;
  at: string;
  kind: "PAYMENT" | "REFUND";
  status: "SUCCESS" | "RECORDED";
}

export interface DemoInvoice {
  id: string;
  number: string;
  orderId: string;
  orderNumber: string;
  tableNumber: string | null;
  orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  waiterName: string | null;
  customerName: string | null;
  lines: OrderLine[];
  subtotalPaise: number;
  discountPaise: number;
  discountReason: string;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  taxPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  paidPaise: number;
  refundedPaise: number;
  status: "FINALIZED" | "PARTIAL" | "PAID" | "CANCELLED";
  payments: Payment[];
  stockDeducted: boolean;
  createdAt: string;
  finalizedAt: string | null;
  printCount: number;
}

export interface StockMovement {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  reference: string;
  by: string;
  at: string;
}

export interface PurchaseOrder {
  id: string;
  number: string;
  supplierId: string;
  supplierName: string;
  ingredientId: string;
  ingredientName: string;
  qty: number;
  unit: string;
  status: "ORDERED" | "RECEIVED" | "DRAFT";
  createdAt: string;
  receivedAt?: string;
  grnNumber?: string;
}

export interface TableInfo {
  id: string;
  number: string;
  seats: number;
  area: "Ground floor" | "Terrace";
  status: "FREE" | "OCCUPIED" | "RESERVED";
  reservation?: { guestName: string; time: string; guests: number };
}

export interface Expense {
  id: string;
  category: string;
  amountPaise: number;
  note: string;
  at: string;
  by: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  role: string;
  action: string;
  entity: string;
  detail: string;
}

export interface DemoSettings {
  restaurantName: string;
  legalName: string;
  branchName: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  gstin: string;
  fssai: string;
  invoicePrefix: string;
  gstRateBps: number;
  serviceModel: "COUNTER" | "WAITER" | "MIXED";
  fulfilment: { dineIn: boolean; takeaway: boolean; delivery: boolean };
  printerWidth: 58 | 80;
  kitchenTicket: boolean;
  dedicatedCashier: boolean;
  discountApprovalAt: number;
  inventoryRecipeDeduction: boolean;
  notes: string;
}

export interface BranchInfo {
  id: string;
  name: string;
  city: string;
  tables: number;
  status: "Live" | "Setup";
}

export interface PlatformTenant {
  id: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  branch: string;
  plan: string;
  stage: "Provisioning" | "Configuration" | "Rehearsal" | "Handover" | "Live";
  serviceModel: string;
  printerWidth: 58 | 80;
  inviteCode: string | null;
  activated: boolean;
  specialist: string;
  createdAt: string;
}

export interface OnboardingLead {
  id: string;
  restaurant: string;
  contact: string;
  city: string;
  stage: "Enquiry" | "Requirements" | "Proposal" | "Provisioning" | "Handover";
  nextStep: string;
  owner: string;
}

export interface DemoChecklist {
  serviceModel: boolean;
  menu: boolean;
  staff: boolean;
  printing: boolean;
  rehearsal: boolean;
  training: boolean;
  handover: boolean;
}

export interface DemoState {
  version: number;
  settings: DemoSettings;
  menu: MenuItem[];
  categories: string[];
  tables: TableInfo[];
  orders: DemoOrder[];
  tickets: KitchenTicket[];
  invoices: DemoInvoice[];
  stock: Ingredient[];
  movements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  expenses: Expense[];
  staff: StaffMember[];
  audit: AuditEntry[];
  printCounts: Record<string, number>;
  branches: BranchInfo[];
  leads: OnboardingLead[];
  tenants: PlatformTenant[];
  checklist: DemoChecklist;
  trainingDone: string[];
  counters: { order: number; invoice: number; kot: number; po: number; grn: number; movement: number; payment: number };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function inr(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  return `${sign}₹${(Math.abs(Math.round(paise)) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function inrShort(paise: number): string {
  const value = Math.round(paise) / 100;
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: value % 1 === 0 ? 0 : 2, minimumFractionDigits: value % 1 === 0 ? 0 : 2 })}`;
}

export function roundToRupee(paise: number): number {
  return Math.round(paise / 100) * 100;
}

export function lineTotal(line: Pick<OrderLine, "qty" | "unitPricePaise" | "modifiers">): number {
  return (line.unitPricePaise + line.modifiers.reduce((s, m) => s + m.pricePaise, 0)) * line.qty;
}

export interface BillTotals {
  subtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  taxPaise: number;
  rawTotalPaise: number;
  roundOffPaise: number;
  totalPaise: number;
}

export function computeBill(lines: OrderLine[], discountPaise: number, gstRateBps: number): BillTotals {
  const subtotalPaise = lines.reduce((s, l) => s + lineTotal(l), 0);
  const discount = Math.max(0, Math.min(subtotalPaise, Math.round(discountPaise)));
  const taxablePaise = subtotalPaise - discount;
  const taxPaise = Math.round((taxablePaise * gstRateBps) / 10000);
  const cgstPaise = Math.round(taxPaise / 2);
  const sgstPaise = taxPaise - cgstPaise;
  const rawTotalPaise = taxablePaise + taxPaise;
  const totalPaise = roundToRupee(rawTotalPaise);
  return { subtotalPaise, discountPaise: discount, taxablePaise, cgstPaise, sgstPaise, taxPaise, rawTotalPaise, roundOffPaise: totalPaise - rawTotalPaise, totalPaise };
}


export function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function orderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case "OPEN": return "Open";
    case "SENT_TO_KITCHEN": return "In kitchen";
    case "SERVED": return "Served";
    case "BILLED": return "Bill prepared";
    case "PAID": return "Paid";
    case "CANCELLED": return "Cancelled";
  }
}

export function ticketStatusLabel(status: TicketStatus): string {
  switch (status) {
    case "NEW": return "New ticket";
    case "ACCEPTED": return "Accepted";
    case "PREPARING": return "Preparing";
    case "READY": return "Ready to serve";
    case "SERVED": return "Served";
  }
}

export function ticketTypeLabel(type: TicketType): string {
  return type === "ADDITION" ? "Addition" : type === "MODIFICATION" ? "Change" : "New order";
}

export function makeLine(item: MenuItem, qty: number, modifiers: Modifier[] = [], notes = ""): OrderLine {
  return {
    id: `line-${Math.random().toString(36).slice(2, 9)}`,
    productId: item.id,
    name: item.name,
    category: item.category,
    station: item.station,
    hsn: item.hsn,
    qty,
    unitPricePaise: item.pricePaise,
    modifiers,
    notes: notes.trim(),
  };
}

function isoMinutesAgo(now: number, minutes: number): string {
  return new Date(now - minutes * 60_000).toISOString();
}

// ---------------------------------------------------------------------------
// Initial seeded state
// ---------------------------------------------------------------------------

export const DEMO_STORAGE_KEY = "karobix-demo-v1";

export function makeInitialState(now = Date.now()): DemoState {
  const menu = MENU.map((m) => ({ ...m, modifiers: m.modifiers.map((x) => ({ ...x })) }));
  const byId = Object.fromEntries(menu.map((m) => [m.id, m])) as Record<string, MenuItem>;
  const mk = (id: string, qty: number, mods: string[] = [], notes = ""): OrderLine => {
    const item = byId[id];
    const modifiers = mods.map((modId) => item.modifiers.find((m) => m.id === modId)).filter(Boolean) as Modifier[];
    return { ...makeLine(item, qty, modifiers, notes), id: `seed-${id}-${qty}-${Math.random().toString(36).slice(2, 6)}` };
  };
  const settings: DemoSettings = {
    restaurantName: "KAROBIX Kitchen",
    legalName: "KAROBIX Kitchen (Sample Demo)",
    branchName: "Jubilee Hills",
    address: "Plot 12, Road No. 36, Jubilee Hills",
    city: "Hyderabad",
    state: "Telangana",
    pincode: "500033",
    phone: "+91 90000 00001",
    gstin: "36AABCD1234F1Z5",
    fssai: "Sample FSSAI 13624011000123",
    invoicePrefix: "INV-KK",
    gstRateBps: 500,
    serviceModel: "MIXED",
    fulfilment: { dineIn: true, takeaway: true, delivery: false },
    printerWidth: 80,
    kitchenTicket: true,
    dedicatedCashier: true,
    discountApprovalAt: 20,
    inventoryRecipeDeduction: true,
    notes: "Sample GST 5% (configurable, not tax advice). No payment gateway is connected.",
  };

  // Paid invoice INV-KK-0006 · table T-03 · paid by UPI (manual record).
  const inv6Lines = [mk("butter-chicken", 1, ["less-spicy"]), mk("garlic-naan", 2), mk("gulab-jamun", 1)];
  const inv6Totals = computeBill(inv6Lines, 0, settings.gstRateBps);
  const inv6PaidAt = isoMinutesAgo(now, 185);
  const order6: DemoOrder = {
    id: "ord-0006", number: "ORD-KK-0006", tableId: "t-03", tableNumber: "T-03", type: "DINE_IN", channel: "WAITER", waiterName: "Arjun Kumar",
    status: "PAID", lines: inv6Lines, notes: "", createdAt: isoMinutesAgo(now, 245),
  };

  // Unpaid finalized invoice INV-KK-0005 · takeaway · outstanding balance for accountant.
  const inv5Lines = [mk("paneer-butter-masala", 1), mk("tandoori-roti", 3), mk("masala-chai", 2)];
  const inv5Totals = computeBill(inv5Lines, 0, settings.gstRateBps);
  const order5: DemoOrder = {
    id: "ord-0005", number: "ORD-KK-0005", tableId: null, tableNumber: null, type: "TAKEAWAY", channel: "COUNTER", waiterName: null,
    status: "BILLED", lines: inv5Lines, notes: "Takeaway · packed separately", createdAt: isoMinutesAgo(now, 95),
  };

  // Open order at Table T-04, sent to kitchen, NEW ticket KOT-0014.
  const order7Lines = [mk("butter-chicken", 1), mk("butter-naan", 2), mk("mango-lassi", 1)];
  const order7: DemoOrder = {
    id: "ord-0007", number: "ORD-KK-0007", tableId: "t-04", tableNumber: "T-04", type: "DINE_IN", channel: "WAITER", waiterName: "Arjun Kumar",
    status: "SENT_TO_KITCHEN", lines: order7Lines, notes: "Serve drinks first", createdAt: isoMinutesAgo(now, 7),
  };
  const ticket14: KitchenTicket = {
    id: "kt-0014", kotNo: 14, orderId: "ord-0007", ticketType: "NEW", stationName: "Main Kitchen", status: "NEW", lines: order7Lines,
    notes: "Serve drinks first", createdAt: isoMinutesAgo(now, 7),
  };

  // Cancelled sample order for history.
  const order4: DemoOrder = {
    id: "ord-0004", number: "ORD-KK-0004", tableId: "t-01", tableNumber: "T-01", type: "DINE_IN", channel: "WAITER", waiterName: "Arjun Kumar",
    status: "CANCELLED", lines: [mk("chicken-65", 1)], notes: "", createdAt: isoMinutesAgo(now, 310), cancelReason: "Guest left before ordering",
  };

  const invoice6: DemoInvoice = {
    id: "inv-0006", number: "INV-KK-0006", orderId: "ord-0006", orderNumber: "ORD-KK-0006", tableNumber: "T-03", orderType: "DINE_IN", waiterName: "Arjun Kumar",
    customerName: "Ananya Rao", lines: inv6Lines, subtotalPaise: inv6Totals.subtotalPaise, discountPaise: 0, discountReason: "",
    taxablePaise: inv6Totals.taxablePaise, cgstPaise: inv6Totals.cgstPaise, sgstPaise: inv6Totals.sgstPaise, taxPaise: inv6Totals.taxPaise,
    roundOffPaise: inv6Totals.roundOffPaise, totalPaise: inv6Totals.totalPaise, paidPaise: inv6Totals.totalPaise, refundedPaise: 0, status: "PAID",
    payments: [{ id: "pay-0006", method: "UPI", amountPaise: inv6Totals.totalPaise, reference: "UPI-482910", at: inv6PaidAt, kind: "PAYMENT", status: "SUCCESS" }],
    stockDeducted: true, createdAt: isoMinutesAgo(now, 210), finalizedAt: isoMinutesAgo(now, 190), printCount: 1,
  };

  const invoice5: DemoInvoice = {
    id: "inv-0005", number: "INV-KK-0005", orderId: "ord-0005", orderNumber: "ORD-KK-0005", tableNumber: null, orderType: "TAKEAWAY", waiterName: null,
    customerName: "Walk-in customer", lines: inv5Lines, subtotalPaise: inv5Totals.subtotalPaise, discountPaise: 0, discountReason: "",
    taxablePaise: inv5Totals.taxablePaise, cgstPaise: inv5Totals.cgstPaise, sgstPaise: inv5Totals.sgstPaise, taxPaise: inv5Totals.taxPaise,
    roundOffPaise: inv5Totals.roundOffPaise, totalPaise: inv5Totals.totalPaise, paidPaise: 0, refundedPaise: 0, status: "FINALIZED",
    payments: [], stockDeducted: false, createdAt: isoMinutesAgo(now, 110), finalizedAt: isoMinutesAgo(now, 100), printCount: 0,
  };

  const tables: TableInfo[] = [
    { id: "t-01", number: "T-01", seats: 4, area: "Ground floor", status: "FREE" },
    { id: "t-02", number: "T-02", seats: 2, area: "Ground floor", status: "FREE" },
    { id: "t-03", number: "T-03", seats: 4, area: "Ground floor", status: "RESERVED", reservation: { guestName: "Ananya Rao", time: "7:30 PM", guests: 4 } },
    { id: "t-04", number: "T-04", seats: 4, area: "Ground floor", status: "OCCUPIED" },
    { id: "t-05", number: "T-05", seats: 6, area: "Ground floor", status: "FREE" },
    { id: "t-06", number: "T-06", seats: 2, area: "Ground floor", status: "FREE" },
    { id: "t-07", number: "T-07", seats: 4, area: "Ground floor", status: "FREE" },
    { id: "t-08", number: "T-08", seats: 8, area: "Terrace", status: "FREE" },
    { id: "t-09", number: "T-09", seats: 2, area: "Terrace", status: "FREE" },
    { id: "t-10", number: "T-10", seats: 4, area: "Terrace", status: "FREE" },
    { id: "t-11", number: "T-11", seats: 6, area: "Terrace", status: "FREE" },
    { id: "t-12", number: "T-12", seats: 4, area: "Terrace", status: "FREE" },
  ];

  const stock = INITIAL_STOCK.map((s) => ({ ...s }));
  const movements: StockMovement[] = [
    { id: "mv-1", ingredientId: "butter", ingredientName: "Butter", unit: "kg", delta: -0.05, balanceAfter: 5.2, reason: "Paid bill deduction (recipes)", reference: "INV-KK-0006", by: "System", at: isoMinutesAgo(now, 184) },
    { id: "mv-2", ingredientId: "butter", ingredientName: "Butter", unit: "kg", delta: 5, balanceAfter: 5.25, reason: "Goods receipt GRN-KK-0001", reference: "PO-KK-0001", by: "Ramesh Iyer", at: isoMinutesAgo(now, 320) },
  ];

  const audit: AuditEntry[] = [
    { id: "au-1", at: isoMinutesAgo(now, 7), actor: "Arjun Kumar", role: "Waiter", action: "KOT_SENT", entity: "KOT #14 · ORD-KK-0007", detail: "Table T-04 · 4 items · new ticket" },
    { id: "au-2", at: isoMinutesAgo(now, 100), actor: "Kavya Nair", role: "Cashier", action: "INVOICE_FINALIZED", entity: "INV-KK-0005", detail: "Takeaway bill finalized · payment pending" },
    { id: "au-3", at: isoMinutesAgo(now, 185), actor: "Kavya Nair", role: "Cashier", action: "PAYMENT_RECORDED", entity: "INV-KK-0006", detail: "UPI manual record · ₹1,293 · ref UPI-482910" },
    { id: "au-4", at: isoMinutesAgo(now, 185), actor: "System", role: "Inventory", action: "RECIPE_STOCK_DEDUCTED", entity: "INV-KK-0006", detail: "Stock deducted once for recipe-linked items" },
    { id: "au-5", at: isoMinutesAgo(now, 230), actor: "Priya Reddy", role: "Branch Manager", action: "TABLE_RESERVED", entity: "T-03", detail: "Ananya Rao · 7:30 PM · 4 guests" },
    { id: "au-6", at: isoMinutesAgo(now, 320), actor: "Ramesh Iyer", role: "Inventory Manager", action: "GOODS_RECEIVED", entity: "GRN-KK-0001", detail: "PO-KK-0001 · Amul Dairy Distributors · Butter 5 kg" },
    { id: "au-7", at: isoMinutesAgo(now, 910), actor: "Rajesh Sharma", role: "Company Owner", action: "POS_PREFERENCES_UPDATED", entity: "Business profile", detail: "Service model MIXED · printer 80mm · recipe deduction on" },
    { id: "au-8", at: isoMinutesAgo(now, 1200), actor: "Ritu Shah", role: "Company Administrator", action: "STAFF_ADDED", entity: "Kavya Nair", detail: "Cashier role added for Jubilee Hills (optional role)" },
  ];

  const purchaseOrders: PurchaseOrder[] = [
    { id: "po-1", number: "PO-KK-0001", supplierId: "sup-amul", supplierName: "Amul Dairy Distributors", ingredientId: "butter", ingredientName: "Butter", qty: 5, unit: "kg", status: "RECEIVED", createdAt: isoMinutesAgo(now, 860), receivedAt: isoMinutesAgo(now, 320), grnNumber: "GRN-KK-0001" },
    { id: "po-2", number: "PO-KK-0002", supplierId: "sup-grains", supplierName: "Deccan Grains & Spices", ingredientId: "rice", ingredientName: "Basmati rice", qty: 25, unit: "kg", status: "ORDERED", createdAt: isoMinutesAgo(now, 55) },
  ];

  const expenses: Expense[] = [
    { id: "ex-1", category: "Utilities", amountPaise: 420000, note: "Electricity bill (sample)", at: isoMinutesAgo(now, 400), by: "Neha Menon" },
    { id: "ex-2", category: "Supplies", amountPaise: 185000, note: "Takeaway packaging (sample)", at: isoMinutesAgo(now, 280), by: "Priya Reddy" },
  ];

  const leads: OnboardingLead[] = [
    { id: "lead-1", restaurant: "Coastal Spice Kitchen", contact: "Deepa Nair", city: "Kochi", stage: "Requirements", nextStep: "Discovery call · menu and service model", owner: "Kiran Desai" },
    { id: "lead-2", restaurant: "Tandoor Junction", contact: "Harpreet Singh", city: "Chandigarh", stage: "Proposal", nextStep: "Share plan and go-live date", owner: "Meera Krishnan" },
    { id: "lead-3", restaurant: "Mylapore Tiffin Room", contact: "S. Raman", city: "Chennai", stage: "Enquiry", nextStep: "First call booked", owner: "Meera Krishnan" },
    { id: "lead-4", restaurant: "KAROBIX Kitchen", contact: "Rajesh Sharma", city: "Hyderabad", stage: "Handover", nextStep: "Owner sign-off after rehearsal", owner: "Kiran Desai" },
  ];

  const tenants: PlatformTenant[] = [
    { id: "tn-1", name: "KAROBIX Kitchen", ownerName: "Rajesh Sharma", ownerEmail: "owner@karobix.demo", branch: "Jubilee Hills", plan: "Growth (sample)", stage: "Rehearsal", serviceModel: "Mixed (waiter + counter)", printerWidth: 80, inviteCode: "KB-DEMO-7F2K", activated: true, specialist: "Kiran Desai", createdAt: isoMinutesAgo(now, 2500) },
    { id: "tn-2", name: "Coastal Spice Kitchen", ownerName: "Deepa Nair", ownerEmail: "deepa@coastalspice.demo", branch: "Kochi", plan: "Growth (sample)", stage: "Configuration", serviceModel: "Waiter", printerWidth: 58, inviteCode: null, activated: false, specialist: "Kiran Desai", createdAt: isoMinutesAgo(now, 700) },
  ];

  return {
    version: 1,
    settings, menu, categories: [...MENU_CATEGORIES], tables,
    orders: [order7, order6, order5, order4],
    tickets: [ticket14],
    invoices: [invoice6, invoice5],
    stock, movements, suppliers: INITIAL_SUPPLIERS.map((s) => ({ ...s })), purchaseOrders,
    expenses, staff: INITIAL_STAFF.map((s) => ({ ...s })), audit: [...audit], printCounts: { "inv-0006": 1 },
    branches: [
      { id: "br-1", name: "Jubilee Hills", city: "Hyderabad", tables: 12, status: "Live" },
      { id: "br-2", name: "Gachibowli (planned)", city: "Hyderabad", tables: 0, status: "Setup" },
    ],
    leads, tenants, checklist: { serviceModel: true, menu: true, staff: false, printing: true, rehearsal: false, training: false, handover: false },
    trainingDone: [],
    counters: { order: 8, invoice: 7, kot: 15, po: 3, grn: 2, movement: 3, payment: 7 },
  };
}

/** Presenter path and self-guided chapters share the same steps and screen keys. */
export const PRESENTER_STOPS = [
  { id: "opening", title: "Start with the restaurant", minutes: 1, role: "owner", talking: "KAROBIX runs one restaurant on one record. One menu, one team, one kitchen queue and one set of bills. Everything you are about to see is sample data built from the real product.", screen: "dashboard" },
  { id: "order", title: "A waiter takes the order", minutes: 2, role: "waiter", talking: "The waiter taps a dish, adds a modifier and a note, and sends it. The kitchen gets one clear ticket. There is no paper chit to misread and no second entry.", screen: "waiter-order" },
  { id: "kitchen", title: "The kitchen runs the ticket", minutes: 2, role: "kitchen", talking: "The ticket shows table, quantity, modifiers and preparation notes. Kitchen staff accept it, start preparing, mark it ready and serve it. Everyone else sees the same status.", screen: "kitchen" },
  { id: "bill", title: "The customer pays", minutes: 2, role: "cashier", talking: "At the counter, the bill shows items, tax and total. The cashier records how the guest paid — this is a payment record, not a gateway charge. The saved bill never depends on printing.", screen: "billing" },
  { id: "printing", title: "Receipt and KOT, 58mm and 80mm", minutes: 2, role: "cashier", talking: "Customer receipts and kitchen tickets are different documents. Receipts show tax and payment; KOTs show only what the kitchen needs. Both fit 58mm and 80mm rolls, and every print or reprint is logged.", screen: "print-preview" },
  { id: "result", title: "The owner sees the result", minutes: 1, role: "owner", talking: "The sale appears in the dashboard, the invoice list and the stock movements. Recipe-linked ingredients deduct once when the bill is paid. The owner gets one accurate picture without chasing paper.", screen: "reports" },
  { id: "closing", title: "The value in one minute", minutes: 1, role: "owner", talking: "Close with the value, not the features. One shared record means fewer order mistakes, faster service and a bill the guest trusts. Staff see only their job. The owner sees the whole day. Stock follows paid bills. And the same KAROBIX runs a counter, a full-service dining room or both. Next step: let the guest try the self-guided tour.", screen: "dashboard" },
] as const;

export const SELF_CHAPTERS = [
  { id: "see", title: "See the restaurant", screen: "dashboard", lead: "Start with today's numbers and the one order already on the floor." },
  { id: "order", title: "Take an order", screen: "waiter-order", lead: "Pick a table, add dishes and send a ticket to the kitchen." },
  { id: "kitchen", title: "Move the ticket", screen: "kitchen", lead: "Accept the ticket, start cooking and mark it ready." },
  { id: "bill", title: "Make the bill", screen: "billing", lead: "Review the bill, record a sample payment and see the receipt." },
  { id: "stock", title: "Check the stock", screen: "inventory", lead: "Add or use stock and see what the paid bill changed." },
  { id: "reports", title: "See the result", screen: "reports", lead: "Look at sales, payment mix and the audit trail." },
] as const;
