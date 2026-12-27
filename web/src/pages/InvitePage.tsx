import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, KeyRound } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Brand } from "../components/Brand";
import { Button, Card, Field, InfoNote, Input, LoadingBlock } from "../components/ui";

export default function InvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { refresh, landingPath } = useAuth();
  const [info, setInfo] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    get(`/api/invitations/${token}`)
      .then((res) => setInfo(res.invitation))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [token]);

  const submit = async () => {
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return setError("Use at least one letter and one number.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setError(null);
    setBusy(true);
    try {
      await post(`/api/invitations/${token}/accept`, { password });
      const me = await refresh();
      navigate(me ? landingPath() : "/dashboard", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pos-auth flex min-h-screen items-center justify-center bg-canvas p-4">
      <Card className="w-full max-w-md p-6">
        <Brand subtitle="Staff invitation" />
        {loading ? (
          <div className="mt-4"><LoadingBlock label="Checking your invitation…" /></div>
        ) : !info ? (
          <div className="mt-4 space-y-3">
            <InfoNote tone="warning">{error ?? "This invitation link is not valid."}</InfoNote>
            <Button variant="secondary" onClick={() => navigate("/login")}>Go to sign in</Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="flex items-start gap-3 rounded-[10px] border border-line bg-canvas p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-brand-100 text-brand-700"><KeyRound className="h-4 w-4" /></span>
              <div className="min-w-0">
                <h1 className="text-base font-semibold text-ink-900">{info.isOwner ? `Activate ${info.tenantName}` : `Welcome, ${info.employeeName}`}</h1>
                <p className="text-xs text-muted">
                  {info.isOwner
                    ? <>Set your owner password for <strong>{info.tenantName}</strong>. Sign in with this email after activation.</>
                    : <>Join <strong>{info.tenantName}</strong> as {info.roleName ?? "staff"}.</>}
                </p>
                <p className="mt-1 truncate text-xs text-muted">{info.email}</p>
              </div>
            </div>
            <InfoNote>Set your own password. Nobody else can see it. The link works once and expires on {String(info.expiresAt).slice(0, 10)}.</InfoNote>
            <Field label="New password" required hint="At least 8 characters with a letter and a number.">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </Field>
            <Field label="Confirm password" required>
              <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            </Field>
            {error && <InfoNote tone="warning">{error}</InfoNote>}
            <Button block loading={busy} onClick={submit} icon={<CheckCircle2 className="h-4 w-4" />}>{info.isOwner ? "Activate my workspace" : "Create my login"}</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
