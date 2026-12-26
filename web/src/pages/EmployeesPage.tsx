import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Activity, Copy, KeyRound, Plus, Search, ShieldCheck, UserPlus } from "lucide-react";
import { errorMessage, get, patch, post, put } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useToast } from "../lib/toast";
import { fmtDate, fmtDateTime, humanize, inr, paiseToRupeeString, rupeesToPaise } from "../lib/format";
import {
  Badge, Button, EmptyState, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, PageHeader, SearchInput, SectionCard, Select, TableWrap, Td, Th, Toggle, toneForStatus,
} from "../components/ui";

const EMPTY = { name: "", roleCode: "", branchId: "", roleTitle: "", phone: "", salary: "", joinedAt: "", email: "", password: "", loginEnabled: true, isActive: true };

export default function EmployeesPage() {
  const { me, branchId, can } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [employees, setEmployees] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [bulkAction, setBulkAction] = useState("deactivate");
  const [bulkBranch, setBulkBranch] = useState("");
  const [bulkRoleTitle, setBulkRoleTitle] = useState("");

  const [modal, setModal] = useState<{ open: boolean; editing: any | null }>({ open: false, editing: null });
  const [form, setForm] = useState({ ...EMPTY });
  const [pwModal, setPwModal] = useState<any | null>(null);
  const [pw, setPw] = useState({ password: "", confirm: "" });
  const [activityId, setActivityId] = useState<string | null>(null);
  const [activity, setActivity] = useState<any>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [rolesModal, setRolesModal] = useState(false);
  const [inviteModal, setInviteModal] = useState<{ employee: any; roleCode: string; url: string; expiresAt: string; emailSent?: boolean; emailConfigured?: boolean } | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  const canManage = can("employees.manage");
  const activeBranchId = branchId ?? me?.branches[0]?.id ?? "";
  const selectedCount = Object.values(selectedIds).filter(Boolean).length;

  const applyBulk = async () => {
    const ids = Object.keys(selectedIds).filter((id) => selectedIds[id]);
    if (!ids.length) return toast.warning("Select at least one employee.");
    if (bulkAction === "change_branch" && !bulkBranch) return toast.warning("Choose the new branch.");
    if (bulkAction === "change_role_title" && bulkRoleTitle.trim().length < 2) return toast.warning("Enter the new job title.");
    if (bulkAction === "deactivate" && !window.confirm(`Deactivate ${ids.length} employee(s)? They are signed out at once and cannot log in until you activate them again.`)) return;
    setBusy("bulk");
    try {
      const res = await patch("/api/employees/bulk", {
        ids, action: bulkAction,
        branchId: bulkAction === "change_branch" ? bulkBranch : undefined,
        roleTitle: bulkAction === "change_role_title" ? bulkRoleTitle.trim() : undefined,
        confirm: bulkAction === "deactivate" ? true : undefined,
      });
      toast.success(`${res.changed} employee(s) updated.`);
      setSelectedIds({});
      await load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (branchId) qs.set("branchId", branchId);
      if (q.trim()) qs.set("q", q.trim());
      const [e, r] = await Promise.all([get(`/api/employees${qs.toString() ? `?${qs.toString()}` : ""}`), get("/api/roles").catch(() => ({ roles: [] }))]);
      setEmployees(e.items ?? []);
      setRoles(r.roles ?? []);
    } catch (e) { setError(errorMessage(e)); } finally { setLoading(false); }
  }, [branchId, q]);

  useEffect(() => {
    const t = window.setTimeout(() => load(), 250);
    return () => window.clearTimeout(t);
  }, [load]);

  const assignableRoles = useMemo(() => {
    const myCode = me?.role?.code ?? "";
    const privileged = ["owner", "admin"].includes(myCode);
    return roles.filter((r) => r.assignable && r.code !== "platform_admin" && (privileged || r.scope === "branch") && r.code !== "owner");
  }, [roles, me]);

  const openAdd = useCallback(() => {
    const preferred = assignableRoles.find((r) => r.code === "waiter") ?? assignableRoles[0];
    setForm({ ...EMPTY, roleCode: preferred?.code ?? "", branchId: activeBranchId, joinedAt: new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) });
    setModal({ open: true, editing: null });
  }, [assignableRoles, activeBranchId]);

  useEffect(() => {
    if (params.get("new") === "1" && canManage && !loading) {
      const next = new URLSearchParams(params);
      next.delete("new");
      setParams(next, { replace: true });
      openAdd();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const openEdit = (e: any) => {
    setForm({ ...EMPTY, name: e.name, roleCode: e.role_code ?? "", branchId: e.branch_id ?? activeBranchId, roleTitle: e.role_title ?? "", phone: e.phone ?? "", salary: paiseToRupeeString(e.salary_paise ?? 0), joinedAt: e.joined_at?.slice(0, 10) ?? "", email: e.login_email ?? "", isActive: !!e.is_active, loginEnabled: !!e.has_login });
    setModal({ open: true, editing: e });
  };

  const save = async () => {
    if (form.name.trim().length < 2) return toast.warning("Enter the employee's full name.");
    if (!form.roleCode) return toast.warning("Choose a role.");
    if (!form.branchId) return toast.warning("Choose a branch.");
    const salaryPaise = rupeesToPaise(form.salary === "" ? "0" : form.salary);
    if (!Number.isFinite(salaryPaise) || salaryPaise < 0) return toast.warning("Enter a valid salary.");
    setBusy("save");
    try {
      if (modal.editing) {
        const payload: any = { name: form.name.trim(), roleTitle: form.roleTitle.trim() || undefined, phone: form.phone.trim() || undefined, salaryPaise, branchId: form.branchId, joinedAt: form.joinedAt || undefined, isActive: form.isActive };
        if (modal.editing.has_login && form.roleCode && form.roleCode !== modal.editing.role_code) payload.roleCode = form.roleCode;
        await put(`/api/employees/${modal.editing.id}`, payload);
        toast.success("Employee updated");
      } else {
        const payload: any = { name: form.name.trim(), roleCode: form.roleCode, branchId: form.branchId, roleTitle: form.roleTitle.trim() || undefined, phone: form.phone.trim() || undefined, salaryPaise, joinedAt: form.joinedAt || undefined };
        const emailValue = form.email.trim();
        if (form.loginEnabled) {
          if (!/^\S+@\S+\.\S+$/.test(emailValue)) return toast.warning("Enter a valid login email or turn off login.");
          if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) return toast.warning("Password needs 8+ characters with a letter and a number.");
          payload.email = emailValue;
          payload.password = form.password;
        } else if (emailValue) {
          if (!/^\S+@\S+\.\S+$/.test(emailValue)) return toast.warning("Enter a valid email address or leave it blank.");
          payload.email = emailValue;
        }
        const res = await post("/api/employees", payload);
        toast.success(`Employee ${res.code} added${res.loginEnabled ? " with a login" : " (no login)"}`);
      }
      setModal({ open: false, editing: null });
      load(true);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const resetPassword = async () => {
    if (!pwModal) return;
    if (pw.password.length < 8 || !/[A-Za-z]/.test(pw.password) || !/[0-9]/.test(pw.password)) return toast.warning("Password needs 8+ characters with a letter and a number.");
    if (pw.password !== pw.confirm) return toast.warning("Passwords do not match.");
    setBusy("pw");
    try {
      await post(`/api/employees/${pwModal.id}/reset-password`, { newPassword: pw.password });
      toast.success("Password reset. The employee's other sessions were signed out.");
      setPwModal(null);
      setPw({ password: "", confirm: "" });
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  const startInvite = (e: any) => {
    const byTitle = assignableRoles.find((r) => String(r.name).toLowerCase() === String(e.role_title ?? "").toLowerCase());
    const fallback = assignableRoles.find((r) => r.code === "waiter") ?? assignableRoles[0];
    setInviteCopied(false);
    setInviteModal({ employee: e, roleCode: byTitle?.code ?? fallback?.code ?? "", url: "", expiresAt: "" });
  };

  const createInvite = async () => {
    if (!inviteModal) return;
    if (!inviteModal.roleCode) return toast.warning("Choose a role for this invitation.");
    setBusy("invite");
    try {
      const res = await post(`/api/employees/${inviteModal.employee.id}/invite`, { roleCode: inviteModal.roleCode });
      const url = `${window.location.origin}${res.inviteUrl}`;
      setInviteModal((cur) => cur ? { ...cur, url, expiresAt: res.expiresAt ?? "", emailSent: !!res.emailSent, emailConfigured: !!res.emailConfigured } : cur);
      if (res.emailSent) toast.success("Invitation email accepted for delivery.");
      else toast.success("Invitation created. Copy the secure link and share it privately.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const copyInvite = async () => {
    if (!inviteModal?.url) return;
    try {
      await navigator.clipboard.writeText(inviteModal.url);
      setInviteCopied(true);
      toast.success("Invitation link copied.");
      window.setTimeout(() => setInviteCopied(false), 2000);
    } catch {
      toast.warning("Copy failed. Select the link and copy it manually.");
    }
  };

  const openActivity = async (e: any) => {
    setActivityId(e.id);
    setActivity(null);
    setActivityLoading(true);
    try {
      setActivity(await get(`/api/employees/${e.id}/activity`));
    } catch (err) { toast.error(errorMessage(err)); setActivityId(null); } finally { setActivityLoading(false); }
  };

  const filtered = employees.filter((e) => {
    if (!showInactive && !e.is_active) return false;
    if (roleFilter && e.role_code !== roleFilter) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employees"
        subtitle="Staff profiles, roles and permissions, branch assignment, attendance and activity."
        actions={
          <>
            <Button variant="secondary" size="sm" icon={<ShieldCheck className="h-3.5 w-3.5" />} onClick={() => setRolesModal(true)}>Roles &amp; permissions</Button>
            {canManage && <Button size="sm" icon={<UserPlus className="h-3.5 w-3.5" />} onClick={openAdd}>Add employee</Button>}
          </>
        }
      />
      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      <div className="flex flex-wrap items-center gap-2.5 kb-panel px-3 py-3 sm:px-4">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, code, email…" className="w-full sm:w-64" />
        <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-48">
          <option value="">All roles</option>
          {roles.filter((r) => r.code !== "platform_admin").map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </Select>
        <label className="ml-auto flex items-center gap-2 text-xs text-ink-600">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-3.5 w-3.5" /> Show inactive
        </label>
      </div>

      {canManage && selectedCount > 0 && (
        <div className="flex flex-wrap items-end gap-2.5 rounded-[10px] border border-brand-200 bg-brand-50/60 px-3 py-3 sm:px-4">
          <span className="self-center text-xs font-semibold text-brand-900">{selectedCount} selected</span>
          <Select value={bulkAction} onChange={(e) => setBulkAction(e.target.value)} className="h-9 w-44 text-xs">
            <option value="deactivate">Deactivate</option>
            <option value="activate">Activate</option>
            <option value="change_branch">Change branch</option>
            <option value="change_role_title">Change job title</option>
          </Select>
          {bulkAction === "change_branch" && (
            <Select value={bulkBranch} onChange={(e) => setBulkBranch(e.target.value)} className="h-9 w-44 text-xs">
              <option value="">Choose branch…</option>
              {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
          {bulkAction === "change_role_title" && (
            <Input value={bulkRoleTitle} onChange={(e) => setBulkRoleTitle(e.target.value)} placeholder="New job title" className="h-9 w-44 text-xs" />
          )}
          <Button size="sm" loading={busy === "bulk"} onClick={applyBulk}>Apply to selected</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds({})}>Clear</Button>
          {bulkAction === "deactivate" && <span className="self-center text-[11px] text-brand-800">You will be asked to confirm.</span>}
        </div>
      )}

      <SectionCard bodyClassName="p-0 sm:p-0">
        {loading && !employees.length ? <LoadingBlock /> : filtered.length === 0 ? (
          <EmptyState icon={<Search className="h-5 w-5" />} title="No employees found" description={canManage ? "Add your first team member and choose what they can access." : "Ask your owner or manager to add staff."} action={canManage ? <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={openAdd}>Add employee</Button> : undefined} />
        ) : (
          <TableWrap>
            <thead className="bg-canvas"><tr>{canManage && <Th className="w-8">✓</Th>}<Th>Employee</Th><Th>Role</Th><Th>Branch</Th><Th>Login</Th><Th>Today</Th><Th className="text-right">Sales</Th><Th>Status</Th><Th /></tr></thead>
            <tbody className="divide-y divide-line">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-canvas">
                  {canManage && <Td>{e.role_code !== "owner" && <input type="checkbox" checked={!!selectedIds[e.id]} onChange={(ev) => setSelectedIds((s) => ({ ...s, [e.id]: ev.target.checked }))} aria-label={`Select ${e.name}`} />}</Td>}
                  <Td>
                    <div className="font-medium text-ink-900">{e.name}</div>
                    <div className="text-[10px] text-muted">{e.code}{e.phone ? ` · ${e.phone}` : ""}</div>
                  </Td>
                  <Td><div className="text-sm text-ink-800">{e.role_name ?? "-"}</div><div className="text-[10px] text-muted">{e.role_title ?? ""}{e.role_scope === "tenant" ? " · company-wide" : ""}</div></Td>
                  <Td className="text-xs text-muted">{e.branch_name ?? "All branches"}</Td>
                  <Td className="text-xs text-muted">{e.login_email ?? <span className="text-muted">No login</span>}</Td>
                  <Td>{e.today_status ? <Badge tone={toneForStatus(e.today_status)}>{humanize(e.today_status)}</Badge> : <span className="text-xs text-muted">-</span>}</Td>
                  <Td className="text-right"><div className="font-medium text-ink-800">{inr(e.sales_paise)}</div><div className="text-[10px] text-muted">{e.orders_count} billed orders</div></Td>
                  <Td><Badge tone={e.is_active ? "green" : "slate"}>{e.is_active ? "Active" : "Inactive"}</Badge></Td>
                  <Td>
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" icon={<Activity className="h-3.5 w-3.5" />} onClick={() => openActivity(e)}>Activity</Button>
                      {canManage && !e.has_login && e.email && <Button size="sm" variant="secondary" icon={<UserPlus className="h-3.5 w-3.5" />} onClick={() => startInvite(e)}>Invite</Button>}
                      {canManage && e.role_code !== "owner" && <Button size="sm" variant="secondary" onClick={() => openEdit(e)}>Edit</Button>}
                      {canManage && e.has_login && <button onClick={() => { setPwModal(e); setPw({ password: "", confirm: "" }); }} className="rounded-lg p-2 text-muted hover:bg-canvas hover:text-ink-700" title="Reset password" aria-label="Reset password"><KeyRound className="h-3.5 w-3.5" /></button>}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </SectionCard>

      {/* Add / edit modal */}
      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false, editing: null })}
        title={modal.editing ? `Edit ${modal.editing.name}` : "Add employee"}
        subtitle={modal.editing ? `Employee code ${modal.editing.code}` : "Create a profile and optionally a login so they can use KAROBIX."}
        size="lg"
        footer={<><Button variant="secondary" onClick={() => setModal({ open: false, editing: null })}>Cancel</Button><Button loading={busy === "save"} onClick={save}>{modal.editing ? "Save changes" : "Add employee"}</Button></>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Ravi Teja" /></Field>
          <Field label="Role & permissions" required hint={assignableRoles.find((r) => r.code === form.roleCode)?.description}>
            <Select value={form.roleCode} onChange={(e) => setForm((f) => ({ ...f, roleCode: e.target.value }))} disabled={!!modal.editing && !modal.editing.has_login}>
              <option value="">Select role…</option>
              {assignableRoles.map((r) => <option key={r.code} value={r.code}>{r.name}{r.scope === "tenant" ? " (company-wide)" : ""}</option>)}
            </Select>
          </Field>
          <Field label="Branch" required>
            <Select value={form.branchId} onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))} disabled={me?.role?.scope === "branch"}>
              <option value="">Select branch…</option>
              {(me?.branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Job title" hint="Shown on KOTs and reports (e.g. Senior Waiter)."><Input value={form.roleTitle} onChange={(e) => setForm((f) => ({ ...f, roleTitle: e.target.value }))} placeholder="Optional" /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="Optional" /></Field>
          <Field label="Monthly salary (₹)"><Input type="number" min={0} step="1" value={form.salary} onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))} placeholder="0" /></Field>
          <Field label="Joined on"><Input type="date" value={form.joinedAt} onChange={(e) => setForm((f) => ({ ...f, joinedAt: e.target.value }))} /></Field>
          {modal.editing ? (
            <div className="flex items-center rounded-[10px] border border-line bg-canvas px-3.5 py-3">
              <Toggle checked={form.isActive} onChange={(v) => setForm((f) => ({ ...f, isActive: v }))} label="Active employee" hint="Inactive staff cannot sign in and are removed from active lists." />
            </div>
          ) : (
            <div className="col-span-2 rounded-[10px] border border-line bg-canvas p-3.5">
              <Toggle checked={form.loginEnabled} onChange={(v) => setForm((f) => ({ ...f, loginEnabled: v }))} label="Create a login for this employee" hint="Needed for waiters, kitchen, cashiers and managers to sign in. Staff without a login are only tracked in attendance and records." />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field
                  label={form.loginEnabled ? "Login email" : "Email for invitation (optional)"}
                  required={form.loginEnabled}
                  hint={form.loginEnabled ? undefined : "Leave blank for records only, or add an email and use Invite to send a secure link later."}
                >
                  <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="name@restaurant.in" autoComplete="off" />
                </Field>
                {form.loginEnabled && (
                  <Field label="Temporary password" required hint="8+ characters with a letter and a number. Share it privately; they can change it after signing in."><Input type="text" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="e.g. Welcome2026" autoComplete="off" /></Field>
                )}
              </div>
            </div>
          )}
        </div>
        {modal.editing && !modal.editing.has_login && <div className="mt-3"><InfoNote>This employee has no login, so their role cannot be changed. Adding a login is not supported from this screen - create a new employee with a login instead.</InfoNote></div>}
      </Modal>

      {/* Reset password */}
      <Modal
        open={!!pwModal}
        onClose={() => setPwModal(null)}
        title={`Reset password · ${pwModal?.name ?? ""}`}
        subtitle="The employee's existing sessions are signed out immediately."
        size="sm"
        footer={<><Button variant="secondary" onClick={() => setPwModal(null)}>Cancel</Button><Button loading={busy === "pw"} onClick={resetPassword}>Reset password</Button></>}
      >
        <div className="space-y-3">
          <Field label="New password" required><Input type="text" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} autoComplete="off" /></Field>
          <Field label="Confirm password" required><Input type="text" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} autoComplete="off" /></Field>
        </div>
      </Modal>

      {/* Invite modal */}
      <Modal
        open={!!inviteModal}
        onClose={() => setInviteModal(null)}
        title={`Invite ${inviteModal?.employee?.name ?? "employee"}`}
        subtitle="Send a secure single-use link. Staff set their own password. No password is shared by the owner."
        size="md"
        footer={
          inviteModal?.url
            ? <><Button variant="secondary" onClick={() => setInviteModal(null)}>Done</Button><Button icon={inviteCopied ? undefined : <Copy className="h-4 w-4" />} onClick={copyInvite}>{inviteCopied ? "Copied" : "Copy link"}</Button></>
            : <><Button variant="secondary" onClick={() => setInviteModal(null)}>Cancel</Button><Button loading={busy === "invite"} onClick={createInvite} icon={<UserPlus className="h-4 w-4" />}>Create invitation</Button></>
        }
      >
        {inviteModal && (
          <div className="space-y-3">
            {!inviteModal.url ? (
              <>
                <InfoNote>The link expires in 72 hours, works once and is stored hashed on the server. Resending revokes the previous link.</InfoNote>
                <Field label="Login email"><Input value={inviteModal.employee.email ?? ""} readOnly disabled /></Field>
                <Field label="Role & permissions" hint="The employee gets exactly this role when they activate their login.">
                  <Select value={inviteModal.roleCode} onChange={(e) => setInviteModal((cur) => cur ? { ...cur, roleCode: e.target.value } : cur)}>
                    <option value="">Select role…</option>
                    {assignableRoles.map((r) => <option key={r.code} value={r.code}>{r.name}{r.scope === "tenant" ? " (company-wide)" : ""}</option>)}
                  </Select>
                </Field>
              </>
            ) : (
              <>
                {inviteModal.emailSent ? (
                  <InfoNote tone="success">The invitation email was accepted for delivery to {inviteModal.employee.email}.</InfoNote>
                ) : (
                  <InfoNote tone="warning">
                    {inviteModal.emailConfigured
                      ? "The email could not be sent. Copy this secure link and share it privately."
                      : "Email delivery is not configured on this server. Copy this secure link and share it privately."}
                  </InfoNote>
                )}
                <Field label="Secure invitation link" hint={`Single-use link. Expires ${inviteModal.expiresAt ? fmtDateTime(inviteModal.expiresAt) : "in 72 hours"}.`}>
                  <div className="flex gap-2">
                    <Input readOnly value={inviteModal.url} onFocus={(e) => e.currentTarget.select()} />
                    <Button variant="secondary" onClick={copyInvite} icon={inviteCopied ? undefined : <Copy className="h-4 w-4" />}>{inviteCopied ? "Copied" : "Copy"}</Button>
                  </div>
                </Field>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Activity modal */}
      <Modal open={!!activityId} onClose={() => { setActivityId(null); setActivity(null); }} title={activity ? `Activity · ${activity.employee.name}` : "Employee activity"} subtitle={activity ? `${activity.employee.role_name ?? "-"} · ${activity.employee.branch_name ?? "All branches"} · ${activity.employee.login_email ?? "No login"}` : undefined} size="xl">
        {activityLoading && <LoadingBlock />}
        {activity && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { l: "Billed orders", v: activity.summary.ordersCount }, { l: "Sales", v: inr(activity.summary.salesPaise) }, { l: "Avg order", v: inr(activity.summary.avgOrderPaise) }, { l: "Discount requests", v: activity.summary.discountsCount },
              ].map((x) => (
                <div key={x.l} className="rounded-[10px] border border-line bg-canvas p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{x.l}</p><p className="mt-1 text-base font-semibold text-ink-900">{x.v}</p></div>
              ))}
            </div>
            <div>
              <h4 className="mb-1.5 text-sm font-semibold text-ink-900">Recent attendance</h4>
              {activity.attendance.length === 0 ? <p className="text-xs text-muted">No attendance marked yet.</p> : (
                <div className="flex flex-wrap gap-1.5">
                  {activity.attendance.map((a: any) => (
                    <span key={a.id} className="inline-flex flex-col rounded-[8px] border border-line px-2 py-1 text-[10px] text-muted"><span className="font-mono">{fmtDate(a.work_date).slice(0, 6)}</span><Badge tone={toneForStatus(a.status)}>{humanize(a.status)}</Badge></span>
                  ))}
                </div>
              )}
            </div>
            {activity.discounts.length > 0 && (
              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-ink-900">Discount activity</h4>
                <ul className="divide-y divide-line rounded-[10px] border border-line text-xs">
                  {activity.discounts.map((d: any) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2"><span>{d.invoice_number} · {d.type === "PERCENT" ? `${d.value / 100}%` : inr(d.value)} · {d.reason ?? "-"}</span><Badge tone={toneForStatus(d.status)}>{humanize(d.status)}</Badge></li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h4 className="mb-1.5 text-sm font-semibold text-ink-900">Audit trail ({activity.summary.auditEvents} events)</h4>
              {activity.logs.length === 0 ? <p className="text-xs text-muted">No activity recorded for this employee's login yet.</p> : (
                <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-[10px] border border-line text-xs">
                  {activity.logs.map((l: any) => (
                    <li key={l.id} className="px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-ink-800">{humanize(l.event_type)}</span><span className="text-muted">{fmtDateTime(l.created_at)}</span></div>
                      <div className="mt-0.5 text-[11px] text-muted">{l.entity_type}{l.entity_id ? ` · ${String(l.entity_id).slice(0, 8)}` : ""}{l.metadata && Object.keys(l.metadata).length ? ` · ${JSON.stringify(l.metadata).slice(0, 140)}` : ""}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Roles & permissions reference */}
      <Modal open={rolesModal} onClose={() => setRolesModal(false)} title="Roles & permissions" subtitle="Permissions are enforced on the server for every request - hiding buttons is not the only protection." size="xl">
        <div className="grid gap-3 md:grid-cols-2">
          {roles.filter((r) => r.code !== "platform_admin").map((r) => (
            <div key={r.id} className="rounded-[10px] border border-line p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-ink-900">{r.name}</h4>
                <Badge tone={r.scope === "tenant" ? "teal" : "slate"}>{r.scope === "tenant" ? "Company-wide" : "Branch"}</Badge>
              </div>
              <p className="mt-0.5 text-[11px] text-muted">{r.description}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {(r.permissions ?? []).map((p: any) => (
                  <span key={p.code} className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-600" title={p.description}>{p.code}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
