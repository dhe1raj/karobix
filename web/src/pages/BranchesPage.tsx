import { useCallback, useEffect, useState } from "react";
import { Building2, Clock3, MonitorSmartphone, Plus, RefreshCw, Trash2 } from "lucide-react";
import { errorMessage, get, post, put, del } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDateTime, inr } from "../lib/format";
import {
  Badge, Button, Card, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SectionCard, Select, TableWrap, Td, Th, Toggle,
} from "../components/ui";

const DEVICE_TYPES = [["POS", "Billing counter POS"], ["KITCHEN", "Kitchen display"], ["WAITER_APP", "Waiter phone / tablet"], ["TABLET", "Tablet"]];

export default function BranchesPage() {
  const { can, branchId, setBranchId } = useAuth();
  const toast = useToast();
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [form, setForm] = useState({ name: "", code: "", address: "", city: "", phone: "", gstin: "", stateCode: "", openTime: "10:00", closeTime: "23:00", invoicePrefix: "INV", isActive: true });
  const [deviceBranchId, setDeviceBranchId] = useState<string>("");
  const [devices, setDevices] = useState<any[]>([]);
  const [deviceForm, setDeviceForm] = useState({ name: "", deviceType: "POS", code: "" });

  const canManage = can("branches.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await get("/api/branches");
      setBranches(res.items ?? []);
      setDeviceBranchId((cur) => cur || branchId || res.items?.[0]?.id || "");
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [branchId]);

  const loadDevices = useCallback(async (bId: string) => {
    if (!bId) { setDevices([]); return; }
    try {
      const res = await get(`/api/devices?branchId=${bId}`);
      setDevices(res.items ?? []);
    } catch { setDevices([]); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadDevices(deviceBranchId); }, [deviceBranchId, loadDevices]);

  const openAdd = () => {
    setForm({ name: "", code: "", address: "", city: "", phone: "", gstin: "", stateCode: "", openTime: "10:00", closeTime: "23:00", invoicePrefix: "INV", isActive: true });
    setModal({ open: true, editing: null });
  };
  const openEdit = (b: any) => {
    setForm({ name: b.name, code: b.code, address: b.address ?? "", city: b.city ?? "", phone: b.phone ?? "", gstin: b.gstin ?? "", stateCode: b.state_code ?? "", openTime: b.open_time ?? "10:00", closeTime: b.close_time ?? "23:00", invoicePrefix: b.invoice_prefix ?? "INV", isActive: !!b.is_active });
    setModal({ open: true, editing: b });
  };

  const save = async () => {
    if (form.name.trim().length < 2) return toast.warning("Enter the branch name.");
    if (!modal.editing && form.code.trim().length < 2) return toast.warning("Enter a branch code (2+ characters).");
    setBusy("save");
    try {
      if (modal.editing) {
        await put(`/api/branches/${modal.editing.id}`, { name: form.name.trim(), address: form.address.trim() || undefined, city: form.city.trim() || undefined, phone: form.phone.trim() || undefined, gstin: form.gstin.trim() || undefined, stateCode: form.stateCode.trim() || undefined, openTime: form.openTime, closeTime: form.closeTime, invoicePrefix: form.invoicePrefix.trim() || "INV", isActive: form.isActive });
        toast.success("Branch updated");
      } else {
        await post("/api/branches", { name: form.name.trim(), code: form.code.trim().toUpperCase(), address: form.address.trim() || undefined, city: form.city.trim() || undefined, phone: form.phone.trim() || undefined, gstin: form.gstin.trim() || undefined, stateCode: form.stateCode.trim() || undefined, openTime: form.openTime, closeTime: form.closeTime, invoicePrefix: form.invoicePrefix.trim() || "INV" });
        toast.success("Branch created with a default dining area and counter device");
      }
      setModal({ open: false, editing: null });
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const registerDevice = async () => {
    if (!deviceForm.name.trim()) return toast.warning("Enter a device name.");
    if (!deviceBranchId) return toast.warning("Choose a branch for the device.");
    setBusy("device");
    try {
      await post("/api/devices", { branchId: deviceBranchId, name: deviceForm.name.trim(), deviceType: deviceForm.deviceType, code: deviceForm.code.trim() || undefined });
      toast.success("Device registered");
      setDeviceForm({ name: "", deviceType: "POS", code: "" });
      loadDevices(deviceBranchId);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const removeDevice = async (d: any) => {
    setBusy("device-" + d.id);
    try {
      await del(`/api/devices/${d.id}`);
      toast.success("Device removed");
      loadDevices(deviceBranchId);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Branches"
        subtitle="Outlets, branch timings, invoice prefixes and registered POS / kitchen / waiter devices."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>
            {canManage && <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAdd}>Add branch</Button>}
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {loading && !branches.length ? <LoadingBlock /> : branches.length === 0 ? (
        <Card><EmptyState icon={<Building2 className="h-5 w-5" />} title="No branches yet" description="Add your first outlet to start taking orders." action={canManage ? <Button size="sm" onClick={openAdd}>Add branch</Button> : undefined} /></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {branches.map((b) => (
            <Card key={b.id} className="flex flex-col p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold tracking-tight text-slate-900">{b.name}</h2>
                    <span className="rounded-md bg-ink-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">{b.code}</span>
                    <Badge tone={b.is_active ? "green" : "slate"}>{b.is_active ? "Active" : "Inactive"}</Badge>
                    {branchId === b.id && <Badge tone="teal">Selected in top bar</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{b.address ?? "No address"}{b.city ? `, ${b.city}` : ""}{b.state_code ? ` · State code ${b.state_code}` : ""}</p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {canManage && <Button size="sm" variant="secondary" onClick={() => openEdit(b)}>Edit</Button>}
                  {can("branches.view") && <Button size="sm" variant="ghost" onClick={() => { setBranchId(b.id); setDeviceBranchId(b.id); toast.info(`Top-bar filter set to ${b.name}`); }}>Select</Button>}
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Timings</dt><dd className="font-medium text-slate-800">{b.open_time}–{b.close_time}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Invoice prefix</dt><dd className="font-mono font-medium text-slate-800">{b.invoice_prefix ?? "INV"}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-500">Phone</dt><dd className="truncate font-medium text-slate-800">{b.phone ?? "—"}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-slate-500">GSTIN</dt><dd className="truncate font-mono text-[11px] font-medium text-slate-800">{b.gstin ?? "—"}</dd></div>
              </dl>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-4">
                {[
                  { l: "Staff", v: b.employee_count }, { l: "Tables", v: b.table_count }, { l: "Invoices", v: b.invoice_count }, { l: "Revenue", v: inr(b.revenue_paise) },
                ].map((x) => (
                  <div key={x.l} className="rounded-lg bg-slate-50 px-2.5 py-1.5"><p className="text-[10px] font-medium text-slate-400">{x.l}</p><p className="truncate text-sm font-semibold text-slate-900">{x.v}</p></div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <SectionCard
        title="Registered devices"
        subtitle="POS counters, kitchen displays and waiter tablets for a branch"
        actions={
          <Select value={deviceBranchId} onChange={(e) => setDeviceBranchId(e.target.value)} className="w-52">
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        }
        bodyClassName="p-0 sm:p-0"
      >
        {devices.length === 0 ? (
          <EmptyState icon={<MonitorSmartphone className="h-5 w-5" />} title="No devices registered for this branch" description="Register each billing counter, kitchen screen or waiter tablet so you can identify where actions came from." />
        ) : (
          <TableWrap>
            <thead className="bg-slate-50/70"><tr><Th>Device</Th><Th>Type</Th><Th>Code</Th><Th>Registered</Th>{canManage && <Th />}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((d) => (
                <tr key={d.id}>
                  <Td className="font-medium text-slate-800">{d.name}</Td>
                  <Td><Badge tone="slate">{d.device_type.replace("_", " ")}</Badge></Td>
                  <Td className="font-mono text-xs text-slate-600">{d.code}</Td>
                  <Td className="text-xs text-slate-500">{fmtDateTime(d.created_at)}</Td>
                  {canManage && <Td className="text-right"><button onClick={() => removeDevice(d)} disabled={busy === "device-" + d.id} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove device"><Trash2 className="h-3.5 w-3.5" /></button></Td>}
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        {canManage && (
          <div className="grid gap-2.5 border-t border-slate-100 bg-slate-50/50 px-4 py-4 sm:grid-cols-[1fr_170px_160px_auto] sm:px-5">
            <Field label="Device name"><Input value={deviceForm.name} onChange={(e) => setDeviceForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Billing Counter POS-2" /></Field>
            <Field label="Type">
              <Select value={deviceForm.deviceType} onChange={(e) => setDeviceForm((f) => ({ ...f, deviceType: e.target.value }))}>
                {DEVICE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Code (optional)"><Input value={deviceForm.code} onChange={(e) => setDeviceForm((f) => ({ ...f, code: e.target.value }))} placeholder="Auto-generated" /></Field>
            <div className="flex items-end"><Button loading={busy === "device"} onClick={registerDevice} icon={<Plus className="h-4 w-4" />}>Register device</Button></div>
          </div>
        )}
      </SectionCard>

      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[11px] leading-relaxed text-slate-500">
        <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <span>Each branch keeps its own tables, orders, invoices, stock balances, expenses and staff assignments. Owners and company administrators see consolidated reports across branches; branch roles only see their assigned branch. Branch-specific menu pricing is supported by the database (products can belong to a branch) but is not yet exposed in the menu editor.</span>
      </div>

      {/* Branch modal */}
      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false, editing: null })}
        title={modal.editing ? `Edit ${modal.editing.name}` : "Add branch"}
        subtitle={modal.editing ? `Branch code ${modal.editing.code} cannot be changed.` : "A default dining area (“Main Hall”) and a counter device are created automatically."}
        size="lg"
        footer={<><Button variant="secondary" onClick={() => setModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "save"} onClick={save}>{modal.editing ? "Save changes" : "Create branch"}</Button></>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Branch name" required><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Jubilee Hills Branch" /></Field>
          <Field label="Branch code" required={!modal.editing} hint={modal.editing ? "Code is fixed after creation." : "2–8 letters/digits, unique in your company."}>
            <Input value={form.code} disabled={!!modal.editing} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) }))} placeholder="e.g. JUB" />
          </Field>
          <Field label="Address" className="sm:col-span-2"><Input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="Street, building, area" /></Field>
          <Field label="City"><Input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder="Hyderabad" /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 40 xxxx xxxx" /></Field>
          <Field label="GSTIN (optional)"><Input value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} maxLength={15} placeholder="36AABCD1234F1Z5" /></Field>
          <Field label="State code"><Input value={form.stateCode} onChange={(e) => setForm((f) => ({ ...f, stateCode: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) }))} placeholder="36" /></Field>
          <Field label="Opens at"><Input type="time" value={form.openTime} onChange={(e) => setForm((f) => ({ ...f, openTime: e.target.value }))} /></Field>
          <Field label="Closes at"><Input type="time" value={form.closeTime} onChange={(e) => setForm((f) => ({ ...f, closeTime: e.target.value }))} /></Field>
          <Field label="Invoice number prefix" hint="Joins the branch code on invoices, e.g. JUB → JUB-JUB-00001."><Input value={form.invoicePrefix} onChange={(e) => setForm((f) => ({ ...f, invoicePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) }))} /></Field>
          {modal.editing && (
            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
              <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Branch is active" hint="Inactive branches are hidden from the branch selector." />
            </div>
          )}
        </div>
        {!modal.editing && <div className="mt-3"><InfoNote>GSTIN is optional. Tax rates and invoice numbering are per organisation / branch as configured in Settings.</InfoNote></div>}
      </Modal>
    </div>
  );
}
