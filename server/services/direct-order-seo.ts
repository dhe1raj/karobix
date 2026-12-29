import { all, get } from "../db";
import { featureFlag, getDirectSettings } from "./online-orders";

export interface DirectOrderPublicSeo {
  slug: string;
  name: string;
  description: string;
  phone: string | null;
  address: {
    streetAddress?: string;
    addressLocality?: string;
    addressRegion?: string;
    postalCode?: string;
  } | null;
  menuSections: Array<{ name: string; items: string[] }>;
}

/**
 * Published direct ordering pages are the only app-domain pages eligible for indexing.
 * A page is eligible only when the restaurant is active, direct ordering is enabled and the
 * platform flag allows it, and at least one active category has an available dish.
 */
export async function listPublishedDirectOrderSlugs(): Promise<string[]> {
  const flag = await featureFlag("DIRECT");
  if (!flag.enabled) return [];
  const rows = await all<any>(
    `SELECT t.slug FROM tenants t
       JOIN direct_ordering_settings s ON s.tenant_id = t.id
      WHERE t.status = 'active' AND t.slug != 'karobix-platform' AND s.enabled = 1
        AND EXISTS (
          SELECT 1 FROM products p JOIN categories c ON c.id = p.category_id
           WHERE p.tenant_id = t.id AND p.is_available = 1 AND c.is_active = 1
        )
      ORDER BY t.slug`,
  );
  return rows.map((row) => String(row.slug)).filter(Boolean);
}

export async function getDirectOrderPublicSeo(rawSlug: string): Promise<DirectOrderPublicSeo | null> {
  try {
    const flag = await featureFlag("DIRECT");
    if (!flag.enabled) return null;
    const slug = String(rawSlug ?? "").trim().toLowerCase();
    if (!slug || slug === "karobix-platform" || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
    const tenant = await get<any>(`SELECT id, name, slug FROM tenants WHERE slug = ? AND status = 'active'`, slug);
    if (!tenant) return null;
    const settings = await getDirectSettings(tenant.id);
    if (!settings.enabled) return null;
    const profile = await get<any>(
      `SELECT trade_name, legal_name, phone, address_line1, city, state, pincode FROM business_profiles WHERE tenant_id = ?`,
      tenant.id,
    );
    const categories = await all<any>(
      `SELECT id, name FROM categories WHERE tenant_id = ? AND is_active = 1 ORDER BY sort_order, name`,
      tenant.id,
    );
    const products = await all<any>(
      `SELECT id, name, category_id FROM products WHERE tenant_id = ? AND is_available = 1 ORDER BY sort_order, name`,
      tenant.id,
    );
    const menuSections = categories
      .map((category) => ({
        name: String(category.name),
        items: products.filter((p) => p.category_id === category.id).map((p) => String(p.name)).slice(0, 60),
      }))
      .filter((section) => section.items.length > 0)
      .slice(0, 30);
    if (!menuSections.length) return null;
    const name = String(profile?.trade_name || tenant.name || "").trim();
    if (!name) return null;
    const city = profile?.city ? String(profile.city).trim() : "";
    const addressParts = {
      ...(profile?.address_line1 ? { streetAddress: String(profile.address_line1).trim() } : {}),
      ...(city ? { addressLocality: city } : {}),
      ...(profile?.state ? { addressRegion: String(profile.state).trim() } : {}),
      ...(profile?.pincode ? { postalCode: String(profile.pincode).trim() } : {}),
    };
    return {
      slug: tenant.slug,
      name,
      description: `Order online from ${name}${city ? ` in ${city}` : ""}. Browse the menu, choose pickup or delivery and place an order directly with the restaurant.`,
      phone: profile?.phone ? String(profile.phone).trim() : null,
      address: Object.keys(addressParts).length ? addressParts : null,
      menuSections,
    };
  } catch {
    // A missing table or transient database error must never break the public page response.
    return null;
  }
}
