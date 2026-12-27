/**
 * Owner-preferred restaurant operating profile.
 *
 * KAROBIX staff capture these choices during provisioning. The values configure the POS workflow,
 * order channels and receipt/kitchen-ticket layout. Guest QR ordering is intentionally not supported.
 */
import { fail } from "../lib/util";
import type { ServiceMode } from "./provisioning";

export const ORDER_CHANNELS = ["WAITER", "COUNTER"] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const FULFILMENT_TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;
export type FulfilmentType = (typeof FULFILMENT_TYPES)[number];

export const BILL_CREATORS = ["OWNER_MANAGER", "CASHIER", "ANY_STAFF"] as const;
export type BillCreator = (typeof BILL_CREATORS)[number];

export const PAYMENT_COLLECTORS = ["COUNTER", "WAITER", "OWNER_MANAGER"] as const;
export type PaymentCollector = (typeof PAYMENT_COLLECTORS)[number];

export const KITCHEN_PROCESSES = ["SINGLE", "STATIONS"] as const;
export type KitchenProcess = (typeof KITCHEN_PROCESSES)[number];

export const STAFF_MODELS = ["FLEXIBLE", "SPECIALIST"] as const;
export type StaffModel = (typeof STAFF_MODELS)[number];

export const PRINTER_CONNECTIONS = ["BROWSER", "USB", "BLUETOOTH", "LAN"] as const;
export type PrinterConnection = (typeof PRINTER_CONNECTIONS)[number];

export const PAPER_WIDTHS = [58, 80] as const;
export type PaperWidth = (typeof PAPER_WIDTHS)[number];

export interface PosPreferences {
  version: 1;
  orderChannels: OrderChannel[];
  fulfilment: FulfilmentType[];
  kitchenProcess: KitchenProcess;
  billing: {
    billCreator: BillCreator;
    paymentCollector: PaymentCollector;
    waiterHandsBill: boolean;
    payAtTable: boolean;
  };
  staff: {
    dedicatedCashier: boolean;
    dedicatedManager: boolean;
    staffModel: StaffModel;
  };
  printer: {
    width: PaperWidth;
    connection: PrinterConnection;
    customerReceipt: boolean;
    kitchenTicket: boolean;
    kitchenPrinters: number;
  };
  notes: string;
}

/** Map owner order channels to the existing service-mode guard used by order creation. */
export function serviceModesForPreferences(prefs: PosPreferences): ServiceMode[] {
  const modes: ServiceMode[] = [];
  if (prefs.orderChannels.includes("WAITER")) modes.push("TABLE");
  if (prefs.orderChannels.includes("COUNTER")) modes.push("COUNTER");
  return modes.length ? modes : ["TABLE", "COUNTER"];
}

export function channelsForServiceModes(modes: ServiceMode[]): OrderChannel[] {
  const channels: OrderChannel[] = [];
  if (modes.includes("TABLE")) channels.push("WAITER");
  if (modes.includes("COUNTER")) channels.push("COUNTER");
  return channels.length ? channels : ["WAITER", "COUNTER"];
}

export function defaultPosPreferences(serviceModes: ServiceMode[] = ["TABLE", "COUNTER"]): PosPreferences {
  const channels = channelsForServiceModes(serviceModes);
  return {
    version: 1,
    orderChannels: channels,
    fulfilment: ["DINE_IN", "TAKEAWAY", "DELIVERY"],
    kitchenProcess: "STATIONS",
    billing: {
      billCreator: channels.includes("WAITER") && !channels.includes("COUNTER") ? "OWNER_MANAGER" : "CASHIER",
      paymentCollector: channels.includes("COUNTER") ? "COUNTER" : "OWNER_MANAGER",
      waiterHandsBill: channels.includes("WAITER"),
      payAtTable: false,
    },
    staff: {
      dedicatedCashier: channels.includes("COUNTER"),
      dedicatedManager: true,
      staffModel: "FLEXIBLE",
    },
    printer: {
      width: 80,
      connection: "BROWSER",
      customerReceipt: true,
      kitchenTicket: true,
      kitchenPrinters: 1,
    },
    notes: "",
  };
}

