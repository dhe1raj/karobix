import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, Clock3, Plus, RefreshCw, Trash2 } from "lucide-react";
import { errorMessage, get, post, del } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDate, fmtDateTime, fmtTime, humanize, todayIST } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, Input, LoadingBlock, PageHeader, SectionCard, Select, StatCard, TableWrap, Tabs, Td, Th, toneForStatus,
} from "../components/ui";

export default function AttendancePage() {
  const { branchId, can, me } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("attendance");
  const [date, setDate] = useState(todayIST());
  const [data, setData] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [shiftForm, setShiftForm] = useState({ employeeId: "", shiftDate: todayIST(), startTime: "10:00", endTime: "18:00", notes: "" });

  const canManage = can("attendance.manage");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const b = branchId ? `branchId=${encodeURIComponent(branchId)}` : "";
      const att = await get(`/api/attendance?date=${date}${b ? `&${b}` : ""}`);
      setData(att);
      const [s, emp, lh] = await Promise.all([
        get(`/api/shifts?from=${date}&to=${date}${b ? `&${b}` : ""}`).catch(() => ({ items: [] })),
        get(`/api/employees${b ? `?${b}` : ""}`).catch(() => ({ items: [] })),
        get("/api/login-history?limit=25").catch(() => ({ items: [] })),
      ]);
      setShifts(s.items ?? []);
      setEmployees((emp.items ?? []).filter((e: any) => e.is_active));
      setLoginHistory(lh.items ?? []);
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [branchId, date]);

  useEffect(() => { load(); }, [load]);

  const mark = async (employeeId: string, status: string) => {
    setBusy(employeeId + status);
    try {
      await post("/api/attendance", { employeeId, workDate: date, status });
      toast.success(`Marked ${status === "HALF_DAY" ? "half day" : status.toLowerCase()}`);
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const addShift = async () => {
    if (!shiftForm.employeeId) return toast.warning("Choose an employee.");
    setBusy("shift");
    try {
      await post("/api/shifts", { employeeId: shiftForm.employeeId, shiftDate: shiftForm.shiftDate, startTime: shiftForm.startTime, endTime: shiftForm.endTime, notes: shiftForm.notes.trim() || undefined });
      toast.success("Shift assigned");
      setShiftForm((f) => ({ ...f, employeeId: "", notes: "" }));
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const removeShift = async (id: string) => {
    setBusy("shift-" + id);
    try {
      await del(`/api/shifts/${id}`);
      toast.success("Shift removed");
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const sum = data?.summary;
  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Attendance & shifts"
        subtitle="Daily attendance, basic shift planning and staff login history."
        actions={<Button variant="secondary" size="sm" onClick={() => load()} icon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {sum && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Active staff" value={sum.total} tone="slate" />
          <StatCard label="Present" value={sum.present} tone="green" />
          <StatCard label="Absent" value={sum.absent} tone="red" />
          <StatCard label="Half day" value={sum.halfDay} tone="amber" />
          <StatCard label="On leave" value={sum.leave} tone="violet" />
          <StatCard label="Not marked" value={sum.notMarked} tone="slate" />
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/80 bg-white px-2 pt-1 sm:px-3">
        <Tabs tabs={[{ id: "attendance", label: "Attendance" }, { id: "shifts", label: "Shifts" }, { id: "logins", label: "Login history" }]} active={tab} onChange={setTab} />
        <div className="flex flex-wrap items-center gap-2 px-2 py-3 sm:px-1">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-600"><CalendarCheck className="h-3.5 w-3.5" /> Work date
            <input type="date" value={date} max={todayIST()} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-slate-700" />
          </label>
          {date !== todayIST() && <Button size="sm" variant="ghost" onClick={() => setDate(todayIST())}>Back to today</Button>}
          <span className="ml-auto text-[11px] text-slate-400">Showing {fmtDate(date)}</span>
        </div>
      </div>

      {loading && !data ? <LoadingBlock /> : (
        <>
          {tab === "attendance" && (
            <SectionCard bodyClassName="p-0 sm:p-0">
              {items.length === 0 ? <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No active employees in this view" description="Add employees to start marking attendance." /> : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>Employee</Th><Th>Role</Th><Th>Branch</Th><Th>Status</Th><Th>Check in / out</Th>{canManage && <Th className="text-right">Mark for {fmtDate(date).slice(0, 6)}</Th>}</tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((r: any) => (
                      <tr key={r.employee_id} className="hover:bg-slate-50/60">
                        <Td><div className="font-medium text-slate-900">{r.name}</div><div className="text-[10px] text-slate-400">{r.code}</div></Td>
                        <Td className="text-xs text-slate-600">{r.role_title ?? "—"}</Td>
                        <Td className="text-xs text-slate-500">{r.branch_name ?? "—"}</Td>
                        <Td>{r.status ? <Badge tone={toneForStatus(r.status)} dot>{humanize(r.status)}</Badge> : <Badge tone="slate">Not marked</Badge>}</Td>
                        <Td className="text-xs text-slate-500">{r.check_in || r.check_out ? `${r.check_in ?? "—"} – ${r.check_out ?? "—"}` : "—"}</Td>
                        {canManage && (
                          <Td>
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              <Button size="sm" variant={r.status === "PRESENT" ? "primary" : "secondary"} loading={busy === r.employee_id + "PRESENT"} onClick={() => mark(r.employee_id, "PRESENT")}>P</Button>
                              <Button size="sm" variant={r.status === "ABSENT" ? "danger" : "secondary"} loading={busy === r.employee_id + "ABSENT"} onClick={() => mark(r.employee_id, "ABSENT")}>A</Button>
                              <Button size="sm" variant={r.status === "HALF_DAY" ? "warning" : "secondary"} loading={busy === r.employee_id + "HALF_DAY"} onClick={() => mark(r.employee_id, "HALF_DAY")}>½</Button>
                              <Button size="sm" variant={r.status === "LEAVE" ? "dark" : "secondary"} loading={busy === r.employee_id + "LEAVE"} onClick={() => mark(r.employee_id, "LEAVE")}>L</Button>
                            </div>
                          </Td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
              {!canManage && <p className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">Only managers and owners can mark attendance (P = present, A = absent, ½ = half day, L = leave).</p>}
            </SectionCard>
          )}

          {tab === "shifts" && (
            <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
              <SectionCard title="Assign a shift" subtitle="Basic shift planning for the selected date" bodyClassName="p-4 space-y-3">
                {!canManage && <p className="text-xs text-slate-500">Your role can view shifts but cannot assign them.</p>}
                <Field label="Employee">
                  <Select value={shiftForm.employeeId} disabled={!canManage} onChange={(e) => setShiftForm((f) => ({ ...f, employeeId: e.target.value }))}>
                    <option value="">Select employee…</option>
                    {employees.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.role_title ?? e.role_name ?? "Staff"}</option>)}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Date"><Input type="date" disabled={!canManage} value={shiftForm.shiftDate} onChange={(e) => setShiftForm((f) => ({ ...f, shiftDate: e.target.value }))} /></Field>
                  <Field label="Notes"><Input disabled={!canManage} value={shiftForm.notes} onChange={(e) => setShiftForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Optional" /></Field>
                  <Field label="Start"><Input type="time" disabled={!canManage} value={shiftForm.startTime} onChange={(e) => setShiftForm((f) => ({ ...f, startTime: e.target.value }))} /></Field>
                  <Field label="End"><Input type="time" disabled={!canManage} value={shiftForm.endTime} onChange={(e) => setShiftForm((f) => ({ ...f, endTime: e.target.value }))} /></Field>
                </div>
                <Button block loading={busy === "shift"} disabled={!canManage} onClick={addShift} icon={<Plus className="h-4 w-4" />}>Assign shift</Button>
              </SectionCard>
              <SectionCard title="Shifts on this date" bodyClassName="p-0 sm:p-0">
                {shifts.length === 0 ? <EmptyState icon={<Clock3 className="h-5 w-5" />} title="No shifts planned" description="Assign shifts to plan who works when." /> : (
                  <TableWrap>
                    <thead className="bg-slate-50/70"><tr><Th>Employee</Th><Th>Time</Th><Th>Branch</Th><Th>Notes</Th>{canManage && <Th />}</tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {shifts.map((s: any) => (
                        <tr key={s.id}>
                          <Td><div className="font-medium text-slate-800">{s.employee_name}</div><div className="text-[10px] text-slate-400">{s.role_title ?? ""}</div></Td>
                          <Td className="font-mono text-xs text-slate-700">{s.start_time} – {s.end_time}</Td>
                          <Td className="text-xs text-slate-500">{s.branch_name}</Td>
                          <Td className="text-xs text-slate-500">{s.notes ?? "—"}</Td>
                          {canManage && <Td className="text-right"><button onClick={() => removeShift(s.id)} disabled={busy === "shift-" + s.id} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove shift"><Trash2 className="h-3.5 w-3.5" /></button></Td>}
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                )}
              </SectionCard>
            </div>
          )}

          {tab === "logins" && (
            <SectionCard title="Login history" subtitle="Successful and failed sign-ins for your organisation" bodyClassName="p-0 sm:p-0">
              {loginHistory.length === 0 ? <EmptyState title="No login history yet" /> : (
                <TableWrap>
                  <thead className="bg-slate-50/70"><tr><Th>Time</Th><Th>User</Th><Th>Email</Th><Th>IP</Th><Th>Result</Th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {loginHistory.map((l: any) => (
                      <tr key={l.id}>
                        <Td className="text-xs text-slate-500">{fmtDateTime(l.created_at)}</Td>
                        <Td className="font-medium text-slate-800">{l.user_name ?? "—"}</Td>
                        <Td className="text-xs text-slate-600">{l.email}</Td>
                        <Td className="font-mono text-xs text-slate-500">{l.ip ?? "—"}</Td>
                        <Td>{l.success ? <Badge tone="green">Success</Badge> : <Badge tone="red">Failed{l.reason ? ` · ${l.reason}` : ""}</Badge>}</Td>
                      </tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
