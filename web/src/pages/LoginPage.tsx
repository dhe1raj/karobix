import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, ChefHat, CloudOff, Lock, Mail, ShieldCheck, Sparkles, UtensilsCrossed } from "lucide-react";
import { BRAND, CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, legalFooter } from "../config";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, Field, InfoNote, Input, Spinner } from "../components/ui";
import { Brand } from "../components/Brand";

interface DemoAccount { name: string; email: string; password: string; role: string; roleLabel: string; branch: string }

const DEMO_GROUPS: { label: string; roles: string[]; hint: string }[] = [
  { label: "Owners & managers", roles: ["owner", "branch_manager"], hint: "Full dashboard, approvals, analytics" },
  { label: "Billing counter", roles: ["cashier"], hint: "Orders, invoices, payments, refund requests" },
  { label: "Waiters", roles: ["waiter"], hint: "KAROBIX Go waiter app" },
  { label: "Kitchen", roles: ["kitchen"], hint: "KAROBIX Kitchen display" },
  { label: "Inventory", roles: ["inventory_manager"], hint: "Stock, recipes, suppliers" },
];

const TRUST = [
  { icon: ShieldCheck, text: "Role-based access for every staff member" },
  { icon: CloudOff, text: "KAROBIX Go waiter orders keep working offline" },
  { icon: Lock, text: "Each restaurant's data is kept separate" },
];

/** Only allow same-origin app paths as a post-login destination. */
function safeFrom(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value === "/login" || value === "/app" || value === "/" || value.startsWith("/login?") || value.startsWith("/reset-password")) return null;
  return value;
}

