import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { all, get, run, tx } from "../db";
import { logAudit } from "../lib/audit";
import { fail, isEmail, now, uid } from "../lib/util";
import { cancelOrder, createOrder, getOrderDetail, type Actor, type OrderItemInput } from "./orders";
import { updateTicketStatus } from "./kitchen";
import type { PlatformActor } from "./provisioning";

export const CHANNELS = ["DIRECT", "SWIGGY", "ZOMATO", "ONDC"] as const;
export type ChannelCode = (typeof CHANNELS)[number];
export const ONLINE_ORDER_STATUSES = ["PENDING_ACCEPTANCE", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED", "FAILED"] as const;
export const ONLINE_PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"] as const;
export const ACCOUNT_CHANNELS = ["SWIGGY", "ZOMATO", "ONDC"] as const;

interface ChannelMeta {
  label: string;
  officialApi: boolean;
  envFlag: string;
  defaultEnabled: boolean;
  credentialsEnv: string[];
  webhookSecretEnv?: string;
  approvalNote: string;
  blocker: string;
}

export const CHANNEL_META: Record<ChannelCode, ChannelMeta> = {
  DIRECT: {
    label: "Direct restaurant ordering",
    officialApi: true,
    envFlag: "DIRECT_ORDERING_ENABLED",
    defaultEnabled: true,
    credentialsEnv: [],
    approvalNote: "Built into KAROBIX. Each restaurant gets its own ordering page.",
    blocker: "Direct ordering is turned off by the platform feature flag.",
  },
  SWIGGY: {
    label: "Swiggy",
    officialApi: true,
    envFlag: "SWIGGY_ENABLED",
    defaultEnabled: false,
    credentialsEnv: ["SWIGGY_CLIENT_ID", "SWIGGY_CLIENT_SECRET"],
    webhookSecretEnv: "SWIGGY_WEBHOOK_SECRET",
    approvalNote: "Requires a Swiggy partner agreement and official API credentials issued by Swiggy.",
    blocker: "Swiggy partner approval and official API credentials are required. Partner dashboards are never scraped or automated.",
  },
  ZOMATO: {
    label: "Zomato",
    officialApi: true,
    envFlag: "ZOMATO_ENABLED",
    defaultEnabled: false,
    credentialsEnv: ["ZOMATO_CLIENT_ID", "ZOMATO_CLIENT_SECRET"],
    webhookSecretEnv: "ZOMATO_WEBHOOK_SECRET",
    approvalNote: "Requires a Zomato partner agreement and official API credentials issued by Zomato.",
    blocker: "Zomato partner approval and official API credentials are required. Partner dashboards are never scraped or automated.",
  },
  ONDC: {
    label: "ONDC",
    officialApi: true,
    envFlag: "ONDC_ENABLED",
    defaultEnabled: false,
    credentialsEnv: ["ONDC_CLIENT_ID", "ONDC_CLIENT_SECRET"],
    webhookSecretEnv: "ONDC_WEBHOOK_SECRET",
    approvalNote: "Future integration. Requires ONDC network participant approval and registry credentials.",
    blocker: "ONDC is a future approved integration. It stays disabled until network participant approval and official credentials are in place.",
  },
};

/** Actor used on tenant-facing online-order routes. */
export interface OpsActor {
  userId: string;
  userName: string;
  correlationId?: string | null;
  ip?: string | null;
}

function isUniqueViolation(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /UNIQUE constraint|duplicate key|23505/i.test(msg);
}

function parseBool(v: unknown, fallback: boolean): boolean {
  if (v === undefined || v === null) return fallback;
  if (typeof v === "boolean") return v;
  return ["1", "true", "yes", "on"].includes(String(v).toLowerCase());
}

function parsePaise(v: unknown, field: string, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) fail(400, `${field} must be a whole number between ${min} and ${max} paise`, "VALIDATION");
  return n;
}

// ---------- Feature flags and readiness ----------

async function settingValue(key: string): Promise<unknown | undefined> {
  const row = await get<any>(`SELECT value_json FROM platform_settings WHERE key = ?`, key);
  if (!row) return undefined;
  try { return JSON.parse(row.value_json); } catch { return undefined; }
}

export async function featureFlag(channel: ChannelCode): Promise<{ enabled: boolean; source: "env" | "setting" | "default" }> {
  const meta = CHANNEL_META[channel];
  // A platform-owner setting overrides the deployment default, so the Settings screen can toggle
  // unfinished integrations without a redeploy. Environment flags act as the deployment default.
  const stored = await settingValue(`feature.${meta.envFlag}`);
  if (stored !== undefined) return { enabled: parseBool(stored, meta.defaultEnabled), source: "setting" };
  const envVal = process.env[meta.envFlag];
  if (envVal !== undefined && envVal !== "") return { enabled: parseBool(envVal, meta.defaultEnabled), source: "env" };
  return { enabled: meta.defaultEnabled, source: "default" };
}

export async function channelReadiness(channel: ChannelCode): Promise<{
  channel: ChannelCode;
  label: string;
  officialApi: boolean;
  approvalNote: string;
  featureEnabled: boolean;
  featureSource: string;
  credentialsConfigured: boolean;
  missingEnv: string[];
  webhookSecretConfigured: boolean;
  ready: boolean;
  blocker: string | null;
}> {
  const meta = CHANNEL_META[channel];
  const flag = await featureFlag(channel);
  const missingEnv = [...meta.credentialsEnv, ...(meta.webhookSecretEnv ? [meta.webhookSecretEnv] : [])].filter((k) => !(process.env[k] ?? "").trim());
  const credentialsConfigured = meta.credentialsEnv.every((k) => !!(process.env[k] ?? "").trim());
  const webhookSecretConfigured = meta.webhookSecretEnv ? !!(process.env[meta.webhookSecretEnv] ?? "").trim() : true;
  let blocker: string | null = null;
  if (channel === "DIRECT") {
    blocker = flag.enabled ? null : meta.blocker;
  } else if (!flag.enabled || !credentialsConfigured || !webhookSecretConfigured) {
    blocker = meta.blocker + (missingEnv.length && flag.enabled ? ` Missing server configuration: ${missingEnv.join(", ")}.` : "");
  }
  return {
    channel, label: meta.label, officialApi: meta.officialApi, approvalNote: meta.approvalNote,
    featureEnabled: flag.enabled, featureSource: flag.source, credentialsConfigured, missingEnv,
    webhookSecretConfigured, ready: !blocker, blocker,
  };
}

async function ensureChannelRows(tenantId: string): Promise<void> {
  const ts = now();
  for (const channel of CHANNELS) {
    const existing = await get<any>(`SELECT id FROM online_channels WHERE tenant_id = ? AND channel = ?`, tenantId, channel);
    if (!existing) {
      await run(`INSERT INTO online_channels (id, tenant_id, channel, status, created_at, updated_at) VALUES (?,?,?,?,?,?)`, uid(), tenantId, channel, "NOT_CONNECTED", ts, ts);
    }
  }
}

export async function getDirectSettings(tenantId: string): Promise<any> {
  const row = await get<any>(`SELECT * FROM direct_ordering_settings WHERE tenant_id = ?`, tenantId);
  return {
    enabled: !!row?.enabled,
    acceptOrders: row ? !!row.accept_orders : true,
    deliveryEnabled: row ? !!row.delivery_enabled : true,
    pickupEnabled: row ? !!row.pickup_enabled : true,
    deliveryFeePaise: row?.delivery_fee_paise ?? 0,
    minOrderPaise: row?.min_order_paise ?? 0,
    prepMinutes: row?.prep_minutes ?? 30,
  };
}

export async function listChannels(tenantId: string): Promise<any[]> {
  await ensureChannelRows(tenantId);
  const rows = await all<any>(`SELECT * FROM online_channels WHERE tenant_id = ?`, tenantId);
  const direct = await getDirectSettings(tenantId);
  const result = [];
  for (const channel of CHANNELS) {
    const row = rows.find((r) => r.channel === channel);
    const readiness = await channelReadiness(channel);
    let status = row?.status ?? "NOT_CONNECTED";
    if (channel === "DIRECT") {
      status = direct.enabled ? (readiness.featureEnabled ? "CONNECTED" : "PENDING_APPROVAL") : "NOT_CONNECTED";
      await run(`UPDATE online_channels SET status = ?, updated_at = ? WHERE tenant_id = ? AND channel = 'DIRECT' AND status != ?`, status, now(), tenantId, status);
    } else if (status === "CONNECTED" && (!readiness.ready || !row?.external_account_id)) {
      status = "PENDING_APPROVAL";
    }
    result.push({
      channel,
      label: readiness.label,
      status,
      externalAccountId: row?.external_account_id ?? null,
      connectedAt: row?.connected_at ?? null,
      officialApi: readiness.officialApi,
      approvalNote: readiness.approvalNote,
      featureEnabled: readiness.featureEnabled,
      featureSource: readiness.featureSource,
      credentialsConfigured: readiness.credentialsConfigured,
      credentialsMissing: readiness.missingEnv,
      ready: readiness.ready,
      blocker: status === "CONNECTED" ? null : readiness.blocker ?? (channel !== "DIRECT" && !row?.external_account_id ? "Enter the partner restaurant account ID to finish connecting." : null),
      directSettings: channel === "DIRECT" ? direct : undefined,
    });
  }
  return result;
}

// ---------- Channel configuration ----------

