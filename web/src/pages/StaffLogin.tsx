import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, ChefHat, Lock, Mail, UtensilsCrossed } from "lucide-react";
import { BRAND, legalFooter } from "../config";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, Field, InfoNote, Input, Spinner } from "../components/ui";

interface DemoAccount { name: string; email: string; password: string; role: string; roleLabel: string; branch: string }

/** Shared sign-in screen for KAROBIX Go (/go/login) and KAROBIX Kitchen (/kitchen/login). */
export default function StaffLogin({ mode }: { mode: "go" | "kitchen" }) {
  const isGo = mode === "go";
  const { me, loading, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);

  const requiredPerm = isGo ? "go.access" : "kot.view";
  const home = isGo ? "/go/tables" : "/kitchen/board";

  useEffect(() => {
    if (!loading && me && me.permissions.includes(requiredPerm)) navigate(home, { replace: true });
  }, [loading, me, requiredPerm, home, navigate]);

  useEffect(() => {
    get("/api/demo/accounts").then((res) => {
      if (!res.enabled) return;
      const roles = isGo ? ["waiter"] : ["kitchen"];
      setAccounts((res.accounts ?? []).filter((a: DemoAccount) => roles.includes(a.role)));
    }).catch(() => {});
  }, [isGo]);

  const doLogin = async (loginEmail: string, loginPassword: string, key: string) => {
    setError(null);
    setBusy(key);
    try {
      await post("/api/auth/login", { email: loginEmail, password: loginPassword });
      const next = await refresh();
      if (!next) throw new Error("Could not load your profile.");
      if (!next.permissions.includes(requiredPerm)) {
        await logout();
        setError(
          isGo
            ? "This account does not have waiter access. Use a waiter account or open the main dashboard."
            : "This account does not have kitchen access. Use a kitchen account or open the main dashboard.",
        );
        return;
      }
      navigate(home, { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return setError("Enter your email and password.");
    doLogin(email.trim(), password, "form");
  };

  const Icon = isGo ? UtensilsCrossed : ChefHat;

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-b from-canvas to-primary-soft/70 px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex flex-col items-center text-center">
          <img src="/logo.svg" alt="" className="h-16 w-16 rounded-[20px] shadow-lg shadow-brand-900/15" />
          <div className="mt-3 flex items-baseline gap-1.5">
            <span className="text-xl font-extrabold tracking-[0.09em] text-ink-900">{BRAND.name}</span>
            <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-extrabold uppercase tracking-[0.1em] text-brand-700 shadow-sm ring-1 ring-line">{isGo ? "Go" : "Kitchen"}</span>
          </div>
          <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{isGo ? "Mobile waiter and employee app" : "Kitchen display and KOT"}</p>
        </div>

        <div className="rounded-[26px] border border-line bg-white p-5 shadow-xl shadow-ink-900/5 sm:p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-soft text-brand-700"><Icon className="h-[19px] w-[19px]" /></span>
            <div>
              <h1 className="text-base font-bold text-ink-900">{isGo ? "Waiter sign in" : "Kitchen sign in"}</h1>
              <p className="text-[11px] text-muted">Use the login your restaurant manager gave you.</p>
            </div>
          </div>
          <form onSubmit={onSubmit} className="space-y-3.5">
            <Field label="Email">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input type="email" autoComplete="email" inputMode="email" placeholder="you@restaurant.in" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" />
              </div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" />
              </div>
            </Field>
            {error && <InfoNote tone="warning">{error}</InfoNote>}
            <Button type="submit" block size="lg" loading={busy === "form"} icon={<ArrowRight className="h-4 w-4" />}>Sign in</Button>
          </form>

          {accounts.length > 0 && (
            <div className="mt-5 rounded-2xl border border-line bg-canvas p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-muted">Demo {isGo ? "waiters" : "kitchen staff"} · password Demo@1234</div>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {accounts.map((a) => (
                  <button
                    key={a.email}
                    type="button"
                    disabled={busy !== null}
                    onClick={() => doLogin(a.email, a.password, a.email)}
                    className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2 text-left text-xs font-semibold text-ink-700 hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
                  >
                    <span className="truncate">{a.name}</span>
                    {busy === a.email ? <Spinner className="h-3 w-3" /> : <span className="text-[10px] font-medium text-muted">Use</span>}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted/80">Demo accounts are shown only while demo mode is enabled on the server.</p>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 text-xs">
            <Link to="/login" className="inline-flex items-center gap-1 text-muted hover:text-ink-800"><ArrowLeft className="h-3.5 w-3.5" /> Staff sign in</Link>
            <Link to={isGo ? "/kitchen/login" : "/go/login"} className="font-bold text-brand-700 hover:underline">{isGo ? BRAND.kitchenName : BRAND.goName}</Link>
          </div>
        </div>

        {isGo && (
          <p className="mt-4 text-center text-[11px] leading-relaxed text-muted">
            Tip: open this page in Chrome on Android and choose <span className="font-semibold text-ink-700">Install app</span> or <span className="font-semibold text-ink-700">Add to Home screen</span> to install {BRAND.goName}. It keeps working when the network drops.
          </p>
        )}
        <p className="mt-4 text-center text-[10px] leading-relaxed text-muted/80">{BRAND.tagline} · {legalFooter()}</p>
      </div>
    </div>
  );
}
