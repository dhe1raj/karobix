import type { ReactNode } from "react";

export function fmtDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function fmtDay(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtEventType(value?: string | null): string {
  return String(value ?? "").replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-b border-line py-2.5">
      <dt className="text-[12px] font-semibold text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-[13.5px] text-ink-800">{children}</dd>
    </div>
  );
}

export const SUPPORT_CATEGORY_OPTIONS: { id: string; label: string }[] = [
  { id: "ORDERS", label: "Orders & billing" },
  { id: "KITCHEN", label: "Kitchen / KOT" },
  { id: "PRINTER", label: "Printer & hardware" },
  { id: "MENU", label: "Menu" },
  { id: "INVENTORY", label: "Inventory & stock" },
  { id: "INTEGRATION", label: "Online integrations" },
  { id: "ACCOUNT", label: "Account & login" },
  { id: "BILLING", label: "Subscription & invoices" },
  { id: "ONBOARDING", label: "Onboarding & setup" },
  { id: "OTHER", label: "Something else" },
];

export const PLATFORM_ROLE_LABEL: Record<string, string> = {
  platform_owner: "Platform Owner",
  platform_admin: "Platform Administrator",
  sales: "Sales Team",
  onboarding_team: "Onboarding Team",
  support: "Customer Support",
};

export function roleLabel(role?: string | null): string {
  return PLATFORM_ROLE_LABEL[String(role ?? "")] ?? fmtEventType(role ?? "Platform staff");
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => { navigator.clipboard?.writeText(value).catch(() => {}); }}
      className="inline-flex h-8 items-center rounded-[6px] border border-line bg-white px-2.5 text-[12px] font-semibold text-ink-700 hover:bg-brand-50"
    >
      {label}
    </button>
  );
}

export function moneyRupees(paise?: number | null): string {
  const n = Number(paise ?? 0) / 100;
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
