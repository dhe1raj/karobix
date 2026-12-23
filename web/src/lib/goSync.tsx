import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { post } from "./api";
import { pendingAll, pendingDelete, pendingPut, type PendingOrder } from "./offline";

interface SyncContextValue {
  online: boolean;
  pending: PendingOrder[];
  syncing: boolean;
  lastSyncAt: string | null;
  lastResult: string | null;
  refreshPending: () => Promise<void>;
  queueOrder: (order: PendingOrder) => Promise<void>;
  removePending: (clientUuid: string) => Promise<void>;
  syncNow: () => Promise<{ synced: number; failed: number }>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

/**
 * Offline queue manager for the waiter app.
 * Queued orders stay in IndexedDB until the server confirms them (created or duplicate).
 * Orders that conflict (for example the table was taken) stay in the queue with an error message.
 */
export function GoSyncProvider({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState<boolean>(typeof navigator === "undefined" ? true : navigator.onLine);
  const [pending, setPending] = useState<PendingOrder[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const pendingRef = useRef<PendingOrder[]>([]);
  pendingRef.current = pending;

  const refreshPending = useCallback(async () => {
    const list = await pendingAll();
    setPending(list);
    return;
  }, []);

  const removePending = useCallback(async (clientUuid: string) => {
    await pendingDelete(clientUuid);
    const list = await pendingAll();
    setPending(list);
  }, []);

  const queueOrder = useCallback(async (order: PendingOrder) => {
    await pendingPut(order);
    const list = await pendingAll();
    setPending(list);
  }, []);

  const syncNow = useCallback(async (): Promise<{ synced: number; failed: number }> => {
    if (syncingRef.current) return { synced: 0, failed: 0 };
    const queue = await pendingAll();
    if (!queue.length) {
      setPending([]);
      return { synced: 0, failed: 0 };
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) return { synced: 0, failed: 0 };
    syncingRef.current = true;
    setSyncing(true);
    let synced = 0;
    let failed = 0;
    try {
      // Only send orders that are new or previously failed. Orders queued while a round is open are normal orders.
      for (let i = 0; i < queue.length; i += 25) {
        const chunk = queue.slice(i, i + 25);
        try {
          const res = await post<{ ok: boolean; results: any[] }>("/api/orders/sync", {
            orders: chunk.map((o) => ({
              clientUuid: o.clientUuid, branchId: o.branchId, tableId: o.tableId, orderType: o.orderType, guestCount: o.guestCount ?? null,
              notes: o.notes ?? null, customerId: o.customerId ?? null, items: o.items,
            })),
          });
          for (const r of res.results ?? []) {
            const item = chunk.find((c) => c.clientUuid === r.clientUuid);
            if (!item) continue;
            if (r.ok) {
              await pendingDelete(r.clientUuid);
              synced++;
            } else {
              failed++;
              await pendingPut({ ...item, error: r.error ?? "Could not sync order", errorCode: r.code ?? "ERROR" });
            }
          }
        } catch (e) {
          // Network failure: keep the queue untouched and try again later.
          break;
        }
      }
      setLastSyncAt(new Date().toISOString());
      setLastResult(synced > 0 ? `${synced} order${synced === 1 ? "" : "s"} synced` : null);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      const list = await pendingAll();
      setPending(list);
    }
    return { synced, failed };
  }, []);

  useEffect(() => {
    refreshPending();
    const onOnline = () => {
      setOnline(true);
      syncNow();
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const timer = window.setInterval(() => {
      if (typeof navigator === "undefined" || !navigator.onLine) return;
      if (pendingRef.current.length > 0) syncNow();
    }, 15000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(timer);
    };
  }, [refreshPending, syncNow]);

  return (
    <SyncContext.Provider value={{ online, pending, syncing, lastSyncAt, lastResult, refreshPending, queueOrder, removePending, syncNow }}>
      {children}
    </SyncContext.Provider>
  );
}

export function useGoSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useGoSync must be used inside GoSyncProvider");
  return ctx;
}
