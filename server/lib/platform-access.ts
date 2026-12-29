/**
 * KAROBIX platform staff roles and permissions.
 * Platform staff are KAROBIX employees. They never get tenant business roles and
 * restaurant users never get platform permissions.
 */

export const PLATFORM_PERMISSIONS: Record<string, string> = {
  "platform.customers": "View and manage KAROBIX restaurant customers and their accounts",
  "platform.leads": "Manage CRM leads, reminders, sales pipeline and conversion",
  "platform.onboarding": "Manage guided restaurant onboarding and activation",
  "platform.billing": "Manage plans, subscriptions, SaaS invoices and payments",
  "platform.support": "Manage customer support tickets and replies",
  "platform.integrations": "View online ordering channel readiness and integrations",
  "platform.reports": "View platform reports and business metrics",
  "platform.audit": "View platform audit logs",
  "platform.users": "Create and manage platform staff, roles and permissions",
  "platform.settings": "Change platform settings and feature flags",
};

const ALL_PLATFORM = ["platform.manage", ...Object.keys(PLATFORM_PERMISSIONS)];

export interface PlatformRoleDef {
  name: string;
  description: string;
  perms: string[];
}

export const PLATFORM_ROLES: Record<string, PlatformRoleDef> = {
  platform_owner: {
    name: "Platform Owner",
    description: "Global super administrator. Full access to every platform module, staff accounts and settings.",
    perms: ALL_PLATFORM,
  },
  platform_admin: {
    name: "Platform Administrator",
    description: "Runs customers, onboarding, billing, support and integrations. Cannot change platform staff or platform settings.",
    perms: ALL_PLATFORM.filter((p) => !["platform.users", "platform.settings"].includes(p)),
  },
  sales: {
    name: "Sales Team",
    description: "Works leads, follow-ups, the sales pipeline and customer overview.",
    perms: ["platform.manage", "platform.leads", "platform.customers", "platform.reports"],
  },
  onboarding_team: {
    name: "Onboarding Team",
    description: "Runs guided restaurant onboarding, provisioning and go-live.",
    perms: ["platform.manage", "platform.onboarding", "platform.customers", "platform.reports"],
  },
  support: {
    name: "Customer Support",
    description: "Answers customer support tickets and views customer accounts.",
    perms: ["platform.manage", "platform.support", "platform.customers"],
  },
};

export const PLATFORM_ROLE_KEYS = Object.keys(PLATFORM_ROLES);

/** Legacy platform administrators without a stored role keep full platform-owner access. */
export function normalizePlatformRole(role: string | null | undefined): string {
  return role && PLATFORM_ROLES[role] ? role : "platform_owner";
}

export function platformPermissionsForRole(role: string | null | undefined): string[] {
  return [...PLATFORM_ROLES[normalizePlatformRole(role)].perms];
}

export function platformRoleHas(role: string | null | undefined, permission: string): boolean {
  return platformPermissionsForRole(role).includes(permission);
}
