/**
 * KAROBIX brand configuration.
 * Change the brand name or legal entity at build time with VITE_BRAND_NAME and VITE_LEGAL_NAME.
 * Internal identifiers (database file, cookie, env names) stay unchanged for compatibility.
 */
const brandName = (import.meta.env.VITE_BRAND_NAME as string | undefined)?.trim() || "KAROBIX";
const legalName = (import.meta.env.VITE_LEGAL_NAME as string | undefined)?.trim() || "";

export const BRAND = {
  name: brandName,
  tagline: "Every Business. One Platform.",
  shortTagline: "A modern Indian business operating system for billing, payments, inventory, employees, customers, operations and analytics.",
  /** Legal entity and trademark details are configurable. No registration is claimed. */
  legalName,
  /** Product ecosystem names. */
  goName: `${brandName} Go`,
  dineName: `${brandName} Dine`,
  controlName: `${brandName} Control`,
  kitchenName: `${brandName} Kitchen`,
  insightsName: `${brandName} Insights`,
  retailName: `${brandName} Retail`,
  businessName: `${brandName} Business`,
  products: [
    { name: `${brandName} Go`, text: "Mobile waiter and employee app" },
    { name: `${brandName} Dine`, text: "Restaurant management" },
    { name: `${brandName} Control`, text: "Owner and cashier management" },
    { name: `${brandName} Kitchen`, text: "Kitchen display and KOT" },
    { name: `${brandName} Insights`, text: "Analytics and business intelligence" },
    { name: `${brandName} Retail`, text: "Retail platform (future)" },
    { name: `${brandName} Business`, text: "Universal business OS (future)" },
  ],
};

/** Short legal footer. Legal name stays configurable, so we never claim registration. */
export function legalFooter(): string {
  const year = new Date().getFullYear();
  if (legalName) return `© ${year} ${legalName}. ${brandName} is a product name.`;
  return `${brandName} is a product name. Set the legal company name in the environment (VITE_LEGAL_NAME).`;
}
