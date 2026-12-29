import { useCallback, useEffect, useState } from "react";
import { KeyRound, Pencil, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { errorMessage, get, patch, post } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { Badge, Button, Card, ErrorBanner, Field, InfoNote, Input, LoadingBlock, Modal, Select, TableWrap, Td, Th, Toggle } from "../../components/ui";
import { CopyButton, fmtDate, roleLabel } from "./shared";

const ROLE_TONE: Record<string, "dark" | "teal" | "blue" | "violet" | "amber"> = { platform_owner: "dark", platform_admin: "teal", sales: "blue", onboarding_team: "violet", support: "amber" };

export default function PlatformTeam() {
  const { me } = useAuth();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    get("/api/platform/users").then(setData).catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const roles: any[] = data?.platformRoles ?? [];
  const roleLabelOf = (code: string) => roles.find((r) => r.code === code)?.name ?? roleLabel(code);

  // Create staff
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", platformRole: "sales" });
  const [created, setCreated] = useState<any>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  const createStaff = async () => {
    setCreateError(null);
    if (form.name.trim().length < 2) { setCreateError("Enter the staff member's name."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setCreateError("Enter a valid email address."); return; }
    setBusy("create");
    try {
      const res = await post("/api/platform/users", { name: form.name.trim(), email: form.email.trim(), platformRole: form.platformRole });
      setNewOpen(false);
      setCreated(res);
      setForm({ name: "", email: "", platformRole: "sales" });
      load();
    } catch (e) { setCreateError(errorMessage(e)); } finally { setBusy(null); }
  };

  // Edit staff
  const [edit, setEdit] = useState<any>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const saveEdit = async () => {
    if (!edit) return;
    setEditError(null);
    setBusy("edit");
    try {
      await patch(`/api/platform/users/${edit.id}`, { name: edit.name, platformRole: edit.platformRole, isActive: edit.isActive });
      setEdit(null);
      setMsg("Staff account updated.");
      load();
    } catch (e) { setEditError(errorMessage(e)); } finally { setBusy(null); }
  };

  const sendActivation = async (u: any) => {
    setBusy(`act-${u.id}`);
    setError(null);
    setMsg(null);
    try {
      const res = await post(`/api/platform/users/${u.id}/activation`);
      setCreated({ user: { name: u.name, email: u.email, platformRole: u.platformRole }, activation: res.activation });
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(null); }
  };

  if (!data && !error) return <LoadingBlock label="Loading platform team…" />;
  const staff: any[] = data?.platformStaff ?? [];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink-900">Platform team & roles</h2>
          <p className="mt-0.5 max-w-3xl text-[12.5px] text-muted">KAROBIX staff accounts and their platform permissions. Platform staff never receive restaurant roles, and restaurant users never receive platform access.</p>
        </div>
        <Button onClick={() => { setCreateError(null); setNewOpen(true); }} icon={<Plus className="h-4 w-4" />}>Add platform staff</Button>
      </div>
      {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
      {msg && <div className="mb-3"><InfoNote tone="success">{msg}</InfoNote></div>}

      <Card className="mb-4">
        <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
          <h3 className="text-sm font-bold text-ink-900">Platform staff ({staff.length})</h3>
          <span className="text-[12px] text-muted">{data.restaurantUsersCount} restaurant user accounts are managed inside each restaurant.</span>
        </div>
        <TableWrap>
          <thead className="bg-canvas"><tr><Th>Name</Th><Th>Email</Th><Th>Platform role</Th><Th>Status</Th><Th>MFA</Th><Th>Last sign-in</Th><Th /></tr></thead>
          <tbody className="divide-y divide-line">
            {staff.map((u: any) => (
              <tr key={u.id}>
                <Td><span className="font-medium text-ink-900">{u.name}</span>{u.id === me?.user.id && <Badge tone="teal" className="ml-1.5">You</Badge>}</Td>
                <Td className="text-[12.5px]">{u.email}</Td>
                <Td><Badge tone={ROLE_TONE[u.platformRole] ?? "slate"}>{roleLabelOf(u.platformRole)}</Badge></Td>
                <Td><Badge tone={u.isActive ? "green" : "red"} dot>{u.isActive ? "Active" : "Disabled"}</Badge></Td>
                <Td><Badge tone={u.mfaEnabled ? "green" : "slate"}>{u.mfaEnabled ? "On" : "Off"}</Badge></Td>
                <Td className="whitespace-nowrap text-[12px] text-muted">{u.lastLoginAt ? fmtDate(u.lastLoginAt) : "Never"}</Td>
                <Td>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setEditError(null); setEdit({ id: u.id, name: u.name, email: u.email, platformRole: u.platformRole, isActive: u.isActive }); }}>Edit</Button>
                    {u.isActive && <Button size="sm" variant="ghost" loading={busy === `act-${u.id}`} onClick={() => sendActivation(u)} icon={<KeyRound className="h-3.5 w-3.5" />}>Activation link</Button>}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {roles.map((r) => (
          <Card key={r.code} className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ink-900">{r.name}</h3>
              <Badge tone={ROLE_TONE[r.code] ?? "slate"}>{r.code === "platform_owner" ? "Global access" : "Scoped"}</Badge>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{r.description}</p>
            <ul className="mt-2 flex flex-wrap gap-1">
              {(r.permissions ?? []).filter((p: string) => p !== "platform.manage").map((p: string) => <li key={p} className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[10.5px] text-ink-700 ring-1 ring-line">{p}</li>)}
            </ul>
          </Card>
        ))}
      </div>

      {/* Create staff modal */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Add platform staff" subtitle="The new staff member receives a single-use activation link to set their own password. No password is created or shared here." size="md">
        <div className="space-y-3">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} /></Field>
          <Field label="Work email" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} maxLength={160} /></Field>
          <Field label="Platform role" required>
            <Select value={form.platformRole} onChange={(e) => setForm({ ...form, platformRole: e.target.value })}>
              {roles.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
            </Select>
          </Field>
          {form.platformRole && <InfoNote tone="info">{roles.find((r) => r.code === form.platformRole)?.description}</InfoNote>}
          {createError && <InfoNote tone="warning">{createError}</InfoNote>}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setNewOpen(false)}>Cancel</Button><Button loading={busy === "create"} onClick={createStaff} icon={<UserPlus className="h-4 w-4" />}>Create staff account</Button></div>
        </div>
      </Modal>

      {/* Activation link modal */}
      <Modal open={!!created} onClose={() => setCreated(null)} title="Account activation" subtitle={created ? `${created.user?.name} · ${created.user?.email}` : undefined} size="md">
        {created && (
          <div className="space-y-3">
            <InfoNote tone={created.activation?.emailSent ? "success" : "warning"}>
              {created.activation?.emailSent
                ? "Activation email sent. The link below is shown once for your records — share it only with the staff member."
                : created.activation?.emailConfigured
                  ? "Email was not sent. Copy the single-use activation link below and share it securely."
                  : "Email delivery is not configured on this server. Copy the single-use activation link below and share it securely."}
            </InfoNote>
            <div className="rounded-[10px] border border-line bg-canvas p-3">
              <p className="text-[11.5px] font-semibold text-muted">Single-use activation link · expires {fmtDate(created.activation?.expiresAt)}</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-[11.5px] text-ink-800">{created.activation?.activationUrl}</code>
                <CopyButton value={created.activation?.activationUrl ?? ""} />
              </div>
            </div>
            <p className="flex items-start gap-2 text-[12px] leading-relaxed text-muted"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> The link sets the password and expires automatically. If it expires, issue a new activation link from this page.</p>
            <div className="flex justify-end"><Button onClick={() => setCreated(null)}>Done</Button></div>
          </div>
        )}
      </Modal>

      {/* Edit modal */}
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit platform staff" size="md">
        {edit && (
          <div className="space-y-3">
            <Field label="Full name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={80} /></Field>
            <Field label="Email"><Input value={edit.email} disabled /></Field>
            <Field label="Platform role">
              <Select value={edit.platformRole} onChange={(e) => setEdit({ ...edit, platformRole: e.target.value })}>
                {roles.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
              </Select>
            </Field>
            <Toggle checked={edit.isActive} onChange={(v) => setEdit({ ...edit, isActive: v })} label="Account is active" hint="Disabled staff cannot sign in" />
            {editError && <InfoNote tone="warning">{editError}</InfoNote>}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy === "edit"} onClick={saveEdit}>Save changes</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