export default function LoginPage() {
  const { me, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = safeFrom((location.state as { from?: unknown } | null)?.from);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [demo, setDemo] = useState<{ enabled: boolean; accounts: DemoAccount[]; publicDemo: boolean }>({ enabled: false, accounts: [], publicDemo: false });

  useEffect(() => {
    document.title = "Sign in | KAROBIX";
    return () => { document.title = "KAROBIX | Restaurant operating system for Indian restaurants"; };
  }, []);

  useEffect(() => {
    if (!loading && me) navigate(from ?? "/app", { replace: true });
  }, [loading, me, from, navigate]);

  useEffect(() => {
    get("/api/demo/accounts").then((res) => setDemo({ enabled: !!res.enabled, accounts: res.accounts ?? [], publicDemo: !!res.publicDemo })).catch(() => {});
  }, []);

  const doLogin = async (loginEmail: string, loginPassword: string, key: string) => {
    setError(null);
    setBusy(key);
    try {
      const res = await post("/api/auth/login", { email: loginEmail, password: loginPassword });
      if (res?.mfaRequired && res?.challengeToken) {
        // Password accepted, but a second factor is required before a session is created.
        setMfaChallenge(res.challengeToken);
        setMfaCode("");
        return;
      }
      await refresh();
      navigate(from ?? "/app", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const onVerifyMfa = async (e: FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    const code = mfaCode.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError(null);
    setBusy("mfa");
    try {
      await post("/api/auth/mfa/verify", { challengeToken: mfaChallenge, code });
      await refresh();
      navigate(from ?? "/app", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const cancelMfa = () => {
    setMfaChallenge(null);
    setMfaCode("");
    setError(null);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    doLogin(email.trim(), password, "form");
  };

  return (
    <div className="pos-auth min-h-screen bg-white lg:grid lg:grid-cols-[1.02fr_1fr]">
      {/* Brand panel: identity, one plain promise and the three things staff and owners care about. No marketing pitch. */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-canvas px-10 py-10 text-ink-900 lg:flex xl:px-14">
        <div>
          <Brand size="lg" subtitle={BRAND.tagline} />
          <h1 className="mt-14 max-w-[13ch] font-display text-[44px] font-semibold leading-[1.04] tracking-[-0.025em] text-ink-900 xl:text-[54px]">
            Your restaurant. <span className="text-brand-600">One operating system.</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink-600">
            Sign in to take orders, run the kitchen, bill guests, record payments, track stock and read the day's numbers in one place.
          </p>
          <ul className="mt-9 space-y-3">
            {TRUST.map((t) => (
              <li key={t.text} className="flex items-center gap-3 text-[13.5px] font-medium text-ink-700">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-primary-soft text-brand-700">
                  <t.icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                {t.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-10 flex flex-col gap-2 text-[11px] font-medium text-muted">
          <span className="flex flex-wrap gap-x-5 gap-y-1">
            <span>Counter, waiter, kitchen and owner views</span>
            <span>GST-ready invoices</span>
          </span>
          <span>{legalFooter()}</span>
        </div>
      </section>

      {/* Sign-in panel */}
      <section className="flex min-h-screen flex-col justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="pos-auth-card mx-auto w-full max-w-md">
          <div className="mb-7 lg:hidden"><Brand size="lg" subtitle={BRAND.tagline} /></div>
          <p className="text-[12px] font-semibold text-brand-700">KAROBIX workspace</p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-900 sm:text-[28px]">Sign in</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">One sign-in for owners, managers, cashiers, kitchen and inventory staff. You go straight to your own work screen.</p>

          {mfaChallenge ? (
            <form onSubmit={onVerifyMfa} className="mt-6 space-y-4" noValidate>
              <InfoNote tone="info">Two-factor verification is on for this account. Enter the 6-digit code from your authenticator app to finish signing in.</InfoNote>
              <Field label="Authentication code" required>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <Input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={6}
                    placeholder="123456"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                    className="pl-9 tracking-[0.3em]"
                  />
                </div>
              </Field>
              {error && <div role="alert"><InfoNote tone="warning">{error}</InfoNote></div>}
              <Button type="submit" block size="lg" loading={busy === "mfa"} icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>
                Verify and sign in
              </Button>
              <button type="button" onClick={cancelMfa} className="block w-full text-center text-xs font-semibold text-brand-700 hover:underline">Use a different account</button>
            </form>
          ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <Field label="Work email" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input type="email" autoComplete="email" autoFocus placeholder="you@restaurant.in" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" />
              </div>
            </Field>
            <Field label="Password" required>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <Input type="password" autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" />
              </div>
            </Field>
            <div className="-mt-2 text-right">
              <Link to="/forgot-password" className="text-xs font-semibold text-brand-700 hover:underline">Forgot password?</Link>
            </div>
            {from && <InfoNote tone="info">Sign in to continue to the page you asked for.</InfoNote>}
            {error && <div role="alert"><InfoNote tone="warning">{error}</InfoNote></div>}
            <Button type="submit" block size="lg" loading={busy === "form"} icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}>
              Sign in
            </Button>
          </form>
          )}

          <div className="mt-5 text-xs leading-relaxed text-muted">
            {demo.publicDemo ? (
              <span>Want {BRAND.name} for your restaurant? <Link to="/contact" className="font-bold text-brand-700 hover:underline">Talk to us</Link>.</span>
            ) : (
              <span>{BRAND.name} workspaces are set up by our team. <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold text-brand-700 hover:underline">Contact {CONTACT_EMAIL}</a> to arrange onboarding.</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <Link to="/go/login" className="inline-flex items-center gap-1.5 hover:text-ink-800"><UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" /> {BRAND.goName} login</Link>
            <Link to="/kitchen/login" className="inline-flex items-center gap-1.5 hover:text-ink-800"><ChefHat className="h-3.5 w-3.5" aria-hidden="true" /> {BRAND.kitchenName} login</Link>
          </div>

          {demo.enabled && demo.accounts.length > 0 && (
            <div className="mt-8 rounded-[10px] border border-line bg-canvas p-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-ink-900"><Sparkles className="h-4 w-4 text-brand-500" aria-hidden="true" /> {demo.publicDemo ? "Synthetic-data demo - sample accounts" : "Demo mode - sample accounts"}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  Demo Restaurant (Hyderabad Main Branch). All data is sample data. Shared password: <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px] text-ink-700 ring-1 ring-line">Demo@1234</code>
                </p>
              </div>
              <div className="mt-3 space-y-3">
                {DEMO_GROUPS.map((g) => {
                  const accounts = demo.accounts.filter((a) => g.roles.includes(a.role));
                  if (!accounts.length) return null;
                  return (
                    <div key={g.label}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <span className="text-[12px] font-bold text-muted">{g.label}</span>
                        <span className="text-[10px] text-muted/80">{g.hint}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {accounts.slice(0, 4).map((a) => (
                          <button
                            key={a.email}
                            type="button"
                            disabled={busy !== null}
                            onClick={() => doLogin(a.email, a.password, a.email)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800 disabled:opacity-50"
                            title={`${a.name} · ${a.roleLabel} · ${a.branch}`}
                          >
                            {busy === a.email ? <Spinner className="h-3 w-3" /> : null}
                            {a.name.split(" ")[0]} <span className="text-[10px] font-normal text-muted">· {a.roleLabel}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <p className="mt-5 text-center text-[11px] leading-relaxed text-muted">Need help? Email <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 hover:underline">{CONTACT_EMAIL}</a> or call <a href={CONTACT_PHONE_HREF} className="font-semibold text-brand-700 hover:underline">{CONTACT_PHONE}</a>.</p>
          <p className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[11px] text-muted">
            <a href="https://karobix.in" className="font-semibold hover:text-ink-900">karobix.in</a>
            <span aria-hidden="true">·</span>
            <a href="https://demo.karobix.in" className="font-semibold hover:text-ink-900">Guided product demo</a>
          </p>
          <p className="mt-2 text-center text-[10px] leading-relaxed text-muted/80 lg:hidden">{legalFooter()}</p>
        </div>
      </section>
    </div>
  );
}
