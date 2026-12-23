/**
 * Minimal IndexedDB helpers for the KAROBIX Go waiter app.
 * The database name stays "onepos-go" so queued orders on existing phones are kept.
 * Stores:
 *   pendingOrders  — offline order queue (keyPath: clientUuid)
 *   cache          — last known menu/bootstrap data (keyPath: key)
 * All helpers degrade safely when IndexedDB is unavailable.
 */
const DB_NAME = "onepos-go";
const DB_VERSION = 1;

export interface PendingOrder {
  clientUuid: string;
  branchId: string;
  tableId: string | null;
  tableNumber?: string | null;
  orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  guestCount?: number | null;
  notes?: string | null;
  customerId?: string | null;
  items: { productId: string; variantId?: string | null; quantity: number; modifierIds?: string[]; notes?: string | null }[];
  createdAt: string;
  estimatedPaise?: number;
  error?: string | null;
  errorCode?: string | null;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("pendingOrders")) db.createObjectStore("pendingOrders", { keyPath: "clientUuid" });
      if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache", { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open IndexedDB"));
  });
}

async function withStore<T>(store: "pendingOrders" | "cache", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
    tx.oncomplete = () => db.close();
  });
}

// ---------- Pending order queue ----------
export async function pendingAll(): Promise<PendingOrder[]> {
  try {
    const rows = await withStore<PendingOrder[]>("pendingOrders", "readonly", (s) => s.getAll() as IDBRequest<PendingOrder[]>);
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function pendingPut(order: PendingOrder): Promise<void> {
  try {
    await withStore("pendingOrders", "readwrite", (s) => s.put(order));
  } catch {}
}

export async function pendingDelete(clientUuid: string): Promise<void> {
  try {
    await withStore("pendingOrders", "readwrite", (s) => s.delete(clientUuid));
  } catch {}
}

// ---------- Cached bootstrap data (menu, tables) ----------
export async function cacheSet(key: string, value: unknown): Promise<void> {
  try {
    await withStore("cache", "readwrite", (s) => s.put({ key, value, savedAt: new Date().toISOString() }));
  } catch {}
}

export async function cacheGet<T = any>(key: string): Promise<{ value: T; savedAt: string } | null> {
  try {
    const row = await withStore<{ key: string; value: T; savedAt: string } | undefined>("cache", "readonly", (s) => s.get(key));
    return row ? { value: row.value, savedAt: row.savedAt } : null;
  } catch {
    return null;
  }
}

export function newClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `go-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
