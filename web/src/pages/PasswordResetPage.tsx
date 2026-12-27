import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, KeyRound, Mail } from "lucide-react";
import { errorMessage, get, post } from "../lib/api";
import { fmtDateTime } from "../lib/format";
import { BRAND, CONTACT_EMAIL, MARKETING_SITE_ORIGIN } from "../config";
import { Brand } from "../components/Brand";
import { Button, Card, Field, InfoNote, Input, LoadingBlock } from "../components/ui";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pos-auth flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <a href={MARKETING_SITE_ORIGIN} className="mb-5 inline-flex items-center text-xs font-semibold text-muted hover:text-ink-900">← Back to KAROBIX website</a>
        <div className="mb-6 flex justify-center"><Brand size="lg" subtitle={BRAND.tagline} /></div>
        <Card className="p-6 sm:p-7">{children}</Card>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
          Need help? Contact <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 hover:underline">{CONTACT_EMAIL}</a>.
        </p>
      </div>
    </div>
  );
}

export default function PasswordResetPage() {
  const { token } = useParams();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const [loading, setLoading] = useState(!!token);
  const [resetInfo, setResetInfo] = useState<{ recipientName: string; emailMasked: string; expiresAt: string } | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    let live = true;
    (async () => {
      try {
        const res = await get(`/api/auth/reset-password/${encodeURIComponent(token)}`);
        if (live) setResetInfo(res.reset);
      } catch (e) {
        if (live) setTokenError(errorMessage(e));
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => { live = false; };
  }, [token]);

  const requestReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSentMessage(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    try {
      const res = await post("/api/auth/forgot-password", { email: email.trim() });
      setSentMessage(res.message ?? "Check your email for the next step.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return setError("Password must be at least 8 characters and include a letter and a number.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    try {
      await post(`/api/auth/reset-password/${encodeURIComponent(token ?? "")}`, { password });
      setDone(true);
      setPassword("");
      setConfirm("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (token) {
    if (loading) return <Shell><LoadingBlock label="Checking your reset link…" /></Shell>;
    if (done) {
      return (
        <Shell>
          <h1 className="text-xl font-bold tracking-tight text-ink-900">Password updated</h1>
          <p className="mt-1.5 text-sm text-muted">Your password was changed and all existing sessions were signed out.</p>
          <Link to="/login" className="mt-5 block"><Button block size="lg" icon={<ArrowRight className="h-4 w-4" />}>Sign in with your new password</Button></Link>
        </Shell>
      );
    }
    if (tokenError || !resetInfo) {
      return (
        <Shell>
          <h1 className="text-xl font-bold tracking-tight text-ink-900">This reset link cannot be used</h1>
          <InfoNote tone="warning">{tokenError ?? "This password reset link is not valid."}</InfoNote>
          <Link to="/forgot-password" className="mt-5 block"><Button block icon={<ArrowRight className="h-4 w-4" />}>Request a new link</Button></Link>
          <Link to="/login" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</Link>
        </Shell>
      );
    }
    return (
      <Shell>
        <h1 className="text-xl font-bold tracking-tight text-ink-900">Choose a new password</h1>
        <p className="mt-1.5 text-sm text-muted">For {resetInfo.recipientName} ({resetInfo.emailMasked}). This link expires {fmtDateTime(resetInfo.expiresAt)}.</p>
        <form onSubmit={submitReset} className="mt-5 space-y-4">
          <Field label="New password" required hint="At least 8 characters, with a letter and a number.">
            <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </Field>
          <Field label="Confirm new password" required>
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" />
          </Field>
          {error && <InfoNote tone="warning">{error}</InfoNote>}
          <Button type="submit" block size="lg" loading={busy} icon={<KeyRound className="h-4 w-4" />}>Update password</Button>
        </form>
        <Link to="/login" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-xl font-bold tracking-tight text-ink-900">Forgot your password?</h1>
      <p className="mt-1.5 text-sm text-muted">Enter the email for your KAROBIX account. If an active account matches it, we will send a single-use link to choose a new password.</p>
      {sentMessage ? (
        <>
          <div className="mt-5"><InfoNote tone="info">{sentMessage}</InfoNote></div>
          <Link to="/login" className="mt-5 block"><Button block variant="secondary" icon={<ArrowLeft className="h-4 w-4" />}>Back to sign in</Button></Link>
          <button type="button" onClick={() => { setSentMessage(null); setEmail(""); }} className="mt-3 w-full text-center text-xs font-semibold text-brand-700 hover:underline">Use a different email</button>
        </>
      ) : (
        <form onSubmit={requestReset} className="mt-5 space-y-4">
          <Field label="Work email" required>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input type="email" autoComplete="email" placeholder="you@restaurant.in" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" />
            </div>
          </Field>
          {error && <InfoNote tone="warning">{error}</InfoNote>}
          <Button type="submit" block size="lg" loading={busy} icon={<ArrowRight className="h-4 w-4" />}>Send reset link</Button>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink-900"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</Link>
        </form>
      )}
    </Shell>
  );
}
