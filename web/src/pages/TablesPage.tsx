import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, Clock3, LayoutGrid, Plus, RefreshCw, Settings2, Users } from "lucide-react";
import { errorMessage, get, post, put, patch, del } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { elapsedMmSs, fmtDateTime, fmtTime, humanize, inr } from "../lib/format";
import { BRAND } from "../config";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SegmentedPills, Select, Textarea, cx, toneForStatus,
} from "../components/ui";

const STATUS_STYLE: Record<string, { card: string; label: string }> = {
  AVAILABLE: { card: "border-emerald-200 bg-white hover:border-emerald-400", label: "text-emerald-700" },
  OCCUPIED: { card: "border-amber-300 bg-amber-50/70 hover:border-amber-400", label: "text-amber-800" },
  BILL_PENDING: { card: "border-red-300 bg-red-50/70 hover:border-red-400", label: "text-red-800" },
  RESERVED: { card: "border-violet-300 bg-violet-50/70 hover:border-violet-400", label: "text-violet-800" },
};

export default function TablesPage() {
  const { branchId, can, me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [areaFilter, setAreaFilter] = useState("ALL");
  const [now, setNow] = useState(Date.now());
  const [tableModal, setTableModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [tableForm, setTableForm] = useState({ tableNumber: "", capacity: "4", areaId: "", isActive: true });
  const [areaModal, setAreaModal] = useState(false);
  const [areaName, setAreaName] = useState("");
  const [resModal, setResModal] = useState(false);
  const [resForm, setResForm] = useState({ tableId: "", customerName: "", phone: "", partySize: "2", reservedAt: "", notes: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [startTable, setStartTable] = useState<any | null>(null);
  const [occupied, setOccupied] = useState<any | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = branchId ? `?branchId=${branchId}` : "";
      const res = await get(`/api/tables${qs}`);
      setData(res);
      if (res.branchId) {
        const r = await get(`/api/reservations?branchId=${res.branchId}`).catch(() => ({ items: [] }));
        setReservations(r.items ?? []);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    const r = window.setInterval(() => load(true), 12000);
    return () => { window.clearInterval(t); window.clearInterval(r); };
  }, [load]);

  const areas = data?.areas ?? [];
  const tables = useMemo(() => {
    const list = data?.tables ?? [];
    return areaFilter === "ALL" ? list : list.filter((t: any) => t.area_id === areaFilter);
  }, [data, areaFilter]);
  const branchIdForWrites = data?.branchId ?? branchId;

  const openAddTable = () => {
    setTableForm({ tableNumber: "", capacity: "4", areaId: areas[0]?.id ?? "", isActive: true });
    setTableModal({ open: true, editing: null });
  };
  const openEditTable = (t: any) => {
    setTableForm({ tableNumber: t.table_number, capacity: String(t.capacity), areaId: t.area_id ?? "", isActive: true });
    setTableModal({ open: true, editing: t });
  };

  const saveTable = async () => {
    if (!tableForm.tableNumber.trim()) return toast.warning("Enter a table number.");
    setBusy("table");
    try {
      if (tableModal.editing) {
        await put(`/api/tables/${tableModal.editing.id}`, { tableNumber: tableForm.tableNumber.trim(), capacity: Number(tableForm.capacity) || 4, areaId: tableForm.areaId || null, isActive: tableForm.isActive });
        toast.success("Table updated");
      } else {
        await post("/api/tables", { branchId: branchIdForWrites, tableNumber: tableForm.tableNumber.trim(), capacity: Number(tableForm.capacity) || 4, areaId: tableForm.areaId || null });
        toast.success("Table added");
      }
      setTableModal({ open: false, editing: null });
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const removeTable = async () => {
    if (!tableModal.editing) return;
    setBusy("table");
    try {
      await del(`/api/tables/${tableModal.editing.id}`);
      toast.success("Table removed from the floor plan");
      setTableModal({ open: false, editing: null });
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const addArea = async () => {
    if (areaName.trim().length < 2) return toast.warning("Enter an area name.");
    setBusy("area");
    try {
      await post("/api/areas", { branchId: branchIdForWrites, name: areaName.trim(), sortOrder: areas.length + 1 });
      toast.success("Dining area added");
      setAreaName("");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const removeArea = async (id: string) => {
    setBusy("area-" + id);
    try {
      await del(`/api/areas/${id}`);
      toast.success("Area removed");
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const addReservation = async () => {
    if (resForm.customerName.trim().length < 2) return toast.warning("Enter the guest name.");
    if (!resForm.reservedAt) return toast.warning("Choose the reservation date and time.");
    setBusy("res");
    try {
      await post("/api/reservations", {
        branchId: branchIdForWrites, tableId: resForm.tableId || null, customerName: resForm.customerName.trim(), phone: resForm.phone.trim() || undefined,
        partySize: Number(resForm.partySize) || 2, reservedAt: new Date(resForm.reservedAt).toISOString(), notes: resForm.notes.trim() || undefined,
      });
      toast.success("Reservation saved");
      setResModal(false);
      setResForm({ tableId: "", customerName: "", phone: "", partySize: "2", reservedAt: "", notes: "" });
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const updateReservation = async (id: string, status: string) => {
    try {
      await patch(`/api/reservations/${id}`, { status });
      toast.success(`Reservation ${status.toLowerCase()}`);
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const summary = data?.summary ?? { total: 0, available: 0, occupied: 0, reserved: 0, billPending: 0 };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tables"
        subtitle={`Floor plan${data?.branch ? ` · ${data.branch.name}` : ""} · updates automatically`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {(can("tables.manage") || can("orders.create")) && (
              <Button variant="secondary" size="sm" icon={<CalendarClock className="h-3.5 w-3.5" />} onClick={() => setResModal(true)}>New reservation</Button>
            )}
            {can("tables.manage") && (
              <>
                <Button variant="secondary" size="sm" icon={<Settings2 className="h-3.5 w-3.5" />} onClick={() => setAreaModal(true)}>Areas</Button>
                <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAddTable}>Add table</Button>
              </>
            )}
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Total tables", value: summary.total, cls: "text-slate-900" },
          { label: "Available", value: summary.available, cls: "text-emerald-700" },
          { label: "Occupied", value: summary.occupied, cls: "text-amber-700" },
          { label: "Bill pending", value: summary.billPending, cls: "text-red-700" },
          { label: "Reserved", value: summary.reserved, cls: "text-violet-700" },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">{s.label}</p>
            <p className={cx("mt-0.5 text-xl font-semibold tracking-tight", s.cls)}>{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedPills
          options={[{ id: "ALL", label: "All areas" }, ...areas.map((a: any) => ({ id: a.id, label: a.name }))]}
          value={areaFilter}
          onChange={setAreaFilter}
        />
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-emerald-400 bg-white" /> Available</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-100" /> Occupied</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-red-400 bg-red-100" /> Bill pending</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-violet-400 bg-violet-100" /> Reserved</span>
        </div>
      </div>

      {loading && !data ? <LoadingBlock /> : tables.length === 0 ? (
        <Card><EmptyState icon={<LayoutGrid className="h-5 w-5" />} title="No tables in this view" description={can("tables.manage") ? "Add your first table to start taking dine-in orders." : "Ask your manager to add tables to the floor plan."} action={can("tables.manage") ? <Button size="sm" onClick={openAddTable}>Add table</Button> : undefined} /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {tables.map((t: any) => {
            const style = STATUS_STYLE[t.status] ?? STATUS_STYLE.AVAILABLE;
            return (
              <button
                key={t.id}
                onClick={() => {
                  if (t.status === "AVAILABLE") { if (t.reservation_id) return setOccupied(t); setStartTable(t); }
                  else if (t.status === "RESERVED") setOccupied(t);
                  else setOccupied(t);
                }}
                className={cx("flex flex-col rounded-2xl border-2 p-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition", style.card)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-bold leading-none tracking-tight text-slate-900">{t.table_number}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{t.area_name ?? "No area"} · {t.capacity} seats</p>
                  </div>
                  <Badge tone={toneForStatus(t.status)} dot>{humanize(t.status)}</Badge>
                </div>
                {t.open_order_id ? (
                  <div className="mt-3 space-y-1 border-t border-black/5 pt-2.5 text-[11px] text-slate-600">
                    <div className="flex items-center justify-between gap-2 font-semibold text-slate-800"><span>{t.order_number}</span><span>{inr(t.open_order_total)}</span></div>
                    <div className="flex items-center justify-between gap-2"><span>{t.waiter_name ?? "—"} · {t.item_count} item{t.item_count === 1 ? "" : "s"}</span><span className="inline-flex items-center gap-1 font-mono text-[10px]"><Clock3 className="h-3 w-3" />{elapsedMmSs(t.order_created_at, now)}</span></div>
                    {t.bill_requested_at && <div className="rounded-md bg-red-100/70 px-1.5 py-0.5 text-[10px] font-medium text-red-800">Bill requested {fmtTime(t.bill_requested_at)}</div>}
                  </div>
                ) : t.reservation_id ? (
                  <div className="mt-3 space-y-0.5 border-t border-black/5 pt-2.5 text-[11px] text-slate-600">
                    <p className="font-semibold text-slate-800">{t.reservation_name} · {t.reservation_party_size} guests</p>
                    <p>Reserved for {fmtTime(t.reservation_at)}</p>
                  </div>
                ) : (
                  <div className="mt-3 border-t border-black/5 pt-2.5 text-[11px] font-medium text-emerald-700">Tap to start an order</div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Reservations */}
      <Card>
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <div><h2 className="text-sm font-semibold text-slate-900">Upcoming reservations</h2><p className="text-xs text-slate-500">Confirmed and seated bookings for this branch</p></div>
          {(can("tables.manage") || can("orders.create")) && <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setResModal(true)}>Add</Button>}
        </div>
        {reservations.length === 0 ? (
          <EmptyState icon={<CalendarClock className="h-5 w-5" />} title="No upcoming reservations" description="Add a booking to hold a table for a guest." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {reservations.map((r: any) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800">{r.customer_name} <span className="text-xs font-normal text-slate-500">· {r.party_size} guests{r.table_number ? ` · Table ${r.table_number}` : ""}</span></p>
                  <p className="text-[11px] text-slate-500">{fmtDateTime(r.reserved_at)}{r.phone ? ` · ${r.phone}` : ""}{r.notes ? ` · ${r.notes}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={r.status === "SEATED" ? "violet" : "blue"}>{humanize(r.status)}</Badge>
                  {(can("tables.manage") || can("orders.create")) && r.status === "CONFIRMED" && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => updateReservation(r.id, "SEATED")}>Mark seated</Button>
                      <Button size="sm" variant="ghost" onClick={() => updateReservation(r.id, "CANCELLED")}>Cancel</Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Start order on available table */}
      <Modal open={!!startTable} onClose={() => setStartTable(null)} title={startTable ? `Table ${startTable.table_number} is available` : ""} subtitle={startTable ? `${startTable.area_name ?? ""} · ${startTable.capacity} seats` : undefined} size="sm">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Orders are taken by waiters in <strong>{BRAND.goName}</strong>. The order will appear here, on the kitchen display and at the billing counter as soon as it is sent.</p>
          {can("orders.create") ? (
            <InfoNote>Your role can take orders. {can("go.access") ? `Open the waiter app at this table — it needs a waiter login.` : `Only waiter accounts can open ${BRAND.goName}; ask a waiter to take this table.`}</InfoNote>
          ) : (
            <InfoNote>Ask a waiter to take the order, or manage the order from the Orders page.</InfoNote>
          )}
          <div className="flex flex-wrap gap-2">
            {can("go.access") && (
              <a href={`/go/menu?table=${startTable?.id}${startTable?.branch_id ? `&branchId=${startTable.branch_id}` : ""}`} target="_blank" rel="noreferrer">
                <Button icon={<Users className="h-4 w-4" />}>Open {BRAND.goName} menu</Button>
              </a>
            )}
            <a href="/go/login" target="_blank" rel="noreferrer"><Button variant="secondary">Waiter sign-in</Button></a>
          </div>
        </div>
      </Modal>

      {/* Occupied / reserved table detail */}
      <Modal
        open={!!occupied}
        onClose={() => setOccupied(null)}
        title={occupied ? `Table ${occupied.table_number}` : ""}
        subtitle={occupied ? `${occupied.area_name ?? "Floor"} · ${occupied.capacity} seats` : undefined}
        size="sm"
        footer={
          occupied?.open_order_id ? (
            <>
              <Button variant="secondary" onClick={() => { setOccupied(null); navigate("/orders?status=ACTIVE"); }}>View orders</Button>
              {can("billing.view") && (
                <Button onClick={() => { const oid = occupied.open_order_id; setOccupied(null); navigate(`/billing?order=${oid}`); }}>Open billing counter</Button>
              )}
            </>
          ) : undefined
        }
      >
        {occupied && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2"><Badge tone={toneForStatus(occupied.status)} dot>{humanize(occupied.status)}</Badge>{occupied.reservation_id && <span className="text-xs text-slate-500">Reserved for {occupied.reservation_name} at {fmtTime(occupied.reservation_at)}</span>}</div>
            {occupied.open_order_id ? (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs text-slate-600">
                <div className="flex justify-between"><span>Order</span><span className="font-semibold text-slate-900">{occupied.order_number}</span></div>
                <div className="flex justify-between"><span>Waiter</span><span className="font-medium text-slate-800">{occupied.waiter_name ?? "—"}</span></div>
                <div className="flex justify-between"><span>Items</span><span className="font-medium text-slate-800">{occupied.item_count}</span></div>
                <div className="flex justify-between"><span>Running total</span><span className="font-semibold text-slate-900">{inr(occupied.open_order_total)}</span></div>
                <div className="flex justify-between"><span>Open for</span><span className="font-mono text-slate-800">{elapsedMmSs(occupied.order_created_at, now)}</span></div>
                {occupied.bill_requested_at && <div className="flex justify-between text-red-700"><span>Bill requested</span><span>{fmtTime(occupied.bill_requested_at)}</span></div>}
              </div>
            ) : (
              <p className="text-xs text-slate-500">This table is reserved. Seat the guest from the reservations list when they arrive, then the waiter can start an order.</p>
            )}
            {can("tables.manage") && (
              <div className="flex gap-2 border-t border-slate-100 pt-3">
                <Button variant="secondary" size="sm" onClick={() => { const t = occupied; setOccupied(null); openEditTable(t); }}>Edit table</Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add / edit table */}
      <Modal
        open={tableModal.open}
        onClose={() => setTableModal({ open: false, editing: null })}
        title={tableModal.editing ? `Edit table ${tableModal.editing.table_number}` : "Add table"}
        size="sm"
        footer={
          <>
            {tableModal.editing && <Button variant="ghost" className="mr-auto text-red-600 hover:bg-red-50" loading={busy === "table"} onClick={removeTable}>Remove table</Button>}
            <Button variant="secondary" onClick={() => setTableModal({ open: false, editing: null })}>Cancel</Button>
            <Button loading={busy === "table"} onClick={saveTable}>{tableModal.editing ? "Save changes" : "Add table"}</Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Table number" required><Input value={tableForm.tableNumber} onChange={(e) => setTableForm((f) => ({ ...f, tableNumber: e.target.value }))} placeholder="e.g. T16" /></Field>
          <Field label="Seats"><Input type="number" min={1} max={50} value={tableForm.capacity} onChange={(e) => setTableForm((f) => ({ ...f, capacity: e.target.value }))} /></Field>
          <Field label="Dining area" className="col-span-2">
            <Select value={tableForm.areaId} onChange={(e) => setTableForm((f) => ({ ...f, areaId: e.target.value }))}>
              <option value="">No area</option>
              {areas.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          {tableModal.editing && (
            <label className="col-span-2 flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={tableForm.isActive} onChange={(e) => setTableForm((f) => ({ ...f, isActive: e.target.checked }))} /> Active on the floor plan</label>
          )}
        </div>
      </Modal>

      {/* Areas */}
      <Modal open={areaModal} onClose={() => setAreaModal(false)} title="Dining areas" subtitle="Sections of your floor plan (e.g. Main Hall, Terrace, AC Section)" size="sm">
        <div className="space-y-3">
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {areas.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-500">No areas yet.</li>}
            {areas.map((a: any) => (
              <li key={a.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                <span className="font-medium text-slate-800">{a.name}</span>
                <button onClick={() => removeArea(a.id)} disabled={busy === "area-" + a.id} className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50">Remove</button>
              </li>
            ))}
          </ul>
          <div className="flex items-end gap-2">
            <Field label="New area name" className="flex-1"><Input value={areaName} onChange={(e) => setAreaName(e.target.value)} placeholder="e.g. Terrace" /></Field>
            <Button loading={busy === "area"} onClick={addArea}>Add</Button>
          </div>
        </div>
      </Modal>

      {/* Reservation */}
      <Modal
        open={resModal}
        onClose={() => setResModal(false)}
        title="New reservation"
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setResModal(false)}>Cancel</Button><Button loading={busy === "res"} onClick={addReservation}>Save reservation</Button></>}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Guest name" required className="col-span-2"><Input value={resForm.customerName} onChange={(e) => setResForm((f) => ({ ...f, customerName: e.target.value }))} placeholder="e.g. Neha Gupta" /></Field>
          <Field label="Phone"><Input value={resForm.phone} onChange={(e) => setResForm((f) => ({ ...f, phone: e.target.value }))} placeholder="98xxx xxxxx" /></Field>
          <Field label="Party size"><Input type="number" min={1} max={50} value={resForm.partySize} onChange={(e) => setResForm((f) => ({ ...f, partySize: e.target.value }))} /></Field>
          <Field label="Date & time" required><Input type="datetime-local" value={resForm.reservedAt} onChange={(e) => setResForm((f) => ({ ...f, reservedAt: e.target.value }))} /></Field>
          <Field label="Table (optional)">
            <Select value={resForm.tableId} onChange={(e) => setResForm((f) => ({ ...f, tableId: e.target.value }))}>
              <option value="">Any table</option>
              {(data?.tables ?? []).map((t: any) => <option key={t.id} value={t.id}>Table {t.table_number}</option>)}
            </Select>
          </Field>
          <Field label="Notes" className="col-span-2"><Textarea value={resForm.notes} onChange={(e) => setResForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Birthday, window seat, allergies…" /></Field>
        </div>
      </Modal>
    </div>
  );
}