export function posPreferencesFromJson(raw: string | null | undefined, serviceModesJson?: string | null): PosPreferences {
  let serviceModes: ServiceMode[] = ["TABLE", "COUNTER"];
  try {
    const parsedModes = JSON.parse(serviceModesJson || "[]");
    if (Array.isArray(parsedModes)) {
      const filtered = parsedModes.map((m) => String(m).toUpperCase()).filter((m): m is ServiceMode => m === "TABLE" || m === "COUNTER");
      if (filtered.length) serviceModes = filtered;
    }
  } catch {}
  const fallback = defaultPosPreferences(serviceModes);
  if (!raw) return fallback;
  try {
    return normalizePosPreferences(JSON.parse(raw), fallback);
  } catch {
    return fallback;
  }
}

function boolOr(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}

function stringList<T extends string>(value: unknown, allowed: readonly T[], label: string, fallback: T[], rejectValues?: string[]): T[] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value)) fail(400, `${label} must be a list`, "VALIDATION");
  const upper = value.map((v) => String(v).trim().toUpperCase());
  if (rejectValues && upper.some((v) => rejectValues.includes(v))) {
    fail(400, "Guest QR self-ordering is not available yet. Choose waiter and/or counter ordering.", "VALIDATION");
  }
  const picked = Array.from(new Set(upper)).filter((v): v is T => (allowed as readonly string[]).includes(v));
  if (upper.length && !picked.length) fail(400, `Choose a supported value for ${label}`, "VALIDATION");
  if (picked.some((v) => !allowed.includes(v))) fail(400, `Choose supported values for ${label}`, "VALIDATION");
  return picked;
}

/**
 * Validate and normalise an owner-preferences payload. Missing fields are taken from `fallback`.
 * QR ordering and unsupported printer widths are rejected with a validation error.
 */
