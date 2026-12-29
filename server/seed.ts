import { all, closeDb, dbDriver, execSql, get, initSchema, run, tx } from "./db";
import { logAudit, logBusinessEvent } from "./lib/audit";
import { addDays, bpsOf, istDate, istDayStart, now, roundToRupee, toPaise, uid } from "./lib/util";
import { createOrder, requestBill, type OrderItemInput } from "./services/orders";
import { HELP_ARTICLES } from "./lib/help-articles";
import { demoEnabled, publicDemoInstance } from "./lib/instance";
import { updateTicketStatus } from "./services/kitchen";
import { PLATFORM_PERMISSIONS, PLATFORM_ROLES } from "./lib/platform-access";
import { ensurePlatformOwner } from "./services/platform-owner";

export { demoEnabled };

export const DEMO_PASSWORD = "Demo@1234";

export const PERMISSIONS: Record<string, string> = {
  "dashboard.view": "View the owner dashboard",
  "orders.view": "View orders",
  "orders.create": "Create orders and add items",
  "orders.manage": "Cancel orders and modify items",
  "kot.view": "View kitchen tickets",
  "kot.update": "Update kitchen preparation status",
  "tables.view": "View tables and floor plan",
  "tables.manage": "Manage tables, areas and reservations",
  "billing.view": "View invoices",
  "billing.create": "Generate invoices",
  "billing.cancel": "Cancel invoices",
  "billing.discount.request": "Request discounts",
  "billing.discount.approve": "Approve discounts",
  "payments.view": "View payments",
  "payments.create": "Record payments and start payment requests",
  "payments.refund": "Request refunds",
  "payments.refund.approve": "Approve and process refunds",
  "payments.reconcile": "Record payment reconciliations",
  "menu.view": "View the menu",
  "menu.manage": "Manage menu categories, products and prices",
  "inventory.view": "View inventory and stock movements",
  "inventory.manage": "Manage ingredients, stock, recipes and purchases",
  "suppliers.view": "View suppliers",
  "suppliers.manage": "Manage suppliers and purchase orders",
  "customers.view": "View customers",
  "customers.manage": "Manage customers",
  "employees.view": "View employees and attendance",
  "employees.manage": "Manage employees, roles and shifts",
  "attendance.view": "View attendance",
  "attendance.manage": "Manage attendance and shifts",
  "expenses.view": "View expenses",
  "expenses.manage": "Manage expenses",
  "analytics.view": "View analytics",
  "reports.view": "View and export reports",
  "branches.view": "View branches and devices",
  "branches.manage": "Manage branches and devices",
  "integrations.view": "View integrations",
  "integrations.manage": "Configure integrations",
  "settings.view": "View business settings",
  "settings.manage": "Change business settings",
  "audit.view": "View audit logs and activity",
  "notifications.view": "View notifications",
  "go.access": "Use the KAROBIX Go waiter app",
  "kitchen.access": "Use the kitchen display system",
  "platform.manage": "Manage the platform (platform administrators only)",
  "imports.view": "View Smart Import Centre jobs and drafts",
  "imports.manage": "Upload, review and approve imports",
  "documents.view": "View the Document Centre",
  "documents.manage": "Upload, download and manage documents",
  "onboarding.manage": "Manage white-glove onboarding and specialist access",
  "help.view": "Use the Help & Support centre",
  "online.view": "View online orders and connected channels",
  "online.manage": "Accept, update and configure online orders and channels",
  "support.view": "View support tickets",
  "support.manage": "Create and reply to support tickets",
  "implementation.access": "Use the KAROBIX Implementation Specialist workspace",
  ...PLATFORM_PERMISSIONS,
};

const ALL_BUSINESS = Object.keys(PERMISSIONS).filter((p) => !p.startsWith("platform.") && p !== "implementation.access");

const PLATFORM_ROLE_ENTRIES = Object.fromEntries(
  Object.entries(PLATFORM_ROLES).map(([code, role]) => [code, { name: role.name, scope: "platform" as const, description: role.description, perms: role.perms }]),
);

export const ROLE_PERMISSIONS: Record<string, { name: string; scope: "platform" | "tenant" | "branch"; description: string; perms: string[] }> = {
  ...PLATFORM_ROLE_ENTRIES,
  implementation_specialist: {
    name: "KAROBIX Implementation Specialist",
    scope: "platform",
    description: "Sets up KAROBIX for assigned customers only, after explicit owner authorisation with time-limited access.",
    perms: ["implementation.access", "help.view"],
  },
  owner: { name: "Company Owner", scope: "tenant", description: "Full access to every branch and setting of the company.", perms: ALL_BUSINESS },
  admin: { name: "Company Administrator", scope: "tenant", description: "Runs day-to-day company configuration across branches.", perms: ALL_BUSINESS },
  accountant: {
    name: "Accountant",
    scope: "tenant",
    description: "Views financial records, manages expenses and exports reports.",
    perms: ["dashboard.view", "orders.view", "billing.view", "payments.view", "payments.reconcile", "expenses.view", "expenses.manage", "analytics.view", "reports.view", "audit.view", "customers.view", "inventory.view", "notifications.view", "documents.view", "documents.manage", "imports.view", "imports.manage", "help.view"],
  },
  auditor: {
    name: "Auditor",
    scope: "tenant",
    description: "Read-only access to financial records, reports and audit logs.",
    perms: ["dashboard.view", "orders.view", "billing.view", "payments.view", "analytics.view", "reports.view", "audit.view", "inventory.view", "expenses.view", "customers.view", "employees.view", "notifications.view", "documents.view", "help.view"],
  },
  branch_manager: {
    name: "Branch Manager",
    scope: "branch",
    description: "Runs one branch: floor, kitchen, billing, staff and stock.",
    perms: [
      "dashboard.view", "orders.view", "orders.create", "orders.manage", "kot.view", "kot.update", "tables.view", "tables.manage",
      "billing.view", "billing.create", "billing.cancel", "billing.discount.approve", "payments.view", "payments.create", "payments.refund", "payments.refund.approve",
      "menu.view", "menu.manage", "inventory.view", "inventory.manage", "suppliers.view", "suppliers.manage", "customers.view", "customers.manage",
      "employees.view", "employees.manage", "attendance.view", "attendance.manage", "expenses.view", "expenses.manage", "analytics.view", "reports.view",
      "branches.view", "settings.view", "audit.view", "notifications.view", "go.access", "kitchen.access",
      "imports.view", "imports.manage", "documents.view", "documents.manage", "help.view",
      "online.view", "online.manage", "support.view", "support.manage",
    ],
  },
  cashier: {
    name: "Cashier",
    scope: "branch",
    description: "Generates invoices, accepts payments and manages the billing counter.",
    perms: [
      "dashboard.view", "orders.view", "orders.create", "kot.view", "tables.view", "billing.view", "billing.create", "billing.discount.request",
      "payments.view", "payments.create", "payments.refund", "customers.view", "customers.manage", "menu.view", "notifications.view", "help.view",
      "online.view", "online.manage",
    ],
  },
  waiter: {
    name: "Waiter",
    scope: "branch",
    description: "Takes orders at tables, sends KOTs and requests bills from KAROBIX Go.",
    perms: ["tables.view", "orders.view", "orders.create", "menu.view", "notifications.view", "go.access", "help.view"],
  },
  kitchen: {
    name: "Kitchen Staff",
    scope: "branch",
    description: "Works the kitchen display: accepts, prepares and marks tickets ready.",
    perms: ["kitchen.access", "kot.view", "kot.update", "menu.view", "notifications.view", "help.view"],
  },
  inventory_manager: {
    name: "Inventory Manager",
    scope: "branch",
    description: "Manages stock, recipes, suppliers and purchases.",
    perms: ["dashboard.view", "inventory.view", "inventory.manage", "suppliers.view", "suppliers.manage", "menu.view", "reports.view", "notifications.view", "imports.view", "imports.manage", "documents.view", "help.view"],
  },
};