export async function updateDirectSettings(actor: OpsActor, tenantId: string, body: any): Promise<any[]> {
  const current = await getDirectSettings(tenantId);
  const next = {
    enabled: parseBool(body?.enabled, current.enabled),
    acceptOrders: parseBool(body?.acceptOrders, current.acceptOrders),
    deliveryEnabled: parseBool(body?.deliveryEnabled, current.deliveryEnabled),
    pickupEnabled: parseBool(body?.pickupEnabled, current.pickupEnabled),
    deliveryFeePaise: body?.deliveryFeePaise !== undefined ? parsePaise(body.deliveryFeePaise, "Delivery fee", 0, 100000) : current.deliveryFeePaise,
    minOrderPaise: body?.minOrderPaise !== undefined ? parsePaise(body.minOrderPaise, "Minimum order", 0, 1000000) : current.minOrderPaise,
    prepMinutes: body?.prepMinutes !== undefined ? Number(body.prepMinutes) : current.prepMinutes,
  };
  if (!Number.isInteger(next.prepMinutes) || next.prepMinutes < 5 || next.prepMinutes > 240) fail(400, "Preparation time must be between 5 and 240 minutes", "VALIDATION");
  if (!next.deliveryEnabled && !next.pickupEnabled) fail(400, "Enable delivery, pickup or both", "VALIDATION");
  const ts = now();
  const existing = await get<any>(`SELECT tenant_id FROM direct_ordering_settings WHERE tenant_id = ?`, tenantId);
  if (existing) {
    await run(
      `UPDATE direct_ordering_settings SET enabled = ?, accept_orders = ?, delivery_enabled = ?, pickup_enabled = ?, delivery_fee_paise = ?, min_order_paise = ?, prep_minutes = ?, updated_at = ? WHERE tenant_id = ?`,
      next.enabled ? 1 : 0, next.acceptOrders ? 1 : 0, next.deliveryEnabled ? 1 : 0, next.pickupEnabled ? 1 : 0,
      next.deliveryFeePaise, next.minOrderPaise, next.prepMinutes, ts, tenantId,
    );
  } else {
    await run(
      `INSERT INTO direct_ordering_settings (tenant_id, enabled, accept_orders, delivery_enabled, pickup_enabled, delivery_fee_paise, min_order_paise, prep_minutes, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      tenantId, next.enabled ? 1 : 0, next.acceptOrders ? 1 : 0, next.deliveryEnabled ? 1 : 0, next.pickupEnabled ? 1 : 0,
      next.deliveryFeePaise, next.minOrderPaise, next.prepMinutes, ts,
    );
  }
  const readiness = await channelReadiness("DIRECT");
  const status = next.enabled ? (readiness.ready ? "CONNECTED" : "PENDING_APPROVAL") : "NOT_CONNECTED";
  await ensureChannelRows(tenantId);
  await run(
    `UPDATE online_channels SET status = ?, connected_at = CASE WHEN ? = 'CONNECTED' AND connected_at IS NULL THEN ? ELSE connected_at END, updated_at = ? WHERE tenant_id = ? AND channel = 'DIRECT'`,
    status, status, ts, ts, tenantId,
  );
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_DIRECT_SETTINGS_UPDATED",
    entityType: "online_channel", entityId: null,
    metadata: { enabled: next.enabled, acceptOrders: next.acceptOrders, deliveryEnabled: next.deliveryEnabled, pickupEnabled: next.pickupEnabled, deliveryFeePaise: next.deliveryFeePaise, minOrderPaise: next.minOrderPaise },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return await listChannels(tenantId);
}

export async function updateChannel(actor: OpsActor, tenantId: string, channelRaw: string, body: any): Promise<any> {
  const channel = String(channelRaw ?? "").toUpperCase() as ChannelCode;
  if (!CHANNELS.includes(channel)) fail(400, "Unknown online channel", "VALIDATION");
  if (channel === "DIRECT") {
    const settings = await updateDirectSettings(actor, tenantId, body ?? {});
    return settings.find((c) => c.channel === "DIRECT");
  }
  await ensureChannelRows(tenantId);
  const row = await get<any>(`SELECT * FROM online_channels WHERE tenant_id = ? AND channel = ?`, tenantId, channel);
  const readiness = await channelReadiness(channel);
  let externalAccountId = row.external_account_id ?? null;
  if (body?.externalAccountId !== undefined) {
    const v = body.externalAccountId === null ? "" : String(body.externalAccountId).trim().slice(0, 100);
    if (v && !/^[A-Za-z0-9_.:-]+$/.test(v)) fail(400, "Partner account ID may only contain letters, numbers, dots, dashes, underscores and colons", "VALIDATION");
    externalAccountId = v || null;
  }
  const enabled = parseBool(body?.enabled, row.status === "CONNECTED" || row.status === "PENDING_APPROVAL");
  let status: string;
  if (!enabled) status = row.connected_at ? "DISABLED" : "NOT_CONNECTED";
  else status = readiness.ready && externalAccountId ? "CONNECTED" : "PENDING_APPROVAL";
  const ts = now();
  await run(
    `UPDATE online_channels SET status = ?, external_account_id = ?, connected_at = CASE WHEN ? = 'CONNECTED' AND connected_at IS NULL THEN ? ELSE connected_at END, updated_at = ? WHERE id = ?`,
    status, externalAccountId, status, ts, ts, row.id,
  );
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_CHANNEL_UPDATED",
    entityType: "online_channel", entityId: row.id,
    metadata: { channel, status, hasExternalAccountId: !!externalAccountId, featureEnabled: readiness.featureEnabled, credentialsConfigured: readiness.credentialsConfigured, blocker: status === "CONNECTED" ? undefined : readiness.blocker },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  const updated = await listChannels(tenantId);
  return updated.find((c) => c.channel === channel);
}

// ---------- Outlet and menu mapping ----------

export async function listOutletMappings(tenantId: string): Promise<any[]> {
  return await all<any>(
    `SELECT m.id, m.channel, m.external_outlet_id, m.branch_id, m.is_active, m.created_at, b.name AS branch_name, b.code AS branch_code, b.city AS branch_city
       FROM (SELECT om.*, oc.channel AS channel FROM online_outlet_mappings om JOIN online_channels oc ON oc.id = om.channel_id) m
       LEFT JOIN branches b ON b.id = m.branch_id
      WHERE m.tenant_id = ? ORDER BY m.channel, b.name`,
    tenantId,
  );
}

export async function upsertOutletMapping(actor: OpsActor, tenantId: string, channelRaw: string, body: any): Promise<any> {
  const channel = String(channelRaw ?? "").toUpperCase();
  if (!ACCOUNT_CHANNELS.includes(channel as any)) fail(400, "Outlet mapping is only needed for partner channels (Swiggy, Zomato, ONDC)", "VALIDATION");
  await ensureChannelRows(tenantId);
  const channelRow = await get<any>(`SELECT * FROM online_channels WHERE tenant_id = ? AND channel = ?`, tenantId, channel);
  const branchId = String(body?.branchId ?? "");
  const branch = await get<any>(`SELECT id, name FROM branches WHERE id = ? AND tenant_id = ?`, branchId, tenantId);
  if (!branch) fail(404, "Outlet not found", "NOT_FOUND");
  const externalOutletId = String(body?.externalOutletId ?? "").trim();
  if (!externalOutletId || externalOutletId.length > 100 || !/^[A-Za-z0-9_.:-]+$/.test(externalOutletId)) fail(400, "Enter a valid partner outlet ID", "VALIDATION");
  const clash = await get<any>(
    `SELECT m.id, b.name AS branch_name FROM online_outlet_mappings m JOIN branches b ON b.id = m.branch_id WHERE m.channel_id = ? AND m.external_outlet_id = ? AND m.branch_id != ?`,
    channelRow.id, externalOutletId, branchId,
  );
  if (clash) fail(409, `This partner outlet ID is already mapped to ${clash.branch_name}`, "MAPPING_CONFLICT");
  const existing = await get<any>(`SELECT id FROM online_outlet_mappings WHERE channel_id = ? AND branch_id = ?`, channelRow.id, branchId);
  const ts = now();
  if (existing) {
    await run(`UPDATE online_outlet_mappings SET external_outlet_id = ?, is_active = 1 WHERE id = ?`, externalOutletId, existing.id);
  } else {
    await run(`INSERT INTO online_outlet_mappings (id, tenant_id, channel_id, branch_id, external_outlet_id, is_active, created_at) VALUES (?,?,?,?,?,?,?)`,
      uid(), tenantId, channelRow.id, branchId, externalOutletId, 1, ts);
  }
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_OUTLET_MAPPED",
    entityType: "online_channel", entityId: channelRow.id, metadata: { channel, branchId, branchName: branch.name, externalOutletId },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  const row = await get<any>(
    `SELECT om.*, b.name AS branch_name, b.code AS branch_code FROM online_outlet_mappings om JOIN branches b ON b.id = om.branch_id WHERE om.channel_id = ? AND om.branch_id = ?`,
    channelRow.id, branchId,
  );
  return { ...row, channel };
}

export async function deleteOutletMapping(actor: OpsActor, tenantId: string, mappingId: string): Promise<void> {
  const row = await get<any>(`SELECT * FROM online_outlet_mappings WHERE id = ? AND tenant_id = ?`, mappingId, tenantId);
  if (!row) fail(404, "Outlet mapping not found", "NOT_FOUND");
  await run(`DELETE FROM online_outlet_mappings WHERE id = ?`, mappingId);
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_OUTLET_MAPPING_REMOVED",
    entityType: "online_channel", entityId: row.channel_id, metadata: { branchId: row.branch_id, externalOutletId: row.external_outlet_id },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
}

export async function listChannelMenu(tenantId: string, channelRaw: string): Promise<any> {
  const channel = String(channelRaw ?? "").toUpperCase() as ChannelCode;
  if (!CHANNELS.includes(channel)) fail(400, "Unknown online channel", "VALIDATION");
  await ensureChannelRows(tenantId);
  const channelRow = await get<any>(`SELECT * FROM online_channels WHERE tenant_id = ? AND channel = ?`, tenantId, channel);
  const products = await all<any>(
    `SELECT p.id, p.name, p.description, p.price_paise, p.is_veg, p.is_available, p.category_id, c.name AS category_name
       FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.tenant_id = ? ORDER BY c.sort_order, p.sort_order, p.name`,
    tenantId,
  );
  const variants = await all<any>(`SELECT v.* FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.tenant_id = ? ORDER BY v.name`, tenantId);
  const mappings = await all<any>(`SELECT * FROM online_menu_items WHERE channel_id = ? ORDER BY created_at`, channelRow.id);
  const mapByProduct = new Map<string, any[]>();
  for (const m of mappings) {
    if (!mapByProduct.has(m.product_id)) mapByProduct.set(m.product_id, []);
    mapByProduct.get(m.product_id)!.push(m);
  }
  return {
    channel,
    channelId: channelRow.id,
    products: products.map((p) => ({
      id: p.id, name: p.name, description: p.description, pricePaise: p.price_paise, isVeg: !!p.is_veg, isAvailable: !!p.is_available,
      categoryId: p.category_id, categoryName: p.category_name ?? "Uncategorised",
      variants: variants.filter((v) => v.product_id === p.id).map((v) => ({ id: v.id, name: v.name, pricePaise: v.price_paise, isAvailable: !!v.is_available })),
      mappings: (mapByProduct.get(p.id) ?? []).map((m) => ({
        id: m.id, variantId: m.variant_id, externalItemId: m.external_item_id, externalName: m.external_name,
        channelPricePaise: m.channel_price_paise, isAvailable: !!m.is_available, addons: JSON.parse(m.addons_json || "[]"),
      })),
    })),
  };
}

export async function upsertMenuMapping(actor: OpsActor, tenantId: string, channelRaw: string, body: any): Promise<any> {
  const channel = String(channelRaw ?? "").toUpperCase();
  if (!ACCOUNT_CHANNELS.includes(channel as any)) fail(400, "Menu mapping is only needed for partner channels (Swiggy, Zomato, ONDC). Direct ordering reads the KAROBIX menu.", "VALIDATION");
  await ensureChannelRows(tenantId);
  const channelRow = await get<any>(`SELECT * FROM online_channels WHERE tenant_id = ? AND channel = ?`, tenantId, channel);
  const productId = String(body?.productId ?? "");
  const product = await get<any>(`SELECT id, name FROM products WHERE id = ? AND tenant_id = ?`, productId, tenantId);
  if (!product) fail(404, "Menu item not found", "NOT_FOUND");
  let variantId: string | null = null;
  if (body?.variantId) {
    const variant = await get<any>(`SELECT id FROM product_variants WHERE id = ? AND product_id = ?`, String(body.variantId), productId);
    if (!variant) fail(400, "Variant does not belong to this menu item", "VALIDATION");
    variantId = variant.id;
  }
  const externalItemId = body?.externalItemId !== undefined && body?.externalItemId !== null && body?.externalItemId !== ""
    ? String(body.externalItemId).trim().slice(0, 100)
    : null;
  const externalName = body?.externalName ? String(body.externalName).trim().slice(0, 120) : null;
  let channelPricePaise: number | null = null;
  if (body?.channelPricePaise !== undefined && body?.channelPricePaise !== null && body?.channelPricePaise !== "") {
    channelPricePaise = parsePaise(body.channelPricePaise, "Channel price", 0, 10_000_000);
  }
  const isAvailable = parseBool(body?.isAvailable, true);
  const ts = now();
  const existing = variantId
    ? await get<any>(`SELECT id FROM online_menu_items WHERE channel_id = ? AND product_id = ? AND variant_id = ?`, channelRow.id, productId, variantId)
    : await get<any>(`SELECT id FROM online_menu_items WHERE channel_id = ? AND product_id = ? AND variant_id IS NULL`, channelRow.id, productId);
  if (externalItemId) {
    const clash = await get<any>(`SELECT id, product_id, variant_id FROM online_menu_items WHERE channel_id = ? AND external_item_id = ? AND id != ?`, channelRow.id, externalItemId, existing?.id ?? "");
    if (clash) fail(409, "This partner item ID is already mapped to another menu item", "MAPPING_CONFLICT");
  }
  if (existing) {
    await run(
      `UPDATE online_menu_items SET external_item_id = ?, external_name = ?, channel_price_paise = ?, is_available = ?, updated_at = ? WHERE id = ?`,
      externalItemId, externalName, channelPricePaise, isAvailable ? 1 : 0, ts, existing.id,
    );
  } else {
    await run(
      `INSERT INTO online_menu_items (id, tenant_id, channel_id, product_id, variant_id, external_item_id, external_name, channel_price_paise, is_available, addons_json, updated_at, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      uid(), tenantId, channelRow.id, productId, variantId, externalItemId, externalName, channelPricePaise, isAvailable ? 1 : 0, "[]", ts, ts,
    );
  }
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_MENU_MAPPED",
    entityType: "online_channel", entityId: channelRow.id,
    metadata: { channel, productId, variantId, hasExternalItemId: !!externalItemId, channelPricePaise, isAvailable },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return (await listChannelMenu(tenantId, channel)).products.find((p: any) => p.id === productId);
}

export async function deleteMenuMapping(actor: OpsActor, tenantId: string, mappingId: string): Promise<void> {
  const row = await get<any>(`SELECT * FROM online_menu_items WHERE id = ? AND tenant_id = ?`, mappingId, tenantId);
  if (!row) fail(404, "Menu mapping not found", "NOT_FOUND");
  await run(`DELETE FROM online_menu_items WHERE id = ?`, mappingId);
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_MENU_MAPPING_REMOVED",
    entityType: "online_channel", entityId: row.channel_id, metadata: { productId: row.product_id, variantId: row.variant_id },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
}

export async function setMappingAvailability(actor: OpsActor, tenantId: string, mappingId: string, isAvailable: boolean): Promise<any> {
  const row = await get<any>(`SELECT * FROM online_menu_items WHERE id = ? AND tenant_id = ?`, mappingId, tenantId);
  if (!row) fail(404, "Menu mapping not found", "NOT_FOUND");
  await run(`UPDATE online_menu_items SET is_available = ?, updated_at = ? WHERE id = ?`, isAvailable ? 1 : 0, now(), mappingId);
  await logAudit({
    tenantId, userId: actor.userId, userName: actor.userName, eventType: "ONLINE_ITEM_AVAILABILITY_CHANGED",
    entityType: "online_menu_item", entityId: mappingId, metadata: { productId: row.product_id, isAvailable },
    ip: actor.ip ?? null, correlationId: actor.correlationId ?? null,
  });
  return await get<any>(`SELECT * FROM online_menu_items WHERE id = ?`, mappingId);
}

// ---------- Restaurant end-customer upsert (tenant-owned end customers stay in the tenant) ----------

async function customerForOnlineOrder(tenantId: string, name: string, phone: string, email: string | null): Promise<string> {
  const existing = await get<any>(`SELECT id FROM customers WHERE tenant_id = ? AND phone = ?`, tenantId, phone);
  if (existing) return existing.id;
  const id = uid();
  await run(`INSERT INTO customers (id, tenant_id, name, phone, email, notes, created_at) VALUES (?,?,?,?,?,?,?)`,
    id, tenantId, name.slice(0, 100), phone, email, "Added from an online order", now());
  return id;
}

function buildItemsSnapshot(order: any): any[] {
  return (order?.items ?? []).map((i: any) => ({
    id: i.id, productName: i.product_name, variantName: i.variant_name, quantity: i.quantity,
    unitPricePaise: i.unit_price_paise, modifiers: i.modifiers ?? [], notes: i.notes ?? null, lineTotalPaise: i.line_total_paise,
  }));
}

async function insertOnlineOrderRow(input: {
  tenantId: string; branchId: string; channel: ChannelCode; externalOrderId: string;
  order: any; publicToken?: string | null; paymentStatus: string; paymentMethod: string | null;
  orderType: string; customerName: string | null; customerPhone: string | null; deliveryAddress: string | null; instructions: string | null;
  deliveryFeePaise: number; discountPaise: number; subtotalPaise: number; taxPaise: number; totalPaise: number;
}): Promise<any> {
  const id = uid();
  const ts = now();
  const tickets = await all<any>(`SELECT status FROM kitchen_tickets WHERE order_id = ? AND ticket_type != 'MODIFICATION' AND status != 'CANCELLED'`, input.order.id);
  const kotStatus = tickets.length ? tickets[0].status : "NEW";
  await run(
    `INSERT INTO online_orders (id, tenant_id, branch_id, channel, external_order_id, order_id, order_number, public_token, status, payment_status, payment_method, kot_status,
        order_type, customer_name, customer_phone, delivery_address, customer_instructions, items_json, subtotal_paise, tax_paise, delivery_fee_paise, discount_paise, total_paise,
        created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, input.tenantId, input.branchId, input.channel, input.externalOrderId, input.order.id, input.order.order_number, input.publicToken ?? null,
    "PENDING_ACCEPTANCE", input.paymentStatus, input.paymentMethod, kotStatus, input.orderType, input.customerName, input.customerPhone,
    input.deliveryAddress, input.instructions, JSON.stringify(buildItemsSnapshot(input.order)), input.subtotalPaise, input.taxPaise,
    input.deliveryFeePaise, input.discountPaise, input.totalPaise, ts, ts,
  );
  return await get<any>(`SELECT * FROM online_orders WHERE id = ?`, id);
}

// ---------- Direct online ordering (public) ----------

async function directTenantForSlug(slug: string): Promise<any> {
  const tenant = await get<any>(`SELECT id, name, slug, status FROM tenants WHERE slug = ? AND slug != 'karobix-platform'`, String(slug ?? "").toLowerCase());
  if (!tenant) fail(404, "Restaurant not found", "NOT_FOUND");
  if (tenant.status !== "active") fail(404, "Online ordering is not available for this restaurant yet", "ORDERING_UNAVAILABLE");
  const settings = await getDirectSettings(tenant.id);
  const flag = await featureFlag("DIRECT");
  if (!settings.enabled || !flag.enabled) fail(404, "Online ordering is not available for this restaurant yet", "ORDERING_UNAVAILABLE");
  return { tenant, settings };
}

export async function getDirectMenu(slug: string): Promise<any> {
  const { tenant, settings } = await directTenantForSlug(slug);
  const profile = await get<any>(`SELECT trade_name, legal_name, phone, address_line1, city, state, pincode, payment_methods_json, currency_symbol FROM business_profiles WHERE tenant_id = ?`, tenant.id);
  const branches = await all<any>(`SELECT id, name, city FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at`, tenant.id);
  await ensureChannelRows(tenant.id);
  const channelRow = await get<any>(`SELECT id FROM online_channels WHERE tenant_id = ? AND channel = 'DIRECT'`, tenant.id);
  const mappings = await all<any>(`SELECT * FROM online_menu_items WHERE channel_id = ? AND variant_id IS NULL`, channelRow.id);
  const mappingByProduct = new Map(mappings.map((m) => [m.product_id, m]));
  const categories = await all<any>(`SELECT id, name FROM categories WHERE tenant_id = ? AND is_active = 1 ORDER BY sort_order, name`, tenant.id);
  const products = await all<any>(`SELECT * FROM products WHERE tenant_id = ? AND is_available = 1 ORDER BY sort_order, name`, tenant.id);
  const variants = await all<any>(`SELECT v.* FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.tenant_id = ? ORDER BY v.is_default DESC, v.name`, tenant.id);
  const modifiers = await all<any>(`SELECT m.* FROM product_modifiers m JOIN products p ON p.id = m.product_id WHERE p.tenant_id = ? ORDER BY m.sort_order, m.name`, tenant.id);
  let payments: string[] = [];
  try { payments = JSON.parse(profile?.payment_methods_json || "[]"); } catch {}
  const payMethods = ["COD", ...(payments.includes("UPI") ? ["UPI"] : [])];

  const menu = categories.map((cat) => ({
    id: cat.id, name: cat.name,
    items: products.filter((p) => p.category_id === cat.id).map((p) => {
      const mapping = mappingByProduct.get(p.id);
      if (mapping && !mapping.is_available) return null;
      const price = mapping?.channel_price_paise ?? p.price_paise;
      return {
        id: p.id, name: p.name, description: p.description, pricePaise: price, isVeg: !!p.is_veg,
        variants: variants.filter((v) => v.product_id === p.id && v.is_available).map((v) => ({ id: v.id, name: v.name, pricePaise: v.price_paise })),
        modifiers: modifiers.filter((m) => m.product_id === p.id).map((m) => ({ id: m.id, name: m.name, pricePaise: m.price_paise })),
      };
    }).filter(Boolean),
  })).filter((c) => c.items.length > 0);

  return {
    restaurant: {
      name: profile?.trade_name || tenant.name, slug: tenant.slug, phone: profile?.phone ?? null,
      address: [profile?.address_line1, profile?.city, profile?.pincode].filter(Boolean).join(", ") || null,
      city: profile?.city ?? null, state: profile?.state ?? null, currencySymbol: profile?.currency_symbol ?? "₹",
    },
    ordering: {
      deliveryEnabled: settings.deliveryEnabled, pickupEnabled: settings.pickupEnabled, acceptOrders: settings.acceptOrders,
      deliveryFeePaise: settings.deliveryFeePaise, minOrderPaise: settings.minOrderPaise, prepMinutes: settings.prepMinutes,
      paymentMethods: payMethods, onlinePaymentAvailable: false,
      paymentNote: "Pay on delivery or pickup. Online card payment is not enabled for this restaurant.",
    },
    branches: branches.map((b) => ({ id: b.id, name: b.name, city: b.city })),
    menu,
  };
}

export async function placeDirectOrder(slug: string, body: any, ip: string | null): Promise<any> {
  const { tenant, settings } = await directTenantForSlug(slug);
  if (!settings.acceptOrders) fail(409, "This restaurant is not accepting online orders right now. Please try again later.", "ORDERING_PAUSED");
  const b = body && typeof body === "object" ? body : {};
  const rawItems = Array.isArray(b.items) ? b.items : [];
  if (rawItems.length < 1 || rawItems.length > 50) fail(400, "Add at least one item to your order", "VALIDATION");
  const fulfilment = String(b.fulfilment ?? "").trim().toUpperCase();
  if (!["DELIVERY", "PICKUP"].includes(fulfilment)) fail(400, "Choose delivery or pickup", "VALIDATION");
  if (fulfilment === "DELIVERY" && !settings.deliveryEnabled) fail(400, "Delivery is not available for this restaurant", "VALIDATION");
  if (fulfilment === "PICKUP" && !settings.pickupEnabled) fail(400, "Pickup is not available for this restaurant", "VALIDATION");

  const customer = b.customer && typeof b.customer === "object" ? b.customer : b;
  const name = String(customer.name ?? "").trim();
  if (name.length < 2 || name.length > 80) fail(400, "Enter your name", "VALIDATION");
  const phone = String(customer.phone ?? "").trim();
  const digits = phone.replace(/\D/g, "");
  if (!/^[0-9+\-\s()]+$/.test(phone) || digits.length < 7 || digits.length > 15) fail(400, "Enter a valid phone number", "VALIDATION");
  const emailRaw = customer.email ? String(customer.email).trim().toLowerCase() : null;
  if (emailRaw && !isEmail(emailRaw)) fail(400, "Enter a valid email address", "VALIDATION");
  const address = String(customer.address ?? "").trim();
  if (fulfilment === "DELIVERY" && (address.length < 5 || address.length > 400)) fail(400, "Enter the full delivery address", "VALIDATION");
  const instructions = customer.instructions ? String(customer.instructions).trim().slice(0, 300) : null;
  const paymentMethod = String(b.paymentMethod ?? "COD").trim().toUpperCase();
  const profilePaymentMethods = (await get<any>(`SELECT payment_methods_json FROM business_profiles WHERE tenant_id = ?`, tenant.id))?.payment_methods_json ?? "";
  const payMethods = ["COD", ...(profilePaymentMethods.includes('"UPI"') ? ["UPI"] : [])];
  if (!payMethods.includes(paymentMethod)) fail(400, "Select an available payment method", "VALIDATION");

  const branches = await all<any>(`SELECT id, name FROM branches WHERE tenant_id = ? AND is_active = 1 ORDER BY created_at`, tenant.id);
  const branch = b.branchId ? branches.find((x) => x.id === String(b.branchId)) : branches[0];
  if (!branch) fail(400, "Select a valid restaurant outlet", "VALIDATION");

  let idempotencyKey: string | null = null;
  if (b.idempotencyKey !== undefined && b.idempotencyKey !== null && b.idempotencyKey !== "") {
    const k = String(b.idempotencyKey).trim();
    if (!/^[A-Za-z0-9_.:-]{8,80}$/.test(k)) fail(400, "Invalid idempotency key", "VALIDATION");
    idempotencyKey = k;
  }
  const externalOrderId = idempotencyKey ? `direct-${idempotencyKey}` : `direct-${randomBytes(12).toString("hex")}`;
  const duplicate = await get<any>(`SELECT * FROM online_orders WHERE tenant_id = ? AND channel = 'DIRECT' AND external_order_id = ?`, tenant.id, externalOrderId);
  if (duplicate) {
    if (duplicate.customer_phone !== phone) fail(409, "This order reference was already used", "IDEMPOTENCY_CONFLICT");
    return { ok: true, duplicate: true, reference: duplicate.order_number, onlineOrderId: duplicate.id, publicToken: duplicate.public_token, status: duplicate.status };
  }

  await ensureChannelRows(tenant.id);
  const channelRow = await get<any>(`SELECT id FROM online_channels WHERE tenant_id = ? AND channel = 'DIRECT'`, tenant.id);
  const mappings = await all<any>(`SELECT * FROM online_menu_items WHERE channel_id = ? AND variant_id IS NULL`, channelRow.id);
  const mappingByProduct = new Map(mappings.map((m) => [m.product_id, m]));

  // Resolve and price items from server-side data only. Prices are never taken from the request.
  const items: OrderItemInput[] = [];
  let estimatedSubtotal = 0;
  for (const raw of rawItems) {
    const productId = String(raw?.productId ?? "");
    const product = await get<any>(`SELECT * FROM products WHERE id = ? AND tenant_id = ?`, productId, tenant.id);
    if (!product) fail(404, "A menu item in your cart is no longer available", "PRODUCT_NOT_FOUND");
    if (!product.is_available) fail(409, `${product.name} is currently unavailable`, "PRODUCT_UNAVAILABLE");
    if (product.branch_id && product.branch_id !== branch.id) fail(409, `${product.name} is not available at this outlet`, "PRODUCT_UNAVAILABLE");
    const mapping = mappingByProduct.get(product.id);
    if (mapping && !mapping.is_available) fail(409, `${product.name} is currently unavailable`, "PRODUCT_UNAVAILABLE");
    const quantity = Number(raw?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 30) fail(400, `Invalid quantity for ${product.name}`, "VALIDATION");
    let unit = product.price_paise;
    let variantId: string | null = null;
    if (raw?.variantId) {
      const variant = await get<any>(`SELECT * FROM product_variants WHERE id = ? AND product_id = ? AND is_available = 1`, String(raw.variantId), product.id);
      if (!variant) fail(400, `Select an available option for ${product.name}`, "VALIDATION");
      variantId = variant.id;
      unit = variant.price_paise;
    } else if (mapping?.channel_price_paise !== null && mapping?.channel_price_paise !== undefined) {
      unit = mapping.channel_price_paise;
    }
    const modifierIds: string[] = Array.isArray(raw?.modifierIds) ? [...new Set<string>(raw.modifierIds.map((x: unknown) => String(x)))].slice(0, 10) : [];
    let modTotal = 0;
    for (const mid of modifierIds) {
      const mod = await get<any>(`SELECT id, price_paise FROM product_modifiers WHERE id = ? AND product_id = ?`, mid, product.id);
      if (!mod) fail(400, `Invalid add-on for ${product.name}`, "VALIDATION");
      modTotal += mod.price_paise;
    }
    estimatedSubtotal += (unit + modTotal) * quantity;
    items.push({
      productId: product.id, variantId, quantity, modifierIds,
      notes: raw?.notes ? String(raw.notes).trim().slice(0, 200) : null,
      overrideUnitPricePaise: !variantId && mapping?.channel_price_paise !== null && mapping?.channel_price_paise !== undefined ? Number(mapping.channel_price_paise) : undefined,
    });
  }
  if (settings.minOrderPaise > 0 && estimatedSubtotal < settings.minOrderPaise) {
    fail(400, `Minimum order value is ₹${(settings.minOrderPaise / 100).toFixed(0)}. Add more items to continue.`, "MIN_ORDER");
  }

  const customerId = await customerForOnlineOrder(tenant.id, name, phone, emailRaw);
  const actor: Actor = { tenantId: tenant.id, branchId: branch.id, userId: "online:DIRECT", userName: "Direct online order", employeeId: null };
  const customerNote = [instructions, fulfilment === "DELIVERY" ? `Deliver to: ${address}` : "Pickup at outlet", `Phone: ${phone}`].filter(Boolean).join(" | ").slice(0, 400);
  let created;
  try {
    created = await createOrder(actor, {
      branchId: branch.id,
      orderType: fulfilment === "DELIVERY" ? "DELIVERY" : "TAKEAWAY",
      customerId,
      notes: customerNote,
      items,
      clientUuid: `online:DIRECT:${externalOrderId}`,
      source: "ONLINE_DIRECT",
    });
  } catch (e: any) {
    if (e?.code === "SERVICE_MODE_DISABLED") fail(409, "This restaurant is not accepting online orders right now.", "ORDERING_UNAVAILABLE");
    throw e;
  }
  const deliveryFee = fulfilment === "DELIVERY" ? settings.deliveryFeePaise : 0;
  const subtotal = created.order.subtotal_paise ?? 0;
  const tax = created.order.tax_paise ?? 0;
  const publicToken = randomBytes(24).toString("hex");
  const row = await insertOnlineOrderRow({
    tenantId: tenant.id, branchId: branch.id, channel: "DIRECT", externalOrderId, order: created.order,
    publicToken, paymentStatus: "PENDING", paymentMethod, orderType: fulfilment,
    customerName: name, customerPhone: phone, deliveryAddress: fulfilment === "DELIVERY" ? address : null, instructions,
    deliveryFeePaise: deliveryFee, discountPaise: 0, subtotalPaise: subtotal, taxPaise: tax, totalPaise: (created.order.total_paise ?? 0) + deliveryFee,
  });
  await logAudit({
    tenantId: tenant.id, branchId: branch.id, userId: null, userName: name, eventType: "ONLINE_ORDER_RECEIVED",
    entityType: "online_order", entityId: row.id,
    metadata: { channel: "DIRECT", reference: row.order_number, totalPaise: row.total_paise, items: items.length, fulfilment },
    ip, correlationId: null,
  });
  return {
    ok: true, duplicate: false, reference: row.order_number, onlineOrderId: row.id, publicToken,
    status: row.status, estimatedMinutes: settings.prepMinutes,
    totals: { subtotalPaise: subtotal, taxPaise: tax, deliveryFeePaise: deliveryFee, totalPaise: row.total_paise },
  };
}

export async function trackDirectOrder(slug: string, token: string): Promise<any> {
  const tenant = await get<any>(`SELECT id, name FROM tenants WHERE slug = ? AND slug != 'karobix-platform'`, String(slug ?? "").toLowerCase());
  if (!tenant) fail(404, "Order not found", "NOT_FOUND");
  const row = await get<any>(`SELECT * FROM online_orders WHERE tenant_id = ? AND channel = 'DIRECT' AND public_token = ?`, tenant.id, String(token ?? ""));
  if (!row) fail(404, "Order not found. Check your tracking link.", "NOT_FOUND");
  const settings = await getDirectSettings(tenant.id);
  const timeline = [
    { status: "PENDING_ACCEPTANCE", label: "Order placed", at: row.created_at },
    row.accepted_at ? { status: "ACCEPTED", label: "Accepted by restaurant", at: row.accepted_at } : null,
    row.status === "PREPARING" ? { status: "PREPARING", label: "Preparing", at: row.updated_at } : null,
    row.ready_at ? { status: "READY", label: row.order_type === "DELIVERY" ? "Ready for delivery" : "Ready for pickup", at: row.ready_at } : null,
    row.completed_at ? { status: "COMPLETED", label: "Completed", at: row.completed_at } : null,
    row.cancelled_at ? { status: "CANCELLED", label: "Cancelled", at: row.cancelled_at } : null,
  ].filter(Boolean);
  // Avoid duplicate PREPARING entries if the order already moved past preparing.
  const deduped = timeline.filter((t, i, arr) => arr.findIndex((x: any) => x!.status === t!.status) === i);
  return {
    restaurant: { name: tenant.name, slug: tenant.slug },
    order: {
      reference: row.order_number, status: row.status, paymentStatus: row.payment_status, paymentMethod: row.payment_method,
      orderType: row.order_type, prepMinutes: settings.prepMinutes,
      items: JSON.parse(row.items_json || "[]"),
      totals: { subtotalPaise: row.subtotal_paise, taxPaise: row.tax_paise, deliveryFeePaise: row.delivery_fee_paise, totalPaise: row.total_paise },
      timeline: deduped, cancelReason: row.cancel_reason ?? null,
    },
  };
}

// ---------- Partner channel ingestion (official API/webhook boundary) ----------

export async function ingestOnlineOrder(input: {
  tenantId: string;
  channel: Exclude<ChannelCode, "DIRECT">;
  externalOrderId: string;
  branchId: string;
  orderType: string;
  customer: { name?: string | null; phone?: string | null; address?: string | null; instructions?: string | null };
  items: { productId?: string; variantId?: string | null; externalItemId?: string; quantity: number; notes?: string | null }[];
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  channelTotals?: { subtotalPaise?: number; taxPaise?: number; deliveryFeePaise?: number; discountPaise?: number; totalPaise?: number } | null;
}): Promise<{ duplicate: boolean; order: any }> {
  const meta = CHANNEL_META[input.channel];
  if (!meta) fail(400, "Unknown online channel", "VALIDATION");
  const channelRow = await get<any>(`SELECT * FROM online_channels WHERE tenant_id = ? AND channel = ?`, input.tenantId, input.channel);
  const readiness = await channelReadiness(input.channel);
  if (!channelRow || channelRow.status !== "CONNECTED" || !readiness.ready) {
    fail(409, `${meta.label} is not connected for this restaurant`, "CHANNEL_NOT_CONNECTED", { blocker: readiness.blocker });
  }
  const existing = await get<any>(`SELECT * FROM online_orders WHERE tenant_id = ? AND channel = ? AND external_order_id = ?`, input.tenantId, input.channel, input.externalOrderId);
  if (existing) return { duplicate: true, order: existing };
  const branch = await get<any>(`SELECT id, name FROM branches WHERE id = ? AND tenant_id = ? AND is_active = 1`, input.branchId, input.tenantId);
  if (!branch) fail(404, "Outlet not found", "NOT_FOUND");
  if (!Array.isArray(input.items) || !input.items.length) fail(400, "The channel order has no items", "VALIDATION");

  const mappings = await all<any>(`SELECT * FROM online_menu_items WHERE channel_id = ? AND is_available = 1`, channelRow.id);
  const orderItems: OrderItemInput[] = [];
  for (const raw of input.items) {
    const quantity = Number(raw.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) fail(400, "Invalid item quantity in channel order", "VALIDATION");
    let mapping: any = null;
    let productId = raw.productId ? String(raw.productId) : "";
    if (!productId) {
      mapping = mappings.find((m) => m.external_item_id && m.external_item_id === String(raw.externalItemId ?? ""));
      if (!mapping) {
        fail(409, `Menu item ${raw.externalItemId ?? "(unknown)"} is not mapped for ${meta.label}`, "UNMAPPED_ITEM", { externalItemId: raw.externalItemId ?? null });
      }
      productId = mapping.product_id;
    } else {
      mapping = mappings.find((m) => m.product_id === productId && ((m.variant_id ?? null) === (raw.variantId ?? null))) ?? null;
    }
    const mappedForProduct = mappings.some((m) => m.product_id === productId);
    if (mappedForProduct && !mapping) fail(409, "A menu item is marked unavailable for this channel", "ITEM_UNAVAILABLE", { productId });
    orderItems.push({
      productId,
      variantId: raw.variantId ?? mapping?.variant_id ?? null,
      quantity,
      notes: raw.notes ? String(raw.notes).slice(0, 200) : null,
      overrideUnitPricePaise: mapping?.channel_price_paise !== null && mapping?.channel_price_paise !== undefined ? Number(mapping.channel_price_paise) : undefined,
    });
  }

  const customerName = String(input.customer?.name ?? `${meta.label} customer`).trim().slice(0, 100) || `${meta.label} customer`;
  const rawPhone = String(input.customer?.phone ?? "").trim();
  const phone = rawPhone.replace(/[^0-9+]/g, "").slice(0, 20) || `channel-${input.channel.toLowerCase()}-${input.externalOrderId.slice(0, 24)}`;
  const customerId = await customerForOnlineOrder(input.tenantId, customerName, phone, null);
  const orderType = ["DELIVERY", "TAKEAWAY", "PICKUP"].includes(String(input.orderType ?? "").toUpperCase()) ? String(input.orderType).toUpperCase() : "DELIVERY";
  const posOrderType = orderType === "DELIVERY" ? "DELIVERY" : "TAKEAWAY";
  const actor: Actor = { tenantId: input.tenantId, branchId: branch.id, userId: `online:${input.channel}`, userName: `Online · ${meta.label}`, employeeId: null };
  const note = [input.customer?.instructions, orderType === "DELIVERY" && input.customer?.address ? `Deliver to: ${input.customer.address}` : "Pickup at outlet", phone]
    .filter(Boolean).join(" | ").slice(0, 400);
  const created = await createOrder(actor, {
    branchId: branch.id, orderType: posOrderType as any, customerId, notes: note, items: orderItems,
    clientUuid: `online:${input.channel}:${input.externalOrderId}`, source: `ONLINE_${input.channel}`,
  });
  const totals = input.channelTotals ?? {};
  const subtotal = Number.isFinite(Number(totals.subtotalPaise)) && totals.subtotalPaise !== undefined ? Number(totals.subtotalPaise) : created.order.subtotal_paise ?? 0;
  const tax = Number.isFinite(Number(totals.taxPaise)) && totals.taxPaise !== undefined ? Number(totals.taxPaise) : created.order.tax_paise ?? 0;
  const deliveryFee = Number.isFinite(Number(totals.deliveryFeePaise)) && totals.deliveryFeePaise !== undefined ? Number(totals.deliveryFeePaise) : 0;
  const discount = Number.isFinite(Number(totals.discountPaise)) && totals.discountPaise !== undefined ? Number(totals.discountPaise) : 0;
  const total = Number.isFinite(Number(totals.totalPaise)) && totals.totalPaise !== undefined ? Number(totals.totalPaise) : (created.order.total_paise ?? 0) + deliveryFee;
  const paymentStatus = ["PAID", "PENDING", "FAILED", "REFUNDED"].includes(String(input.paymentStatus ?? "").toUpperCase()) ? String(input.paymentStatus).toUpperCase() : "PENDING";
  const row = await insertOnlineOrderRow({
    tenantId: input.tenantId, branchId: branch.id, channel: input.channel, externalOrderId: input.externalOrderId,
    order: created.order, publicToken: null, paymentStatus, paymentMethod: input.paymentMethod ? String(input.paymentMethod).slice(0, 20).toUpperCase() : null,
    orderType, customerName, customerPhone: rawPhone || null, deliveryAddress: input.customer?.address ? String(input.customer.address).slice(0, 400) : null,
    instructions: input.customer?.instructions ? String(input.customer.instructions).slice(0, 300) : null,
    deliveryFeePaise: deliveryFee, discountPaise: discount, subtotalPaise: subtotal, taxPaise: tax, totalPaise: total,
  });
  await logAudit({
    tenantId: input.tenantId, branchId: branch.id, userId: null, userName: `Online · ${meta.label}`, eventType: "ONLINE_ORDER_RECEIVED",
    entityType: "online_order", entityId: row.id,
    metadata: { channel: input.channel, externalOrderId: input.externalOrderId, reference: row.order_number, totalPaise: total, items: orderItems.length },
    correlationId: null,
  });
  return { duplicate: false, order: row };
}

// ---------- Unified Online Orders dashboard (restaurant app) ----------

export async function listOnlineOrders(tenantId: string, filters: { branchId?: string | null; channel?: string | null; status?: string | null; q?: string | null; from?: string | null; to?: string | null; limit?: number; offset?: number }): Promise<any> {
  const baseWhere = ["oo.tenant_id = ?"];
  const baseParams: any[] = [tenantId];
  if (filters.branchId) { baseWhere.push("oo.branch_id = ?"); baseParams.push(filters.branchId); }
  if (filters.channel) {
    const ch = String(filters.channel).toUpperCase();
    if (!CHANNELS.includes(ch as ChannelCode)) fail(400, "Invalid channel filter", "VALIDATION");
    baseWhere.push("oo.channel = ?"); baseParams.push(ch);
  }
  const countRows = await all<any>(`SELECT oo.status, COUNT(*) AS c FROM online_orders oo WHERE ${baseWhere.join(" AND ")} GROUP BY oo.status`, ...baseParams);
  const counts: Record<string, number> = Object.fromEntries(ONLINE_ORDER_STATUSES.map((s) => [s, 0]));
  for (const r of countRows) counts[r.status] = Number(r.c) || 0;

  const where = [...baseWhere];
  const params = [...baseParams];
  if (filters.status) {
    const status = String(filters.status).toUpperCase();
    if (!ONLINE_ORDER_STATUSES.includes(status as any)) fail(400, "Invalid online order status filter", "VALIDATION");
    where.push("oo.status = ?"); params.push(status);
  }
  if (filters.from) { where.push("oo.created_at >= ?"); params.push(`${String(filters.from).slice(0, 10)}T00:00:00.000Z`); }
  if (filters.to) { where.push("oo.created_at <= ?"); params.push(`${String(filters.to).slice(0, 10)}T23:59:59.999Z`); }
  const q = (filters.q ?? "").trim().toLowerCase().slice(0, 80).replace(/[^a-z0-9@.+ -]/g, "");
  if (q) {
    where.push("(LOWER(oo.order_number) LIKE ? OR LOWER(oo.external_order_id) LIKE ? OR LOWER(COALESCE(oo.customer_name,'')) LIKE ? OR LOWER(COALESCE(oo.customer_phone,'')) LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(filters.limit ?? 50) || 50)));
  const offset = Math.max(0, Math.trunc(Number(filters.offset ?? 0) || 0));
  const total = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM online_orders oo WHERE ${where.join(" AND ")}`, ...params))!.c;
  const items = await all<any>(
    `SELECT oo.*, b.name AS branch_name, o.status AS pos_order_status, o.created_at AS pos_order_created_at
       FROM online_orders oo LEFT JOIN branches b ON b.id = oo.branch_id LEFT JOIN orders o ON o.id = oo.order_id
      WHERE ${where.join(" AND ")} ORDER BY oo.created_at DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  return { items: items.map((r) => ({ ...r, items: JSON.parse(r.items_json || "[]"), items_json: undefined })), counts, total, limit, offset };
}

export async function getOnlineOrderDetail(tenantId: string, id: string): Promise<any> {
  const row = await get<any>(
    `SELECT oo.*, b.name AS branch_name FROM online_orders oo LEFT JOIN branches b ON b.id = oo.branch_id WHERE oo.id = ? AND oo.tenant_id = ?`,
    id, tenantId,
  );
  if (!row) fail(404, "Online order not found", "NOT_FOUND");
  const posOrder = row.order_id ? await getOrderDetail(tenantId, row.order_id) : null;
  const events = await all<any>(`SELECT id, channel, event_id, event_type, status, error, attempts, received_at, processed_at FROM online_order_events WHERE tenant_id = ? AND online_order_id = ? ORDER BY received_at DESC LIMIT 20`, tenantId, id);
  return { ...row, items: JSON.parse(row.items_json || "[]"), posOrder, events };
}

async function requireOnlineOrder(tenantId: string, id: string): Promise<any> {
  const row = await get<any>(`SELECT * FROM online_orders WHERE id = ? AND tenant_id = ?`, id, tenantId);
  if (!row) fail(404, "Online order not found", "NOT_FOUND");
  return row;
}

async function actorForOrder(order: any, ops: OpsActor): Promise<Actor> {
  return { tenantId: order.tenant_id, branchId: order.branch_id, userId: ops.userId, userName: ops.userName, employeeId: null, correlationId: ops.correlationId ?? null };
}

async function advanceTicketTo(actor: Actor, ticket: any, target: string): Promise<string> {
  const flow = ["NEW", "ACCEPTED", "PREPARING", "READY", "SERVED"];
  let current = ticket.status;
  if (!flow.includes(current)) return current;
  if (current === "CANCELLED") return current;
  while (flow.indexOf(current) < flow.indexOf(target)) {
    const next = flow[flow.indexOf(current) + 1];
    const updated = await updateTicketStatus(actor, ticket.id, next);
    current = updated.status;
  }
  return current;
}

async function syncOrderTickets(actor: Actor, orderId: string, target: "ACCEPTED" | "PREPARING" | "READY" | "SERVED"): Promise<string> {
  const tickets = await all<any>(`SELECT * FROM kitchen_tickets WHERE order_id = ? AND tenant_id = ? AND ticket_type != 'MODIFICATION' AND status != 'CANCELLED'`, orderId, actor.tenantId);
  let last: string = target;
  for (const ticket of tickets) {
    if (ticket.status === "SERVED") { last = "SERVED"; continue; }
    last = await advanceTicketTo(actor, ticket, target);
  }
  return last;
}

async function appendOrderHistory(orderId: string, status: string, note: string, userName: string): Promise<void> {
  if (!(await get(`SELECT id FROM orders WHERE id = ?`, orderId))) return;
  await run(`INSERT INTO order_status_history (id, order_id, status, note, changed_by, created_at) VALUES (?,?,?,?,?,?)`, uid(), orderId, status, note, userName, now());
}

export async function acceptOnlineOrder(ops: OpsActor, tenantId: string, id: string): Promise<any> {
  const order = await requireOnlineOrder(tenantId, id);
  if (order.channel === "DIRECT") {
    const settings = await getDirectSettings(tenantId);
    if (!settings.acceptOrders) fail(409, "Online ordering is paused for this restaurant. Resume accepting orders first.", "ORDERING_PAUSED");
  }
  if (order.status === "ACCEPTED") return await getOnlineOrderDetail(tenantId, id);
  if (order.status !== "PENDING_ACCEPTANCE") fail(409, `This order is ${order.status} and cannot be accepted`, "INVALID_STATE");
  const actor = await actorForOrder(order, ops);
  const ts = now();
  let kotStatus = "ACCEPTED";
  if (order.order_id) kotStatus = await syncOrderTickets(actor, order.order_id, "ACCEPTED");
  await run(`UPDATE online_orders SET status = 'ACCEPTED', accepted_at = ?, kot_status = ?, updated_at = ? WHERE id = ?`, ts, kotStatus, ts, id);
  await appendOrderHistory(order.order_id, "ONLINE_ACCEPTED", "Online order accepted", ops.userName);
  await logAudit({
    tenantId, branchId: order.branch_id, userId: ops.userId, userName: ops.userName, eventType: "ONLINE_ORDER_ACCEPTED",
    entityType: "online_order", entityId: id, metadata: { channel: order.channel, reference: order.order_number, posOrderId: order.order_id },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return await getOnlineOrderDetail(tenantId, id);
}

export async function rejectOnlineOrder(ops: OpsActor, tenantId: string, id: string, reasonRaw: string): Promise<any> {
  const order = await requireOnlineOrder(tenantId, id);
  const reason = String(reasonRaw ?? "").trim().slice(0, 240);
  if (reason.length < 3) fail(400, "Enter a reason for rejecting the order", "VALIDATION");
  if (order.status === "CANCELLED") return await getOnlineOrderDetail(tenantId, id);
  if (!["PENDING_ACCEPTANCE", "ACCEPTED"].includes(order.status)) fail(409, `This order is ${order.status} and cannot be rejected`, "INVALID_STATE");
  const actor = await actorForOrder(order, ops);
  const ts = now();
  let kotStatus = "CANCELLED";
  if (order.order_id) {
    const posOrder = await get<any>(`SELECT id FROM orders WHERE id = ? AND tenant_id = ?`, order.order_id, tenantId);
    if (posOrder) {
      const detail = await cancelOrder(actor, order.order_id, `Online order rejected: ${reason}`);
      const tickets = detail?.tickets ?? [];
      kotStatus = tickets.some((t: any) => t.status !== "CANCELLED") ? "CANCELLED" : "CANCELLED";
    }
  }
  await run(`UPDATE online_orders SET status = 'CANCELLED', cancelled_at = ?, cancel_reason = ?, kot_status = ?, updated_at = ? WHERE id = ?`, ts, reason, kotStatus, ts, id);
  await logAudit({
    tenantId, branchId: order.branch_id, userId: ops.userId, userName: ops.userName, eventType: "ONLINE_ORDER_REJECTED",
    entityType: "online_order", entityId: id, metadata: { channel: order.channel, reference: order.order_number, reason },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return await getOnlineOrderDetail(tenantId, id);
}

export async function advanceOnlineOrder(ops: OpsActor, tenantId: string, id: string, nextStatusRaw: string): Promise<any> {
  const order = await requireOnlineOrder(tenantId, id);
  const nextStatus = String(nextStatusRaw ?? "").trim().toUpperCase();
  if (!["PREPARING", "READY", "COMPLETED"].includes(nextStatus)) fail(400, "Status must be PREPARING, READY or COMPLETED", "VALIDATION");
  const allowed: Record<string, string[]> = {
    ACCEPTED: ["PREPARING", "READY"],
    PREPARING: ["READY", "COMPLETED"],
    READY: ["COMPLETED"],
  };
  if (order.status === nextStatus) return await getOnlineOrderDetail(tenantId, id);
  if (order.status === "COMPLETED") fail(409, "This order is already completed", "INVALID_STATE");
  if (!(allowed[order.status] ?? []).includes(nextStatus)) {
    fail(409, `An online order cannot move from ${order.status} to ${nextStatus}`, "INVALID_TRANSITION", { allowed: allowed[order.status] ?? [] });
  }
  const actor = await actorForOrder(order, ops);
  const ts = now();
  const ticketTarget = (nextStatus === "COMPLETED" ? "SERVED" : nextStatus) as "PREPARING" | "READY" | "SERVED";
  let kotStatus: string = ticketTarget;
  if (order.order_id) kotStatus = await syncOrderTickets(actor, order.order_id, ticketTarget);
  const sets = ["status = ?", "kot_status = ?", "updated_at = ?"];
  const params: any[] = [nextStatus, kotStatus, ts];
  if (nextStatus === "READY") { sets.push("ready_at = ?"); params.push(ts); }
  if (nextStatus === "COMPLETED") { sets.push("completed_at = ?"); params.push(ts); }
  await run(`UPDATE online_orders SET ${sets.join(", ")} WHERE id = ?`, ...params, id);
  await appendOrderHistory(order.order_id, `ONLINE_${nextStatus}`, `Online order status → ${nextStatus}`, ops.userName);
  await logAudit({
    tenantId, branchId: order.branch_id, userId: ops.userId, userName: ops.userName, eventType: "ONLINE_ORDER_STATUS_UPDATED",
    entityType: "online_order", entityId: id, metadata: { channel: order.channel, reference: order.order_number, from: order.status, to: nextStatus, kotStatus },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return await getOnlineOrderDetail(tenantId, id);
}

export async function markOnlineOrderPaid(ops: OpsActor, tenantId: string, id: string, body: any): Promise<any> {
  const order = await requireOnlineOrder(tenantId, id);
  if (order.payment_status === "PAID") return await getOnlineOrderDetail(tenantId, id);
  if (["FAILED"].includes(order.status)) fail(409, "A failed order cannot be marked paid", "INVALID_STATE");
  const method = body?.paymentMethod !== undefined ? String(body.paymentMethod).trim().toUpperCase() : order.payment_method ?? "CASH";
  if (!["CASH", "COD", "UPI", "CARD", "OTHER"].includes(method)) fail(400, "Select a valid payment method", "VALIDATION");
  const ts = now();
  await run(`UPDATE online_orders SET payment_status = 'PAID', payment_method = ?, updated_at = ? WHERE id = ?`, method, ts, id);
  await appendOrderHistory(order.order_id, "ONLINE_PAID", `Online order marked paid (${method})`, ops.userName);
  await logAudit({
    tenantId, branchId: order.branch_id, userId: ops.userId, userName: ops.userName, eventType: "ONLINE_ORDER_PAYMENT_RECORDED",
    entityType: "online_order", entityId: id, metadata: { channel: order.channel, reference: order.order_number, method, amountPaise: order.total_paise },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return await getOnlineOrderDetail(tenantId, id);
}

export async function recordOrderSettlement(ops: OpsActor, tenantId: string, id: string, body: any): Promise<any> {
  const order = await requireOnlineOrder(tenantId, id);
  if (order.settlement_status === "SETTLED") fail(409, "This order is already marked as settled", "INVALID_STATE");
  const reference = body?.reference ? String(body.reference).trim().slice(0, 120) : null;
  if (!reference) fail(400, "Enter the settlement reference from the channel statement", "VALIDATION");
  const amountPaise = body?.amountPaise !== undefined ? parsePaise(body.amountPaise, "Settlement amount", 0, 100_000_000) : order.total_paise;
  const ts = now();
  await run(`UPDATE online_orders SET settlement_status = 'SETTLED', settlement_reference = ?, settlement_amount_paise = ?, settled_at = ?, updated_at = ? WHERE id = ?`, reference, amountPaise, ts, ts, id);
  await logAudit({
    tenantId, branchId: order.branch_id, userId: ops.userId, userName: ops.userName, eventType: "ONLINE_ORDER_SETTLED",
    entityType: "online_order", entityId: id, metadata: { channel: order.channel, reference: order.order_number, settlementReference: reference, amountPaise },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return await getOnlineOrderDetail(tenantId, id);
}

export async function listChannelSettlements(tenantId: string, channel?: string | null): Promise<any[]> {
  if (channel) {
    const ch = String(channel).toUpperCase();
    if (!CHANNELS.includes(ch as ChannelCode)) fail(400, "Invalid channel", "VALIDATION");
    return await all<any>(`SELECT * FROM channel_settlements WHERE tenant_id = ? AND channel = ? ORDER BY period_start DESC LIMIT 100`, tenantId, ch);
  }
  return await all<any>(`SELECT * FROM channel_settlements WHERE tenant_id = ? ORDER BY period_start DESC LIMIT 100`, tenantId);
}

export async function createChannelSettlement(ops: OpsActor, tenantId: string, body: any): Promise<any> {
  const channel = String(body?.channel ?? "").toUpperCase();
  if (!CHANNELS.includes(channel as ChannelCode)) fail(400, "Invalid channel", "VALIDATION");
  const periodStart = String(body?.periodStart ?? "").slice(0, 10);
  const periodEnd = String(body?.periodEnd ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd) || periodStart > periodEnd) fail(400, "Enter a valid settlement period (YYYY-MM-DD to YYYY-MM-DD)", "VALIDATION");
  const gross = parsePaise(body?.grossPaise ?? 0, "Gross amount", 0, 1_000_000_000);
  const commission = parsePaise(body?.commissionPaise ?? 0, "Commission", 0, 1_000_000_000);
  const net = body?.netPaise !== undefined ? parsePaise(body.netPaise, "Net amount", 0, 1_000_000_000) : Math.max(0, gross - commission);
  const status = ["EXPECTED", "RECEIVED", "MATCHED"].includes(String(body?.status ?? "EXPECTED").toUpperCase()) ? String(body?.status ?? "EXPECTED").toUpperCase() : "EXPECTED";
  const id = uid();
  await run(
    `INSERT INTO channel_settlements (id, tenant_id, channel, period_start, period_end, gross_paise, commission_paise, net_paise, status, reference, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, tenantId, channel, periodStart, periodEnd, gross, commission, net, status,
    body?.reference ? String(body.reference).trim().slice(0, 120) : null, body?.notes ? String(body.notes).trim().slice(0, 500) : null, now(),
  );
  await logAudit({
    tenantId, userId: ops.userId, userName: ops.userName, eventType: "CHANNEL_SETTLEMENT_RECORDED",
    entityType: "channel_settlement", entityId: id, metadata: { channel, periodStart, periodEnd, grossPaise: gross, netPaise: net, status },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return await get<any>(`SELECT * FROM channel_settlements WHERE id = ?`, id);
}

// ---------- Webhook receiver: signature check, idempotency, retry ----------

export async function receiveChannelWebhook(channelRaw: string, rawBody: string, signatureHeader: string | undefined): Promise<{ status: number; body: any }> {
  const channel = String(channelRaw ?? "").toUpperCase() as ChannelCode;
  const meta = CHANNEL_META[channel];
  if (!meta || channel === "DIRECT") fail(404, "Unknown webhook channel", "NOT_FOUND");
  const secret = (process.env[meta.webhookSecretEnv!] ?? "").trim();
  if (!secret) fail(503, `${meta.label} webhook is not configured. Partner approval and official credentials are required.`, "WEBHOOK_NOT_CONFIGURED");
  const provided = String(signatureHeader ?? "").trim().replace(/^sha256=/i, "").toLowerCase();
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) fail(401, "Invalid webhook signature", "INVALID_SIGNATURE");
  let payload: any;
  try { payload = JSON.parse(rawBody); } catch { fail(400, "Webhook body must be valid JSON", "VALIDATION"); }
  const eventId = String(payload?.eventId ?? "").trim();
  const eventType = String(payload?.eventType ?? "").trim().toLowerCase();
  if (!eventId || eventId.length > 140 || !eventType || eventType.length > 80) fail(400, "Webhook requires eventId and eventType", "VALIDATION");
  const id = uid();
  const ts = now();
  try {
    await run(
      `INSERT INTO online_order_events (id, tenant_id, channel, event_id, event_type, payload_json, status, attempts, received_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      id, null, channel, eventId, eventType, JSON.stringify(payload ?? {}), "RECEIVED", 1, ts,
    );
  } catch (err) {
    if (isUniqueViolation(err)) {
      const existing = await get<any>(`SELECT id, status, error, online_order_id, processed_at FROM online_order_events WHERE channel = ? AND event_id = ?`, channel, eventId);
      return { status: 200, body: { ok: true, duplicate: true, event: existing } };
    }
    throw err;
  }
  const event = await processChannelEvent(id);
  return { status: event.status === "PROCESSED" ? 200 : 202, body: { ok: true, duplicate: false, event: { id: event.id, status: event.status, error: event.error, onlineOrderId: event.online_order_id } } };
}

async function failEvent(eventId: string, tenantId: string | null, error: string, onlineOrderId: string | null = null): Promise<any> {
  await run(`UPDATE online_order_events SET status = 'FAILED', tenant_id = ?, error = ?, online_order_id = COALESCE(?, online_order_id), processed_at = ? WHERE id = ?`,
    tenantId, error.slice(0, 500), onlineOrderId, now(), eventId);
  await logAudit({
    tenantId, userId: null, userName: "Channel webhook", eventType: "ONLINE_WEBHOOK_FAILED",
    entityType: "online_order_event", entityId: eventId, metadata: { error: error.slice(0, 200) },
  });
  return await get<any>(`SELECT * FROM online_order_events WHERE id = ?`, eventId);
}

export async function processChannelEvent(eventId: string): Promise<any> {
  const event = await get<any>(`SELECT * FROM online_order_events WHERE id = ?`, eventId);
  if (!event) fail(404, "Event not found", "NOT_FOUND");
  const channel = event.channel as ChannelCode;
  const meta = CHANNEL_META[channel];
  let payload: any = {};
  try { payload = JSON.parse(event.payload_json || "{}"); } catch {}
  const eventType = String(event.event_type ?? "").toLowerCase();
  const restaurantId = payload?.restaurantId ? String(payload.restaurantId) : "";
  if (!restaurantId) return await failEvent(eventId, null, "Missing restaurantId in webhook payload");
  const channelRow = await get<any>(`SELECT * FROM online_channels WHERE channel = ? AND external_account_id = ?`, channel, restaurantId);
  if (!channelRow) return await failEvent(eventId, null, "Unknown partner restaurant account");
  const tenantId = channelRow.tenant_id;
  const readiness = await channelReadiness(channel);
  if (!readiness.ready) return await failEvent(eventId, tenantId, readiness.blocker ?? "Channel is not enabled");
  const systemOps: OpsActor = { userId: `webhook:${channel}`, userName: `Webhook · ${meta.label}` };

  try {
    if (eventType === "order.created") {
      if (channelRow.status !== "CONNECTED") return await failEvent(eventId, tenantId, "Channel is not connected");
      const order = payload.order ?? {};
      const externalOrderId = String(order.id ?? "").trim();
      if (!externalOrderId) return await failEvent(eventId, tenantId, "Missing order id");
      const outletId = String(payload.outletId ?? order.outletId ?? "");
      const mapping = await get<any>(`SELECT * FROM online_outlet_mappings WHERE channel_id = ? AND external_outlet_id = ? AND tenant_id = ? AND is_active = 1`, channelRow.id, outletId, tenantId);
      if (!mapping) return await failEvent(eventId, tenantId, "Outlet is not mapped to a KAROBIX outlet");
      const result = await ingestOnlineOrder({
        tenantId, channel: channel as Exclude<ChannelCode, "DIRECT">, externalOrderId, branchId: mapping.branch_id,
        orderType: String(order.orderType ?? "DELIVERY"),
        customer: { name: order.customer?.name, phone: order.customer?.phone, address: order.customer?.address, instructions: order.customer?.instructions },
        items: (Array.isArray(order.items) ? order.items : []).map((i: any) => ({ externalItemId: String(i.externalItemId ?? ""), quantity: Number(i.quantity), notes: i.notes ?? null })),
        paymentMethod: order.paymentMethod ?? null, paymentStatus: order.paymentStatus ?? "PENDING", channelTotals: order.totals ?? null,
      });
      await run(`UPDATE online_order_events SET status = 'PROCESSED', tenant_id = ?, online_order_id = ?, processed_at = ?, error = NULL WHERE id = ?`, tenantId, result.order.id, now(), eventId);
    } else if (eventType === "order.status_updated" || eventType === "order.cancelled") {
      const externalOrderId = String(payload?.order?.id ?? payload?.orderId ?? "").trim();
      const onlineOrder = await get<any>(`SELECT id FROM online_orders WHERE tenant_id = ? AND channel = ? AND external_order_id = ?`, tenantId, channel, externalOrderId);
      if (!onlineOrder) return await failEvent(eventId, tenantId, "Order not found for status update");
      const status = eventType === "order.cancelled" ? "CANCELLED" : String(payload?.order?.status ?? "").toUpperCase();
      if (status === "CANCELLED") {
        await rejectOnlineOrder(systemOps, tenantId, onlineOrder.id, String(payload?.order?.cancelReason ?? payload?.reason ?? "Cancelled by channel"));
      } else if (["ACCEPTED", "ACCEPTED_BY_RESTAURANT", "CONFIRMED"].includes(status)) {
        await acceptOnlineOrder(systemOps, tenantId, onlineOrder.id);
      } else if (["PREPARING", "IN_KITCHEN"].includes(status)) {
        await advanceOnlineOrder(systemOps, tenantId, onlineOrder.id, "PREPARING");
      } else if (status === "READY" || status === "READY_FOR_PICKUP") {
        await advanceOnlineOrder(systemOps, tenantId, onlineOrder.id, "READY");
      } else if (["COMPLETED", "DELIVERED", "COLLECTED"].includes(status)) {
        await advanceOnlineOrder(systemOps, tenantId, onlineOrder.id, "COMPLETED");
      } else {
        return await failEvent(eventId, tenantId, `Unsupported order status: ${status || "(empty)"}`, onlineOrder.id);
      }
      await run(`UPDATE online_order_events SET status = 'PROCESSED', tenant_id = ?, online_order_id = ?, processed_at = ?, error = NULL WHERE id = ?`, tenantId, onlineOrder.id, now(), eventId);
    } else if (eventType === "settlement.created") {
      const s = payload.settlement ?? {};
      const periodStart = String(s.periodStart ?? "").slice(0, 10);
      const periodEnd = String(s.periodEnd ?? "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(periodStart) || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) return await failEvent(eventId, tenantId, "Settlement period is invalid");
      await createChannelSettlement(systemOps, tenantId, {
        channel, periodStart, periodEnd, grossPaise: Math.round(Number(s.grossPaise ?? 0)), commissionPaise: Math.round(Number(s.commissionPaise ?? 0)),
        netPaise: Math.round(Number(s.netPaise ?? (s.grossPaise ?? 0) - (s.commissionPaise ?? 0))), status: "RECEIVED", reference: s.reference ?? null, notes: "Received from channel webhook",
      });
      await run(`UPDATE online_order_events SET status = 'PROCESSED', tenant_id = ?, processed_at = ?, error = NULL WHERE id = ?`, tenantId, now(), eventId);
    } else {
      return await failEvent(eventId, tenantId, `Unsupported event type: ${eventType}`);
    }
    return await get<any>(`SELECT * FROM online_order_events WHERE id = ?`, eventId);
  } catch (err: any) {
    const message = err?.message ? `${err.code ? `${err.code}: ` : ""}${err.message}` : "Event processing failed";
    return await failEvent(eventId, tenantId, message);
  }
}

export async function retryChannelEvent(ops: OpsActor, eventId: string): Promise<any> {
  const event = await get<any>(`SELECT * FROM online_order_events WHERE id = ?`, eventId);
  if (!event) fail(404, "Event not found", "NOT_FOUND");
  if (event.status === "PROCESSED") fail(409, "This event was already processed", "ALREADY_PROCESSED");
  await run(`UPDATE online_order_events SET status = 'RECEIVED', attempts = attempts + 1, error = NULL, processed_at = NULL WHERE id = ?`, eventId);
  const updated = await processChannelEvent(eventId);
  await logAudit({
    tenantId: event.tenant_id, userId: ops.userId, userName: ops.userName, eventType: "ONLINE_WEBHOOK_RETRIED",
    entityType: "online_order_event", entityId: eventId, metadata: { channel: event.channel, status: updated.status, attempts: updated.attempts },
    ip: ops.ip ?? null, correlationId: ops.correlationId ?? null,
  });
  return updated;
}

export async function listChannelEvents(tenantId: string, filters: { status?: string | null; channel?: string | null; limit?: number } = {}): Promise<any[]> {
  const where = ["tenant_id = ?"];
  const params: any[] = [tenantId];
  if (filters.status) {
    const s = String(filters.status).toUpperCase();
    if (!["RECEIVED", "PROCESSED", "FAILED"].includes(s)) fail(400, "Invalid event status filter", "VALIDATION");
    where.push("status = ?"); params.push(s);
  }
  if (filters.channel) { where.push("channel = ?"); params.push(String(filters.channel).toUpperCase()); }
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(filters.limit ?? 50) || 50)));
  return await all<any>(`SELECT id, tenant_id, channel, event_id, event_type, status, error, attempts, online_order_id, received_at, processed_at FROM online_order_events WHERE ${where.join(" AND ")} ORDER BY received_at DESC LIMIT ?`, ...params, limit);
}

/** Used by platform integration reporting: per-channel order counts and readiness. */
export async function channelReport(): Promise<any> {
  const channels = [];
  for (const channel of CHANNELS) {
    const readiness = await channelReadiness(channel);
    const stats = await get<any>(
      `SELECT COUNT(*) AS total, COALESCE(SUM(total_paise), 0) AS gmv_paise,
              SUM(CASE WHEN status = 'PENDING_ACCEPTANCE' THEN 1 ELSE 0 END) AS pending,
              SUM(CASE WHEN status IN ('COMPLETED') THEN 1 ELSE 0 END) AS completed
         FROM online_orders WHERE channel = ?`,
      channel,
    );
    const connected = (await get<{ c: number }>(`SELECT COUNT(*) AS c FROM online_channels WHERE channel = ? AND status = 'CONNECTED'`, channel))!.c;
    channels.push({
      channel, label: readiness.label, readiness,
      connectedTenants: Number(connected) || 0,
      orders: Number(stats?.total) || 0, gmvPaise: Number(stats?.gmv_paise) || 0,
      pendingAcceptance: Number(stats?.pending) || 0, completed: Number(stats?.completed) || 0,
    });
  }
  return channels;
}