export function normalizePosPreferences(input: unknown, fallback: PosPreferences = defaultPosPreferences()): PosPreferences {
  if (input === undefined || input === null) return fallback;
  if (typeof input !== "object" || Array.isArray(input)) fail(400, "Owner setup preferences must be an object", "VALIDATION");
  const raw = input as any;
  const channels = stringList<OrderChannel>(raw.orderChannels, ORDER_CHANNELS, "order channels", fallback.orderChannels, ["QR", "SELF_SERVICE", "SELF_SERVICE_QR"]);
  if (!channels.length) fail(400, "Choose at least one order method: waiter or counter", "VALIDATION");
  const fulfilment = stringList<FulfilmentType>(raw.fulfilment, FULFILMENT_TYPES, "fulfilment types", fallback.fulfilment);
  if (!fulfilment.length) fail(400, "Choose at least one fulfilment type: dine-in, takeaway or delivery", "VALIDATION");

  const kitchenProcess = String(raw.kitchenProcess ?? fallback.kitchenProcess).toUpperCase();
  if (!(KITCHEN_PROCESSES as readonly string[]).includes(kitchenProcess)) fail(400, "Choose a supported kitchen process", "VALIDATION");
  const staffModel = String(raw.staff?.staffModel ?? raw.staffModel ?? fallback.staff.staffModel).toUpperCase();
  if (!(STAFF_MODELS as readonly string[]).includes(staffModel)) fail(400, "Choose a supported staff model", "VALIDATION");

  const billCreator = String(raw.billing?.billCreator ?? fallback.billing.billCreator).toUpperCase();
  if (!(BILL_CREATORS as readonly string[]).includes(billCreator)) fail(400, "Choose who creates bills", "VALIDATION");
  const paymentCollector = String(raw.billing?.paymentCollector ?? fallback.billing.paymentCollector).toUpperCase();
  if (!(PAYMENT_COLLECTORS as readonly string[]).includes(paymentCollector)) fail(400, "Choose who collects payment", "VALIDATION");

  const widthRaw = raw.printer?.width ?? raw.printerWidth ?? fallback.printer.width;
  const width = Number(widthRaw);
  if (!(PAPER_WIDTHS as readonly number[]).includes(width)) fail(400, "Receipt paper width must be 58mm or 80mm", "VALIDATION");
  const connection = String(raw.printer?.connection ?? fallback.printer.connection).toUpperCase();
  if (!(PRINTER_CONNECTIONS as readonly string[]).includes(connection)) fail(400, "Choose a supported printer connection", "VALIDATION");
  const kitchenPrintersRaw = Number(raw.printer?.kitchenPrinters ?? fallback.printer.kitchenPrinters);
  const kitchenPrinters = Number.isFinite(kitchenPrintersRaw) ? Math.min(4, Math.max(1, Math.trunc(kitchenPrintersRaw))) : fallback.printer.kitchenPrinters;

  return {
    version: 1,
    orderChannels: channels,
    fulfilment,
    kitchenProcess: kitchenProcess as KitchenProcess,
    billing: {
      billCreator: billCreator as BillCreator,
      paymentCollector: paymentCollector as PaymentCollector,
      waiterHandsBill: boolOr(raw.billing?.waiterHandsBill, fallback.billing.waiterHandsBill),
      payAtTable: boolOr(raw.billing?.payAtTable, fallback.billing.payAtTable),
    },
    staff: {
      dedicatedCashier: boolOr(raw.staff?.dedicatedCashier, fallback.staff.dedicatedCashier),
      dedicatedManager: boolOr(raw.staff?.dedicatedManager, fallback.staff.dedicatedManager),
      staffModel: staffModel as StaffModel,
    },
    printer: {
      width: width as PaperWidth,
      connection: connection as PrinterConnection,
      customerReceipt: boolOr(raw.printer?.customerReceipt, fallback.printer.customerReceipt),
      kitchenTicket: boolOr(raw.printer?.kitchenTicket, fallback.printer.kitchenTicket),
      kitchenPrinters,
    },
    notes: typeof raw.notes === "string" ? raw.notes.trim().slice(0, 400) : fallback.notes,
  };
}

/** Human-readable summary used by the platform screen before handover. */
export function posPreferencesSummary(prefs: PosPreferences): string[] {
  const channelLabel: Record<OrderChannel, string> = { WAITER: "Waiter takes orders", COUNTER: "Counter / walk-up ordering" };
  const fulfilLabel: Record<FulfilmentType, string> = { DINE_IN: "Dine-in", TAKEAWAY: "Takeaway / parcel", DELIVERY: "Delivery" };
  const billLabel: Record<BillCreator, string> = { OWNER_MANAGER: "Owner / manager", CASHIER: "Cashier or counter staff", ANY_STAFF: "Any authorised staff" };
  const payLabel: Record<PaymentCollector, string> = { COUNTER: "Collected at counter", WAITER: "Collected by waiter", OWNER_MANAGER: "Collected by owner / manager" };
  return [
    `Order methods: ${prefs.orderChannels.map((c) => channelLabel[c]).join(" + ")}`,
    `Fulfilment: ${prefs.fulfilment.map((f) => fulfilLabel[f]).join(", ")}`,
    `Kitchen: ${prefs.kitchenProcess === "STATIONS" ? "Station-wise KOTs" : "Single kitchen"}`,
    `Billing: ${billLabel[prefs.billing.billCreator]}; ${payLabel[prefs.billing.paymentCollector]}`,
    `Staff: ${prefs.staff.staffModel === "FLEXIBLE" ? "Flexible multi-duty staff" : "Specialist roles"}${prefs.staff.dedicatedCashier ? " (cashier)" : " (cashier optional)"}`,
    `Printer: ${prefs.printer.width}mm thermal; receipt ${prefs.printer.customerReceipt ? "on" : "off"}; KOT ${prefs.printer.kitchenTicket ? "on" : "off"} (${prefs.printer.connection.toLowerCase()} / browser print)`,
  ];
}