export async function seedBase(): Promise<void> {
  const ts = now();
  await tx(async () => {
    for (const [code, p] of Object.entries(ROLE_PERMISSIONS)) {
      const id = `role_${code}`;
      await run(`INSERT OR IGNORE INTO roles (id, code, name, scope, description) VALUES (?,?,?,?,?)`, id, code, p.name, p.scope, p.description);
      await run(`UPDATE roles SET name = ?, scope = ?, description = ? WHERE id = ?`, p.name, p.scope, p.description, id);
    }
    for (const [code, desc] of Object.entries(PERMISSIONS)) {
      const id = `perm_${code}`;
      await run(`INSERT OR IGNORE INTO permissions (id, code, description) VALUES (?,?,?)`, id, code, desc);
    }
    for (const [roleCode, p] of Object.entries(ROLE_PERMISSIONS)) {
      await run(`DELETE FROM role_permissions WHERE role_id = ?`, `role_${roleCode}`);
      for (const perm of p.perms) {
        await run(`INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?,?)`, `role_${roleCode}`, `perm_${perm}`);
      }
    }
    const plans = [
      { id: "plan_starter", code: "starter", name: "Starter", price: 0, yearly: 0, branches: 1, employees: 5, trial: 14, description: "Single-outlet essentials: billing, KOT and reports.", features: { reports: "basic", kitchen_display: true } },
      { id: "plan_growth", code: "growth", name: "Growth", price: 99900, yearly: 999000, branches: 3, employees: 25, trial: 14, description: "Growing restaurants: inventory, loyalty and online ordering.", features: { reports: "full", kitchen_display: true, inventory: true, loyalty: true } },
      { id: "plan_pro", code: "pro", name: "Pro", price: 249900, yearly: 2499000, branches: 10, employees: 200, trial: 14, description: "Multi-outlet chains with consolidated reporting.", features: { reports: "full", kitchen_display: true, inventory: true, loyalty: true, multi_branch_consolidation: true } },
    ];
    for (const p of plans) {
      await run(
        `INSERT OR IGNORE INTO plans (id, code, name, price_paise, billing_period, yearly_price_paise, description, trial_days, is_active, max_branches, max_employees, features_json, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        p.id, p.code, p.name, p.price, "monthly", p.yearly, p.description, p.trial, 1, p.branches, p.employees, JSON.stringify(p.features), ts,
      );
    }
    // Backfill new plan fields on existing databases without overwriting values an administrator has edited.
    await run(`UPDATE plans SET yearly_price_paise = price_paise * 10 WHERE yearly_price_paise = 0 AND price_paise > 0`);
    await run(`UPDATE plans SET description = ? WHERE code = 'starter' AND (description IS NULL OR description = '')`, plans[0].description);
    await run(`UPDATE plans SET description = ? WHERE code = 'growth' AND (description IS NULL OR description = '')`, plans[1].description);
    await run(`UPDATE plans SET description = ? WHERE code = 'pro' AND (description IS NULL OR description = '')`, plans[2].description);
    for (const a of HELP_ARTICLES) {
      await run(
        `INSERT INTO help_articles (id, slug, title, summary, category, roles_json, context_keys_json, body_md, sort_order, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(slug) DO UPDATE SET title = excluded.title, summary = excluded.summary, category = excluded.category, roles_json = excluded.roles_json, context_keys_json = excluded.context_keys_json, body_md = excluded.body_md, sort_order = excluded.sort_order, updated_at = excluded.updated_at`,
        `help_${a.slug}`, a.slug, a.title, a.summary, a.category, JSON.stringify(a.roles ?? []), JSON.stringify(a.contextKeys ?? []), a.body, a.sortOrder ?? 0, ts,
      );
    }
  });
}

/** Demo-only KAROBIX Implementation Specialist account on a dedicated platform tenant. */
export async function seedPlatformSpecialist(): Promise<void> {
  if (!demoEnabled() || publicDemoInstance()) return;
  const ts = now();
  const platformTenantId = "tenant_karobix_platform";
  await tx(async () => {
    await run(`INSERT OR IGNORE INTO tenants (id, slug, name, status, is_demo, created_at) VALUES (?,?,?,?,?,?)`, platformTenantId, "karobix-platform", "KAROBIX Implementation Team", "active", 0, ts);
    let user = await get<any>(`SELECT id FROM users WHERE email = ?`, "specialist@demo.onepos.app");
    if (!user) {
      const userId = uid();
      await run(`INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?,?,?,?,?)`, userId, "specialist@demo.onepos.app", "Meera Krishnan", Bun.password.hashSync(DEMO_PASSWORD, { algorithm: "argon2id" }), ts);
      user = { id: userId };
    }
    await run(`INSERT OR IGNORE INTO tenant_users (id, tenant_id, user_id, status, created_at) VALUES (?,?,?,?,?)`, uid(), platformTenantId, user.id, "active", ts);
    const existingRole = await get(`SELECT id FROM user_roles WHERE tenant_id = ? AND user_id = ? AND role_id = 'role_implementation_specialist'`, platformTenantId, user.id);
    if (!existingRole) await run(`INSERT INTO user_roles (id, tenant_id, user_id, role_id, branch_id, created_at) VALUES (?,?,?,?,?,?)`, uid(), platformTenantId, user.id, "role_implementation_specialist", null, ts);
  });
}

export async function resetDatabase(): Promise<void> {
  if (publicDemoInstance()) {
    throw new Error("Demo reset is disabled on the public demo instance");
  }
  // Demo reset is local SQLite only. Never wipe a shared PostgreSQL database.
  if (dbDriver() !== "sqlite") {
    throw new Error("Demo reset is disabled for PostgreSQL databases");
  }
  const tables = await all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`);
  await execSql("PRAGMA foreign_keys = OFF");
  try {
    await tx(async () => {
      for (const t of tables) await execSql(`DELETE FROM "${t.name.replace(/[^a-z0-9_]/gi, "")}"`);
    });
  } finally {
    await execSql("PRAGMA foreign_keys = ON");
  }
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MENU: {
  cat: string; name: string; price: number; veg: boolean; station: string; desc: string;
  variants?: [string, number][]; mods?: [string, number][]; color: string;
}[] = [
  { cat: "Starters", name: "Chicken 65", price: 320, veg: false, station: "MAIN", desc: "Crispy fried chicken tossed with curry leaves and green chillies.", mods: [["Extra Mayo", 20]], color: "#b45309" },
  { cat: "Starters", name: "Paneer Tikka", price: 280, veg: true, station: "MAIN", desc: "Char-grilled cottage cheese with peppers and mint chutney.", mods: [["Extra Chutney", 15]], color: "#15803d" },
  { cat: "Starters", name: "Veg Manchurian", price: 240, veg: true, station: "MAIN", desc: "Crispy vegetable balls in a tangy Indo-Chinese sauce.", color: "#15803d" },
  { cat: "Starters", name: "Gobi 65", price: 220, veg: true, station: "MAIN", desc: "Spiced cauliflower fritters with curry leaves.", color: "#15803d" },
  { cat: "Biryani & Rice", name: "Chicken Biryani", price: 340, veg: false, station: "MAIN", desc: "Dum-cooked basmati rice with marinated chicken and saffron.", variants: [["Half", 220], ["Full", 340]], mods: [["Extra Raita", 40], ["Extra Gravy", 40]], color: "#b45309" },
  { cat: "Biryani & Rice", name: "Mutton Biryani", price: 420, veg: false, station: "MAIN", desc: "Slow-cooked mutton layered with fragrant basmati rice.", variants: [["Half", 290], ["Full", 420]], mods: [["Extra Raita", 40]], color: "#b45309" },
  { cat: "Biryani & Rice", name: "Veg Dum Biryani", price: 260, veg: true, station: "MAIN", desc: "Seasonal vegetables and basmati rice sealed and dum-cooked.", variants: [["Half", 180], ["Full", 260]], mods: [["Extra Raita", 40]], color: "#15803d" },
  { cat: "Biryani & Rice", name: "Jeera Rice", price: 160, veg: true, station: "MAIN", desc: "Basmati rice tempered with cumin and ghee.", color: "#15803d" },
  { cat: "Main Course", name: "Butter Chicken", price: 360, veg: false, station: "MAIN", desc: "Tandoori chicken in a silky tomato and butter gravy.", mods: [["Extra Gravy", 50]], color: "#b45309" },
  { cat: "Main Course", name: "Paneer Butter Masala", price: 300, veg: true, station: "MAIN", desc: "Soft paneer in a rich cashew-tomato makhani gravy.", mods: [["Extra Gravy", 40]], color: "#15803d" },
  { cat: "Main Course", name: "Dal Tadka", price: 220, veg: true, station: "MAIN", desc: "Yellow lentils finished with a ghee and chilli tempering.", color: "#15803d" },
  { cat: "Main Course", name: "Butter Naan", price: 60, veg: true, station: "BAKE", desc: "Tandoor-baked naan brushed with butter.", color: "#d97706" },
  { cat: "Main Course", name: "Garlic Naan", price: 80, veg: true, station: "BAKE", desc: "Naan topped with roasted garlic and coriander.", color: "#d97706" },
  { cat: "Beverages", name: "Masala Chai", price: 40, veg: true, station: "BEV", desc: "Indian spiced tea brewed with milk.", color: "#7c3aed" },
  { cat: "Beverages", name: "Filter Coffee", price: 50, veg: true, station: "BEV", desc: "South Indian filter coffee with frothy milk.", color: "#7c3aed" },
  { cat: "Beverages", name: "Sweet Lassi", price: 90, veg: true, station: "BEV", desc: "Chilled churned curd sweetened with sugar.", variants: [["Regular", 90], ["Large", 130]], color: "#7c3aed" },
  { cat: "Beverages", name: "Soft Drink (Bottle)", price: 45, veg: true, station: "BEV", desc: "Chilled 250 ml bottled soft drink.", color: "#7c3aed" },
  { cat: "Desserts", name: "Gulab Jamun (2 pcs)", price: 120, veg: true, station: "DES", desc: "Warm milk dumplings soaked in cardamom syrup.", color: "#db2777" },
  { cat: "Desserts", name: "Chocolate Brownie", price: 180, veg: true, station: "BAKE", desc: "Fudgy brownie served warm.", color: "#db2777" },
  { cat: "Desserts", name: "Mango Kulfi", price: 140, veg: true, station: "DES", desc: "Dense alphonso mango kulfi with pistachio.", color: "#db2777" },
];

const INGREDIENTS: [string, string, "g" | "ml" | "pcs", number, number][] = [
  ["Rice", "Basmati Rice", "g", 12, 5000],
  ["Chicken", "Chicken", "g", 24, 4000],
  ["Mutton", "Mutton", "g", 70, 2000],
  ["Paneer", "Paneer", "g", 36, 2500],
  ["Onion", "Onion", "g", 3, 5000],
  ["Tomato", "Tomato", "g", 3, 5000],
  ["Oil", "Cooking Oil", "ml", 14, 3000],
  ["Spices", "Spice Mix", "g", 8, 1500],
  ["Flour", "Wheat Flour", "g", 6, 5000],
  ["Butter", "Butter", "g", 56, 1500],
  ["Milk", "Milk", "ml", 6, 5000],
  ["Tea", "Tea Leaves", "g", 40, 500],
  ["Sugar", "Sugar", "g", 4.5, 3000],
  ["Curd", "Curd", "g", 8, 3000],
  ["Coffee", "Coffee Powder", "g", 50, 500],
  ["SoftDrink", "Soft Drink Bottle", "pcs", 2000, 24],
];

const OPENING_HYD: Record<string, number> = {
  Rice: 25000, Chicken: 12000, Mutton: 5000, Paneer: 3000, Onion: 15000, Tomato: 10000, Oil: 10000, Spices: 3000,
  Flour: 10000, Butter: 4000, Milk: 12000, Tea: 1000, Sugar: 8000, Curd: 6000, Coffee: 800, SoftDrink: 60,
};

const RECIPES: Record<string, [string, number][]> = {
  "Chicken 65": [["Chicken", 180], ["Oil", 25], ["Spices", 10], ["Curd", 30]],
  "Paneer Tikka": [["Paneer", 160], ["Curd", 40], ["Spices", 8]],
  "Veg Manchurian": [["Onion", 40], ["Flour", 30], ["Oil", 20], ["Spices", 6]],
  "Chicken Biryani": [["Rice", 180], ["Chicken", 180], ["Oil", 20], ["Spices", 15], ["Curd", 40], ["Onion", 50]],
  "Mutton Biryani": [["Rice", 180], ["Mutton", 200], ["Oil", 20], ["Spices", 15], ["Curd", 40], ["Onion", 50]],
  "Veg Dum Biryani": [["Rice", 180], ["Onion", 50], ["Oil", 20], ["Spices", 12], ["Curd", 30]],
  "Jeera Rice": [["Rice", 150], ["Oil", 10], ["Spices", 3]],
  "Butter Chicken": [["Chicken", 200], ["Tomato", 80], ["Butter", 20], ["Milk", 40], ["Spices", 8]],
  "Paneer Butter Masala": [["Paneer", 180], ["Tomato", 70], ["Butter", 20], ["Milk", 30], ["Spices", 8]],
  "Butter Naan": [["Flour", 90], ["Butter", 10], ["Curd", 20]],
  "Garlic Naan": [["Flour", 90], ["Butter", 12], ["Curd", 20]],
  "Masala Chai": [["Milk", 120], ["Tea", 8], ["Sugar", 12]],
  "Filter Coffee": [["Milk", 150], ["Coffee", 10], ["Sugar", 10]],
  "Sweet Lassi": [["Curd", 150], ["Sugar", 15]],
  "Soft Drink (Bottle)": [["SoftDrink", 1]],
};

export interface DemoAccount {
  name: string;
  email: string;
  password: string;
  role: string;
  roleLabel: string;
  branch: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  { name: "Rajesh Sharma", email: "owner@demo.onepos.app", password: DEMO_PASSWORD, role: "owner", roleLabel: "Owner", branch: "All branches" },
  { name: "Priya Reddy", email: "manager@demo.onepos.app", password: DEMO_PASSWORD, role: "branch_manager", roleLabel: "Branch Manager", branch: "Hyderabad Main Branch" },
  { name: "Kavya Nair", email: "cashier@demo.onepos.app", password: DEMO_PASSWORD, role: "cashier", roleLabel: "Cashier", branch: "Hyderabad Main Branch" },
  { name: "Arjun Kumar", email: "waiter1@demo.onepos.app", password: DEMO_PASSWORD, role: "waiter", roleLabel: "Waiter", branch: "Hyderabad Main Branch" },
  { name: "Sneha Patel", email: "waiter2@demo.onepos.app", password: DEMO_PASSWORD, role: "waiter", roleLabel: "Waiter", branch: "Hyderabad Main Branch" },
  { name: "Vikram Singh", email: "waiter3@demo.onepos.app", password: DEMO_PASSWORD, role: "waiter", roleLabel: "Waiter", branch: "Hyderabad Main Branch" },
  { name: "Mohammed Ali", email: "waiter4@demo.onepos.app", password: DEMO_PASSWORD, role: "waiter", roleLabel: "Waiter", branch: "Hyderabad Main Branch" },
  { name: "Chef Suresh", email: "kitchen1@demo.onepos.app", password: DEMO_PASSWORD, role: "kitchen", roleLabel: "Kitchen Staff", branch: "Hyderabad Main Branch" },
  { name: "Chef Ananya", email: "kitchen2@demo.onepos.app", password: DEMO_PASSWORD, role: "kitchen", roleLabel: "Kitchen Staff", branch: "Hyderabad Main Branch" },
  { name: "Ramesh Iyer", email: "inventory@demo.onepos.app", password: DEMO_PASSWORD, role: "inventory_manager", roleLabel: "Inventory Manager", branch: "Hyderabad Main Branch" },
];

/** Seed the complete demo restaurant. Returns null when the demo tenant already exists. */
export async function seedDemo(): Promise<string | null> {
  await seedBase();
  const existing = await get<{ id: string }>(`SELECT id FROM tenants WHERE slug = 'demo-restaurant'`);
  if (existing) return null;

  const ts = now();
  const rnd = mulberry32(20261222);
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];

  return await tx(async () => {
    const tenantId = uid();
    await run(`INSERT INTO tenants (id, slug, name, status, is_demo, created_at) VALUES (?,?,?,?,?,?)`, tenantId, "demo-restaurant", "Demo Restaurant", "active", 1, ts);

    // ---- Business profile ----
    await run(
      `INSERT INTO business_profiles (id, tenant_id, legal_name, trade_name, gstin, pan, category, currency, currency_symbol, timezone, country, state_code, address_line1, city, state, pincode, phone, email, invoice_prefix, invoice_next_seq, tax_inclusive, service_charge_enabled, service_charge_bps, loyalty_enabled, loyalty_points_per_100_paise, loyalty_point_value_paise, payment_methods_json, onboarding_complete, updated_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid(), tenantId, "Demo Restaurant Pvt Ltd (Sample)", "Demo Restaurant", "36AABCD1234F1Z5", "AABCD1234F", "restaurant", "INR", "₹", "Asia/Kolkata", "India", "36",
      "Plot 12, Road No. 3, Banjara Hills", "Hyderabad", "Telangana", "500034", "+91 40 4000 1234", "hello@demo.onepos.app", "INV", 1, 0, 0, 0, 1, 5, 100,
      JSON.stringify(["CASH", "UPI", "CARD", "OTHER"]), 1, ts, ts,
    );
    const growth = await get<any>(`SELECT id FROM plans WHERE code = 'growth'`)!;
    await run(`INSERT INTO subscriptions (id, tenant_id, plan_id, status, started_at, renews_at, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, growth.id, "active", ts, new Date(Date.now() + 30 * 86400000).toISOString(), ts);

    // ---- Branches ----
    const hyd = uid(), sec = uid();
    await run(
      `INSERT INTO branches (id, tenant_id, name, code, address, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      hyd, tenantId, "Hyderabad Main Branch", "HYD", "Plot 12, Road No. 3, Banjara Hills, Hyderabad", "Hyderabad", "+91 40 4000 1234", "36AABCD1234F1Z5", "36", "10:00", "23:00", "INV", 1, ts,
    );
    await run(
      `INSERT INTO branches (id, tenant_id, name, code, address, city, phone, gstin, state_code, open_time, close_time, invoice_prefix, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      sec, tenantId, "Secunderabad Branch", "SEC", "1-2-3 MG Road, Secunderabad, Telangana", "Secunderabad", "+91 40 4000 5678", "36AABCD1234F1Z5", "36", "11:00", "23:00", "INV", 1, ts,
    );
    for (const [b, name, type] of [[hyd, "Billing Counter POS-1", "POS"], [hyd, "Kitchen Display KDS-1", "KITCHEN"], [hyd, "Waiter Handheld GO-1", "WAITER_APP"], [sec, "Billing Counter POS-2", "POS"]] as const) {
      await run(`INSERT INTO devices (id, tenant_id, branch_id, name, device_type, code, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, b, name, type, `${type}-${Math.floor(rnd() * 9000 + 1000)}`, ts);
    }
    for (const [name, rate, def] of [["GST 5% (Restaurant", 500, 1], ["GST 12%", 1200, 0], ["GST 18%", 1800, 0]] as [string, number, number][]) {
      await run(`INSERT INTO tax_components (id, tenant_id, name, rate_bps, is_default, is_active) VALUES (?,?,?,?,?,?)`, uid(), tenantId, name.replace(" (Restaurant", ")"), rate, def, 1);
    }

    // ---- Users (demo logins) ----
    // One argon2id hash is reused for all demo accounts (sample data only; real users get unique hashes).
    const demoHash = Bun.password.hashSync(DEMO_PASSWORD, { algorithm: "argon2id" });
    const users: Record<string, { userId: string; roleId: string }> = {};
    for (const acc of DEMO_ACCOUNTS) {
      const userId = uid();
      await run(`INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?,?,?,?,?)`, userId, acc.email.toLowerCase(), acc.name, demoHash, ts);
      await run(`INSERT INTO tenant_users (id, tenant_id, user_id, status, created_at) VALUES (?,?,?,?,?)`, uid(), tenantId, userId, "active", ts);
      users[acc.email] = { userId, roleId: `role_${acc.role}` };
    }
    // Platform administrator: local development/demo only. The public demo instance never gets platform admin credentials.
    if (!publicDemoInstance()) {
      const platformUserId = uid();
      await run(`INSERT INTO users (id, email, name, password_hash, is_platform_admin, created_at) VALUES (?,?,?,?,?,?)`, platformUserId, "platform@demo.onepos.app", "Platform Admin", demoHash, 1, ts);
    }

    // ---- Kitchen stations & floor ----
    const stationIds: Record<string, string> = {};
    for (const [code, name, order] of [["MAIN", "Main Kitchen", 1], ["BEV", "Beverages", 2], ["DES", "Desserts", 3], ["BAKE", "Bakery", 4]] as [string, string, number][]) {
      const id = uid();
      stationIds[code] = id;
      await run(`INSERT INTO kitchen_stations (id, tenant_id, name, code, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, id, tenantId, name, code, order, 1, ts);
    }
    const areas: Record<string, { hall: string; garden: string }> = { hyd: { hall: "", garden: "" }, sec: { hall: "", garden: "" } };
    areas.hyd.hall = uid();
    areas.hyd.garden = uid();
    areas.sec.hall = uid();
    await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, areas.hyd.hall, tenantId, hyd, "Main Hall", 1);
    await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, areas.hyd.garden, tenantId, hyd, "Garden", 2);
    await run(`INSERT INTO dining_areas (id, tenant_id, branch_id, name, sort_order) VALUES (?,?,?,?,?)`, areas.sec.hall, tenantId, sec, "Main Hall", 1);
    const hydTables: { id: string; number: string }[] = [];
    for (let i = 1; i <= 15; i++) {
      const id = uid();
      const number = `T${String(i).padStart(2, "0")}`;
      hydTables.push({ id, number });
      await run(
        `INSERT INTO tables (id, tenant_id, branch_id, area_id, table_number, capacity, is_active, created_at) VALUES (?,?,?,?,?,?,?,?)`,
        id, tenantId, hyd, i <= 10 ? areas.hyd.hall : areas.hyd.garden, number, i % 4 === 0 ? 6 : 4, 1, ts,
      );
    }
    for (let i = 1; i <= 5; i++) {
      await run(`INSERT INTO tables (id, tenant_id, branch_id, area_id, table_number, capacity, is_active, created_at) VALUES (?,?,?,?,?,?,?,?)`, uid(), tenantId, sec, areas.sec.hall, `S${String(i).padStart(2, "0")}`, 4, 1, ts);
    }

    // ---- Menu ----
    const categoryIds: Record<string, string> = {};
    for (const [i, name] of ["Starters", "Biryani & Rice", "Main Course", "Beverages", "Desserts"].entries()) {
      const id = uid();
      categoryIds[name] = id;
      await run(`INSERT INTO categories (id, tenant_id, name, sort_order, is_active, created_at) VALUES (?,?,?,?,?,?)`, id, tenantId, name, i + 1, 1, ts);
    }
    const productIds: Record<string, string> = {};
    for (const [i, m] of MENU.entries()) {
      const id = uid();
      productIds[m.name] = id;
      await run(
        `INSERT INTO products (id, tenant_id, category_id, station_id, name, sku, description, price_paise, tax_rate_bps, is_veg, is_available, color, sort_order, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, tenantId, categoryIds[m.cat], stationIds[m.station], m.name, `DEMO-${String(i + 1).padStart(3, "0")}`, m.desc, m.price * 100, 500, m.veg ? 1 : 0, 1, m.color, i + 1, ts, ts,
      );
      await run(`INSERT INTO product_station_mappings (product_id, station_id) VALUES (?,?)`, id, stationIds[m.station]);
      for (const [vi, [vname, vprice]] of (m.variants ?? []).entries()) {
        await run(`INSERT INTO product_variants (id, product_id, name, price_paise, is_default, is_available) VALUES (?,?,?,?,?,?)`, uid(), id, vname, vprice * 100, vprice === m.price ? 1 : 0, 1);
      }
      for (const [mi, [mname, mprice]] of (m.mods ?? []).entries()) {
        await run(`INSERT INTO product_modifiers (id, product_id, group_name, name, price_paise, sort_order) VALUES (?,?,?,?,?,?)`, uid(), id, "Add-ons", mname, mprice * 100, mi + 1);
      }
      await run(`INSERT INTO menu_price_history (id, tenant_id, product_id, old_price_paise, new_price_paise, changed_by, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, id, null, m.price * 100, "Demo Seed", ts);
    }

    // ---- Ingredients, opening stock, recipes ----
    const ingIds: Record<string, string> = {};
    for (const [key, name, unit, cost, reorder] of INGREDIENTS) {
      const id = uid();
      ingIds[key] = id;
      await run(`INSERT INTO ingredients (id, tenant_id, name, sku, unit, cost_per_unit_paise, reorder_level, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, id, tenantId, name, `ING-${key.toUpperCase()}`, unit, cost, reorder, 1, ts);
    }
    const seedStock = async (branchId: string, factor: number, userId: string) => {
      for (const [key, qty] of Object.entries(OPENING_HYD)) {
        const q = Math.round(qty * factor);
        await run(`INSERT INTO stock_balances (id, tenant_id, branch_id, ingredient_id, quantity, updated_at) VALUES (?,?,?,?,?,?)`, uid(), tenantId, branchId, ingIds[key], q, ts);
        await run(
          `INSERT INTO stock_movements (id, tenant_id, branch_id, ingredient_id, movement_type, quantity_delta, balance_after, unit_cost_paise, reason, reference_type, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          uid(), tenantId, branchId, ingIds[key], "OPENING", q, q, INGREDIENTS.find((x) => x[0] === key)![3], "Opening stock (sample data)", "SEED", userId, ts,
        );
      }
    };
    const ownerUserId = users["owner@demo.onepos.app"].userId;
    await seedStock(hyd, 1, ownerUserId);
    await seedStock(sec, 0.4, ownerUserId);
    for (const [productName, items] of Object.entries(RECIPES)) {
      const recipeId = uid();
      await run(`INSERT INTO recipes (id, tenant_id, product_id, yield_qty, notes, is_active, created_at) VALUES (?,?,?,?,?,?,?)`, recipeId, tenantId, productIds[productName], 1, `Standard portion recipe for ${productName} (sample data)`, 1, ts);
      for (const [ikey, qty] of items) {
        await run(`INSERT INTO recipe_items (id, recipe_id, ingredient_id, quantity) VALUES (?,?,?,?)`, uid(), recipeId, ingIds[ikey], qty);
      }
    }

    // ---- Suppliers & purchase orders ----
    const supplierIds: string[] = [];
    for (const s of [
      ["Deccan Fresh Foods", "Ramesh Gupta", "9848012345", "orders@deccanfresh.example", "36AABCD1234E1Z2", "Gudimalkapur Market, Hyderabad"],
      ["Hyderabad Meat Supply Co.", "Imran Khan", "9885022334", "sales@hydmeat.example", "36AABCD1234E2Z1", "Mehdipatnam, Hyderabad"],
      ["Metro Staples & Beverages", "Suresh Agarwal", "9701033445", "metro.staples@example.com", "36AABCD1234E3Z9", "Begum Bazaar, Hyderabad"],
    ]) {
      const id = uid();
      supplierIds.push(id);
      await run(`INSERT INTO suppliers (id, tenant_id, name, contact_person, phone, email, gstin, address, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, id, tenantId, ...s, 1, ts);
    }
    // Received PO (with GRN that moved stock)
    const po1 = uid();
    const po1Lines: [string, number, number][] = [["Rice", 25000, 11.5], ["Flour", 10000, 5.5], ["Milk", 20000, 6]];
    const inventoryUserId = users["inventory@demo.onepos.app"].userId;
    let po1Total = 0;
    await run(`INSERT INTO purchase_orders (id, tenant_id, branch_id, po_number, supplier_id, status, total_paise, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, po1, tenantId, hyd, "PO-00001", supplierIds[2], "RECEIVED", 0, "Weekly staples order (sample)", inventoryUserId, ts);
    for (const [key, qty, cost] of po1Lines) {
      po1Total += Math.round(qty * cost);
      await run(`INSERT INTO purchase_order_items (id, purchase_order_id, ingredient_id, quantity, unit_cost_paise, received_qty) VALUES (?,?,?,?,?,?)`, uid(), po1, ingIds[key], qty, cost, qty);
    }
    await run(`UPDATE purchase_orders SET total_paise = ? WHERE id = ?`, po1Total, po1);
    const grn1 = uid();
    await run(`INSERT INTO goods_receipts (id, tenant_id, branch_id, purchase_order_id, grn_number, supplier_id, total_paise, notes, received_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, grn1, tenantId, hyd, po1, "GRN-00001", supplierIds[2], po1Total, "Received in good condition (sample)", inventoryUserId, ts);
    for (const [key, qty, cost] of po1Lines) {
      await run(`INSERT INTO goods_receipt_items (id, goods_receipt_id, ingredient_id, quantity, unit_cost_paise) VALUES (?,?,?,?,?)`, uid(), grn1, ingIds[key], qty, cost);
      const bal = (await get<{ quantity: number }>(`SELECT quantity FROM stock_balances WHERE branch_id = ? AND ingredient_id = ?`, hyd, ingIds[key]))!;
      const after = bal.quantity + qty;
      await run(`UPDATE stock_balances SET quantity = ?, updated_at = ? WHERE branch_id = ? AND ingredient_id = ?`, after, ts, hyd, ingIds[key]);
      await run(`INSERT INTO stock_movements (id, tenant_id, branch_id, ingredient_id, movement_type, quantity_delta, balance_after, unit_cost_paise, reason, reference_type, reference_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, ingIds[key], "PURCHASE", qty, after, cost, "Goods receipt GRN-00001 (sample)", "GOODS_RECEIPT", grn1, inventoryUserId, ts);
    }
    // Open PO
    const po2 = uid();
    await run(`INSERT INTO purchase_orders (id, tenant_id, branch_id, po_number, supplier_id, status, total_paise, notes, expected_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, po2, tenantId, hyd, "PO-00002", supplierIds[0], "ORDERED", Math.round(5000 * 34 + 8000 * 2.8 + 5000 * 7.5), "Fresh stock for the weekend (sample)", new Date(Date.now() + 86400000).toISOString(), inventoryUserId, ts);
    for (const [key, qty, cost] of [["Paneer", 5000, 34], ["Tomato", 8000, 2.8], ["Curd", 5000, 7.5]] as [string, number, number][]) {
      await run(`INSERT INTO purchase_order_items (id, purchase_order_id, ingredient_id, quantity, unit_cost_paise, received_qty) VALUES (?,?,?,?,?,?)`, uid(), po2, ingIds[key], qty, cost, 0);
    }

    // ---- Employees ----
    const employeeIds: Record<string, string> = {};
    const empCodes = ["EMP001", "EMP002", "EMP003", "EMP004", "EMP005", "EMP006", "EMP007", "EMP008", "EMP009", "EMP010"];
    for (const [i, acc] of DEMO_ACCOUNTS.entries()) {
      const empId = uid();
      employeeIds[acc.email] = empId;
      await run(
        `INSERT INTO employees (id, tenant_id, branch_id, user_id, code, name, role_title, phone, email, salary_paise, joined_at, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        empId, tenantId, hyd, users[acc.email].userId, empCodes[i], acc.name, acc.roleLabel, `98490001${String(i).padStart(2, "0")}`, acc.email, (i === 0 ? 90000 : acc.role === "branch_manager" ? 55000 : acc.role === "kitchen" ? 28000 : 22000) * 100, "2025-01-15", 1, ts,
      );
      await run(`INSERT INTO user_roles (id, tenant_id, user_id, role_id, branch_id, created_at) VALUES (?,?,?,?,?,?)`, uid(), tenantId, users[acc.email].userId, users[acc.email].roleId, acc.role === "owner" ? null : hyd, ts);
      // Shifts for today
      await run(`INSERT INTO shifts (id, tenant_id, branch_id, employee_id, shift_date, start_time, end_time, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, empId, istDate(), acc.role === "waiter" ? "11:00" : acc.role === "kitchen" ? "10:00" : "09:00", acc.role === "waiter" ? "23:00" : "19:00", acc.roleLabel, ownerUserId, ts);
      // Attendance: present for the last 5 days
      for (let d = 1; d <= 5; d++) {
        await run(`INSERT OR IGNORE INTO attendance (id, tenant_id, branch_id, employee_id, work_date, check_in, check_out, status) VALUES (?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, empId, addDays(istDate(), -d), "10:00", "19:00", d === 4 && i % 5 === 4 ? "HALF_DAY" : "PRESENT");
      }
    }

    // ---- Customers ----
    const customerIds: string[] = [];
    const customerSeed = [
      { name: "Ananya Rao", phone: "9849011001", email: "ananya.rao@example.com", consent: 1, tags: "regular" },
      { name: "Karthik Reddy", phone: "9849011002", email: "karthik.reddy@example.com", consent: 0, tags: "" },
      { name: "Fatima Begum", phone: "9849011003", email: "fatima.begum@example.com", consent: 1, tags: "vip" },
      { name: "Rohit Verma", phone: "9849011004", email: "rohit.verma@example.com", consent: 0, tags: "" },
      { name: "Sneha Iyer", phone: "9849011005", email: "sneha.iyer@example.com", consent: 1, tags: "family" },
      { name: "Mohammed Imran", phone: "9849011006", email: "imran@example.com", consent: 1, tags: "office" },
    ];
    for (const c of customerSeed) {
      const id = uid();
      customerIds.push(id);
      await run(`INSERT INTO customers (id, tenant_id, name, phone, email, tags, marketing_consent, created_at) VALUES (?,?,?,?,?,?,?,?)`, id, tenantId, c.name, c.phone, c.email, c.tags || null, c.consent, ts);
    }

    // ---- Historical sales: 14 days of invoices, orders, payments ----
    const waiters = DEMO_ACCOUNTS.filter((a) => a.role === "waiter");
    const counters: Record<string, { ord: number; inv: number }> = { HYD: { ord: 0, inv: 0 }, SEC: { ord: 0, inv: 0 } };
    let paySeq = 0;
    const pad = (n: number) => String(n).padStart(5, "0");
    const salesForBranch: { invoiceId: string; paymentId: string; total: number; dayOffset: number; branchId: string; iso: string }[] = [];
    const today = istDate();
    const nowMs = Date.now();
    const currentIstHour = Number(new Date(nowMs + 330 * 60000).toISOString().slice(11, 13));

    const seedSale = async (branchId: string, code: string, dayOffset: number, customerIdx: number | null, waiterAcc: DemoAccount | null, method: "CASH" | "UPI" | "CARD") => {
      const dateStr = addDays(today, -dayOffset);
      let hour: number;
      let minute: number;
      if (dayOffset === 0) {
        hour = Math.floor(rnd() * (Math.max(currentIstHour, 1) + 1));
        minute = Math.floor(rnd() * 60);
      } else {
        hour = 11 + Math.floor(rnd() * 12);
        minute = Math.floor(rnd() * 60);
      }
      let when = new Date(`${dateStr}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+05:30`);
      if (when.getTime() > nowMs - 10 * 60 * 1000) when = new Date(Math.max(new Date(`${dateStr}T00:00:00+05:30`).getTime(), nowMs - (15 + Math.floor(rnd() * 180)) * 60000));
      const iso = when.toISOString();

      const nItems = 1 + Math.floor(rnd() * 3);
      const chosen: typeof MENU = [];
      for (let k = 0; k < nItems; k++) {
        const m = pick(MENU);
        if (!chosen.find((c) => c.name === m.name)) chosen.push(m);
      }
      let sub = 0, tax = 0;
      const lines = chosen.map((m) => {
        const qty = m.name.includes("Naan") || m.price <= 90 ? 1 + Math.floor(rnd() * 2) : 1;
        const base = m.price * 100 * qty;
        const t = bpsOf(base, 500);
        sub += base;
        tax += t;
        return { productId: productIds[m.name], name: m.name, qty, unit: m.price * 100, base, tax: t };
      });
      const pre = sub + tax;
      const total = roundToRupee(pre);

      const c = counters[code];
      c.ord++;
      c.inv++;
      paySeq++;
      const orderId = uid();
      const invoiceId = uid();
      const orderNumber = `ORD-${code}-${pad(c.ord)}`;
      const invoiceNumber = `INV-${code}-${pad(c.inv)}`;
      const tableId = branchId === hyd && rnd() < 0.75 ? hydTables[Math.floor(rnd() * hydTables.length)].id : null;
      const customerId = customerIdx !== null ? customerIds[customerIdx] : null;
      const cust = customerId ? customerSeed[customerIdx!] : null;

      await run(
        `INSERT INTO orders (id, tenant_id, branch_id, order_number, table_id, waiter_id, waiter_name, customer_id, order_type, status, subtotal_paise, tax_paise, total_paise, round_count, source, created_by, created_at, updated_at, closed_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        orderId, tenantId, branchId, orderNumber, tableId, waiterAcc ? employeeIds[waiterAcc.email] : null, waiterAcc?.name ?? "Counter Staff", customerId, tableId ? "DINE_IN" : "TAKEAWAY", "COMPLETED", sub, tax, pre, 1, "SEED", waiterAcc ? users[waiterAcc.email].userId : ownerUserId, iso, iso, iso,
      );
      for (const l of lines) {
        await run(
          `INSERT INTO order_items (id, order_id, tenant_id, branch_id, product_id, product_name, quantity, unit_price_paise, modifier_total_paise, tax_rate_bps, tax_paise, line_total_paise, status, round_no, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          uid(), orderId, tenantId, branchId, l.productId, l.name, l.qty, l.unit, 0, 500, l.tax, l.base, "SERVED", 1, iso,
        );
      }
      await run(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`, uid(), orderId, "COMPLETED", `Invoice ${invoiceNumber} generated (sample data)`, "Demo Seed", iso);
      await run(
        `INSERT INTO invoices (id, tenant_id, branch_id, invoice_number, order_id, customer_id, customer_name, customer_phone, status, subtotal_paise, discount_paise, tax_paise, service_charge_paise, round_off_paise, total_paise, paid_paise, created_by, finalized_at, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        invoiceId, tenantId, branchId, invoiceNumber, orderId, customerId, cust?.name ?? null, cust?.phone ?? null, "PAID", sub, 0, tax, 0, total - pre, total, total, ownerUserId, iso, iso,
      );
      for (const l of lines) {
        await run(
          `INSERT INTO invoice_items (id, invoice_id, product_id, name, quantity, unit_price_paise, modifier_total_paise, discount_paise, tax_rate_bps, tax_paise, line_total_paise) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          uid(), invoiceId, l.productId, l.name, l.qty, l.unit, 0, 0, 500, l.tax, l.base,
        );
      }
      const paymentId = uid();
      const simulated = method !== "CASH";
      await run(
        `INSERT INTO payments (id, tenant_id, branch_id, invoice_id, order_id, payment_number, method, provider, mode, amount_paise, status, reference, gateway_order_id, gateway_payment_id, collected_by, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        paymentId, tenantId, branchId, invoiceId, orderId, `PAY-${pad(paySeq)}`, method, simulated ? "SANDBOX" : "CASH", simulated ? "SANDBOX" : "COUNTER", total, "SUCCESS",
        simulated ? null : `CASH-${pad(paySeq)}`, simulated ? `sim_order_seed_${paySeq}` : null, simulated ? `sim_pay_seed_${paySeq}` : null,
        waiterAcc ? users[waiterAcc.email].userId : ownerUserId, iso, iso,
      );
      await run(`INSERT INTO payment_attempts (id, payment_id, provider, status, request_json, response_json, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), paymentId, simulated ? "SANDBOX" : "COUNTER", simulated ? "SUCCESS" : "CAPTURED", JSON.stringify({ amountPaise: total, mode: simulated ? "SANDBOX" : "COUNTER" }), JSON.stringify({ seededSample: true, simulated }), iso);

      if (customerId && cust) {
        await run(`UPDATE customers SET visit_count = visit_count + 1, total_spend_paise = total_spend_paise + ?, last_visit_at = ? WHERE id = ?`, total, iso, customerId);
        await run(`INSERT INTO customer_visits (id, tenant_id, customer_id, branch_id, order_id, invoice_id, spend_paise, visited_at) VALUES (?,?,?,?,?,?,?,?)`, uid(), tenantId, customerId, branchId, orderId, invoiceId, total, iso);
        const points = Math.floor(total / 10000) * 5;
        if (points > 0) {
          await run(`UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?`, points, customerId);
          await run(`INSERT INTO loyalty_transactions (id, tenant_id, customer_id, invoice_id, points_delta, type, note, created_at) VALUES (?,?,?,?,?,?,?,?)`, uid(), tenantId, customerId, invoiceId, points, "EARN", `Earned on invoice ${invoiceNumber} (sample)`, iso);
        }
      }
      salesForBranch.push({ invoiceId, paymentId, total, dayOffset, branchId, iso });
      return { invoiceId, paymentId, total, orderId, iso };
    };
    for (let d = 13; d >= 0; d--) {
      const hydCount = d === 0 ? 7 + Math.floor(rnd() * 3) : 8 + Math.floor(rnd() * 6);
      for (let i = 0; i < hydCount; i++) {
        const r = rnd();
        const method = r < 0.45 ? "CASH" : r < 0.8 ? "UPI" : "CARD";
        await seedSale(hyd, "HYD", d, rnd() < 0.65 ? Math.floor(rnd() * customerIds.length) : null, waiters[Math.floor(rnd() * waiters.length)], method);
      }
      const secCount = d === 0 ? 3 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 4);
      for (let i = 0; i < secCount; i++) {
        const r = rnd();
        await seedSale(sec, "SEC", d, rnd() < 0.5 ? Math.floor(rnd() * customerIds.length) : null, null, r < 0.5 ? "CASH" : r < 0.85 ? "UPI" : "CARD");
      }
    }
    // Make one historical customer a VIP with high spend. (Ananya Rao already has visits from the loop.)

    // ---- Sample refund (processed, simulated) on an invoice from 3 days ago ----
    const refundTarget = salesForBranch.find((s) => s.branchId === hyd && s.dayOffset === 3) ?? salesForBranch[0];
    if (refundTarget) {
      const refundAmount = Math.min(10000, refundTarget.total);
      const refundWhen = new Date(new Date(refundTarget.iso ?? now()).getTime() + 45 * 60000).toISOString();
      const refundId = uid();
      await run(`INSERT INTO refunds (id, tenant_id, branch_id, payment_id, invoice_id, refund_number, amount_paise, reason, status, mode, reference, approved_by, created_by, created_at, processed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, refundId, tenantId, hyd, refundTarget.paymentId, refundTarget.invoiceId, "REF-00001", refundAmount, "Customer reported a billing issue (sample)", "PROCESSED", "SANDBOX", "sim_refund_seed_0001", ownerUserId, ownerUserId, refundWhen, refundWhen);
      await run(`UPDATE payments SET status = 'PARTIALLY_REFUNDED', updated_at = ? WHERE id = ?`, refundWhen, refundTarget.paymentId);
      await run(`UPDATE invoices SET refunded_paise = refunded_paise + ? WHERE id = ?`, refundAmount, refundTarget.invoiceId);
      await run(`INSERT INTO credit_notes (id, tenant_id, branch_id, invoice_id, note_number, amount_paise, reason, kind, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, refundTarget.invoiceId, "CN-HYD-00001", refundAmount, "Customer reported a billing issue (sample)", "REFUND", ownerUserId, refundWhen);
      await logAudit({ tenantId, branchId: hyd, userId: ownerUserId, userName: "Demo Seed", eventType: "REFUND_PROCESSED", entityType: "refund", entityId: refundId, metadata: { sample: true, amountPaise: refundAmount, simulated: true } });
    }

    // ---- Sample cancelled invoice (with credit note) from 5 days ago ----
    const cancelTarget = salesForBranch.find((s) => s.branchId === hyd && s.dayOffset === 5);
    if (cancelTarget) {
      const cancelWhen = new Date(new Date(cancelTarget.iso ?? now()).getTime() + 20 * 60000).toISOString();
      await run(`DELETE FROM payment_attempts WHERE payment_id = ?`, cancelTarget.paymentId);
      await run(`DELETE FROM payments WHERE id = ?`, cancelTarget.paymentId);
      await run(`UPDATE invoices SET status = 'CANCELLED', cancelled_at = ?, cancel_reason = ? WHERE id = ?`, cancelWhen, "Customer changed mind before serving (sample)", cancelTarget.invoiceId);
      await run(`INSERT INTO credit_notes (id, tenant_id, branch_id, invoice_id, note_number, amount_paise, reason, kind, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, cancelTarget.invoiceId, "CN-HYD-00002", cancelTarget.total, "Invoice cancelled (sample)", "CANCELLATION", ownerUserId, cancelWhen);
      await logAudit({ tenantId, branchId: hyd, userId: ownerUserId, userName: "Demo Seed", eventType: "INVOICE_CANCELLED", entityType: "invoice", entityId: cancelTarget.invoiceId, metadata: { sample: true, amountPaise: cancelTarget.total } });
    }

    // ---- Expenses for the last 14 days ----
    const expenses: [string, number, string, number, string][] = [
      ["Rent", 4500000, "HYD", 10, "Monthly rent - Hyderabad Main Branch"],
      ["Rent", 2500000, "SEC", 10, "Monthly rent - Secunderabad Branch"],
      ["Salaries", 18500000, "HYD", 8, "Staff salaries - first half of the month"],
      ["Utilities", 650000, "HYD", 5, "Electricity and water"],
      ["Marketing", 350000, "HYD", 7, "Social media promotions"],
      ["Gas & Fuel", 420000, "SEC", 4, "Commercial LPG cylinders"],
    ];
    for (const [category, amount, code, daysAgo, description] of expenses) {
      const when = new Date(`${addDays(today, -daysAgo)}T11:00:00+05:30`).toISOString();
      await run(`INSERT INTO expenses (id, tenant_id, branch_id, category, description, amount_paise, payment_method, vendor, paid_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, code === "HYD" ? hyd : sec, category, `${description} (sample)`, amount, "UPI", null, when, ownerUserId, when);
    }
    for (let d = 1; d <= 14; d++) {
      for (const [code, bId, base] of [["HYD", hyd, 1800], ["SEC", sec, 900]] as [string, string, number][]) {
        if (code === "SEC" && d % 2 === 0) continue;
        const amount = (base + Math.floor(rnd() * 900)) * 100;
        const when = new Date(`${addDays(today, -d)}T09:30:00+05:30`).toISOString();
        await run(`INSERT INTO expenses (id, tenant_id, branch_id, category, description, amount_paise, payment_method, vendor, paid_at, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, bId, "Vegetables & Dairy", "Daily market purchase (sample)", amount, "CASH", "Local vendor", when, ownerUserId, when);
      }
    }

    // ---- Live orders for the guided demo (created through the real services) ----
    const waiterActor = (acc: DemoAccount) => ({ tenantId, branchId: hyd, userId: users[acc.email].userId, userName: acc.name, employeeId: employeeIds[acc.email], correlationId: "seed" });
    const kitchenActor = { tenantId, branchId: hyd, userId: users["kitchen1@demo.onepos.app"].userId, userName: "Chef Suresh", employeeId: employeeIds["kitchen1@demo.onepos.app"], correlationId: "seed" };
    const prod = async (name: string, qty: number, opts: { notes?: string; extra?: string } = {}): Promise<OrderItemInput> => {
      const p = await get<any>(`SELECT id FROM products WHERE tenant_id = ? AND name = ?`, tenantId, name)!;
      const mods = opts.extra ? (await all<{ id: string }>(`SELECT id FROM product_modifiers WHERE product_id = ? AND name = ?`, p.id, opts.extra)).map((m) => m.id) : [];
      return { productId: p.id, quantity: qty, notes: opts.notes ?? null, modifierIds: mods };
    };
    // T01 - new order, waiting for the kitchen
    const o1 = (await createOrder(waiterActor(DEMO_ACCOUNTS[3]), {
      branchId: hyd, tableId: hydTables[0].id, orderType: "DINE_IN", guestCount: 2, clientUuid: "seed-live-order-1",
      items: [await prod("Chicken Biryani", 1, { extra: "Extra Raita", notes: "Less spicy" }), await prod("Paneer Tikka", 1), await prod("Butter Naan", 2), await prod("Sweet Lassi", 1)],
    })).order;
    // T04 - bill requested; main ticket accepted, desserts ready
    const o4 = (await createOrder(waiterActor(DEMO_ACCOUNTS[4]), {
      branchId: hyd, tableId: hydTables[3].id, orderType: "DINE_IN", guestCount: 3, clientUuid: "seed-live-order-2", customerId: customerIds[0],
      items: [await prod("Mutton Biryani", 1), await prod("Butter Chicken", 1), await prod("Garlic Naan", 2), await prod("Gulab Jamun (2 pcs)", 1)],
    })).order;
    for (const t of o4.tickets) {
      if (t.station_name === "Main Kitchen") await updateTicketStatus(kitchenActor, t.id, "ACCEPTED");
      if (t.station_name === "Desserts") { await updateTicketStatus(kitchenActor, t.id, "ACCEPTED"); await updateTicketStatus(kitchenActor, t.id, "PREPARING"); await updateTicketStatus(kitchenActor, t.id, "READY"); }
    }
    await requestBill(waiterActor(DEMO_ACCOUNTS[4]), o4.id);
    // T08 - in preparation, beverages ready
    const o8 = (await createOrder(waiterActor(DEMO_ACCOUNTS[5]), {
      branchId: hyd, tableId: hydTables[7].id, orderType: "DINE_IN", guestCount: 2, clientUuid: "seed-live-order-3",
      items: [await prod("Veg Dum Biryani", 2, { notes: "One less spicy" }), await prod("Masala Chai", 2)],
    })).order;
    for (const t of o8.tickets) {
      if (t.station_name === "Main Kitchen") { await updateTicketStatus(kitchenActor, t.id, "ACCEPTED"); await updateTicketStatus(kitchenActor, t.id, "PREPARING"); }
      if (t.station_name === "Beverages") { await updateTicketStatus(kitchenActor, t.id, "ACCEPTED"); await updateTicketStatus(kitchenActor, t.id, "PREPARING"); await updateTicketStatus(kitchenActor, t.id, "READY"); }
    }
    // Reservation for T12
    let reservedAt = new Date(`${today}T20:00:00+05:30`);
    if (reservedAt.getTime() < Date.now()) reservedAt = new Date(`${addDays(today, 1)}T20:00:00+05:30`);
    await run(`INSERT INTO reservations (id, tenant_id, branch_id, table_id, customer_name, phone, party_size, reserved_at, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, hydTables[11].id, "Deepak Malhotra", "9849055667", 4, reservedAt.toISOString(), "CONFIRMED", "Anniversary dinner - window table (sample)", ownerUserId, ts);

    // ---- Welcome notifications ----
    await run(`INSERT INTO notifications (id, tenant_id, branch_id, title, body, type, created_at) VALUES (?,?,?,?,?,?,?)`, uid(), tenantId, null, "KAROBIX demo data loaded", "This workspace contains sample data for Demo Restaurant. Explore the KAROBIX Go waiter app, kitchen board, billing counter and dashboard.", "info", ts);
    await run(`INSERT INTO notifications (id, tenant_id, branch_id, title, body, type, entity_type, entity_id, created_at) VALUES (?,?,?,?,?,?,?,?,?)`, uid(), tenantId, hyd, "Refund awaiting approval", "No refunds are pending. Cashiers can request refunds; managers and owners approve them here.", "info", null, null, ts);
    await logBusinessEvent(tenantId, hyd, "DEMO_SEEDED", "tenant", tenantId, { sample: true }, "seed");
    await logAudit({ tenantId, branchId: hyd, userId: ownerUserId, userName: "Demo Seed", eventType: "DEMO_DATA_SEEDED", entityType: "tenant", entityId: tenantId, metadata: { sample: true } });
    return tenantId;
  });
}

export async function ensureSeeded(): Promise<void> {
  await initSchema();
  await seedBase();
  if (demoEnabled()) await seedDemo();
  await seedPlatformSpecialist();
  await ensurePlatformOwner();
}

async function runSeedCli(): Promise<void> {
  await initSchema();
  if (process.argv.includes("--reset")) {
    await resetDatabase();
    console.log("All data cleared.");
  }
  await seedBase();
  if (demoEnabled()) {
    const created = await seedDemo();
    console.log(created ? `Demo data seeded (tenant ${created}).` : "Demo data already exists. Use --reset to recreate it.");
    console.log(`Demo accounts use password: ${DEMO_PASSWORD}`);
  } else {
    console.log("Base data seeded. Demo data skipped because DEMO_MODE is not enabled.");
  }
  await closeAndExit();
}

// Kept synchronous at module scope: Hostinger loads the server graph with require(), which
// rejects any module that uses top-level await.
if (import.meta.main) {
  runSeedCli().catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
}

async function closeAndExit() {
  try {
    await closeDb();
  } catch {}
  process.exit(0);
}
