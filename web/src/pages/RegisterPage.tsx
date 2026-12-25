import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { errorMessage, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { BRAND, legalFooter } from "../config";
import { Brand } from "../components/Brand";
import { Button, Field, InfoNote, Input } from "../components/ui";

export default function RegisterPage() {
  const { me, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!loading && me) navigate(me.tenant || me.isPlatformAdmin ? "/app" : "/onboarding", { replace: true });
  }, [loading, me, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) return setError("Enter your full name.");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError("Enter a valid email address.");
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) return setError("Password must be at least 8 characters and include a letter and a number.");
    if (form.password !== form.confirm) return setError("The passwords do not match.");
    setBusy(true);
    try {
      await post("/api/auth/register", { name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined, password: form.password });
      await refresh();
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-3 inline-flex items-center text-xs font-semibold text-muted hover:text-ink-900">← Back to KAROBIX website</Link>
        <div className="mb-5 flex justify-center"><Brand subtitle={BRAND.tagline} /></div>
        <div className="rounded-[10px] border border-line bg-white p-6 shadow-sm sm:p-7">
          <h1 className="text-xl font-bold tracking-tight text-ink-900">Create your {BRAND.name} account</h1>
          <p className="mt-1 text-sm text-muted">Start with your business details and first branch. You can add more branches and staff later.</p>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="Your full name" required><Input value={form.name} onChange={set("name")} placeholder="e.g. Ananya Rao" autoComplete="name" /></Field>
            <Field label="Work email" required><Input type="email" value={form.email} onChange={set("email")} placeholder="owner@restaurant.in" autoComplete="email" /></Field>
            <Field label="Phone" hint="Optional - used on invoices and for account recovery."><Input value={form.phone} onChange={set("phone")} placeholder="+91 98xxx xxxxx" autoComplete="tel" /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Password" required hint="8+ characters with a letter and a number."><Input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" /></Field>
              <Field label="Confirm password" required><Input type="password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" /></Field>
            </div>
            {error && <InfoNote tone="warning">{error}</InfoNote>}
            <Button type="submit" block size="lg" loading={busy}>Create account</Button>
          </form>
          <p className="mt-5 text-center text-xs text-muted">
            Already have an account? <Link to="/login" className="font-semibold text-brand-700 hover:underline">Sign in</Link>
          </p>
        </div>
        <p className="mt-4 text-center text-[11px] text-muted">Passwords are hashed with Argon2id. No card data is ever stored.</p>
        <p className="mt-1 text-center text-[10px] text-muted/80">{BRAND.tagline} · {legalFooter()}</p>
      </div>
    </div>
  );
}
