import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BarChart3, ChefHat, ClipboardCheck, CloudOff, Lock, Mail, ShieldCheck, Soup, Sparkles, UtensilsCrossed } from "lucide-react";
import { BRAND, CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, MARKETING_SITE_ORIGIN, legalFooter } from "../config";
import { errorMessage, get, post } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, Field, InfoNote, Input, Spinner } from "../components/ui";
import { Brand } from "../components/Brand";

interface DemoAccount { name: string; email: string; password: string; role: string; roleLabel: string; branch: string }

const FEATURES = [
  { icon: UtensilsCrossed, title: "Waiter app that works offline", text: "Take orders at the table on any Android phone. Orders sync the moment the network returns." },
  { icon: Soup, title: "Kitchen display & KOT routing", text: "Items go straight to the right station - main kitchen, beverages, desserts or bakery." },
  { icon: ClipboardCheck, title: "Billing, payments & GST invoices", text: "Split payments, discounts with approval, refunds with credit notes and printable invoices." },
  { icon: BarChart3, title: "Live owner analytics", text: "Sales, payments, stock and staff performance calculated from real transaction records." },
];

const DEMO_GROUPS: { label: string; roles: string[]; hint: string }[] = [
  { label: "Owners & managers", roles: ["owner", "branch_manager"], hint: "Full dashboard, approvals, analytics" },
  { label: "Billing counter", roles: ["cashier"], hint: "Orders, invoices, payments, refund requests" },
  { label: "Waiters", roles: ["waiter"], hint: "KAROBIX Go waiter app" },
  { label: "Kitchen", roles: ["kitchen"], hint: "KAROBIX Kitchen display" },
  { label: "Inventory", roles: ["inventory_manager"], hint: "Stock, recipes, suppliers" },
];

export default function LoginPage() {
  const { me, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<{ enabled: boolean; accounts: DemoAccount[]; publicDemo: boolean }>({ enabled: false, accounts: [], publicDemo: false });

  useEffect(() => {
    if (!loading && me) navigate("/app", { replace: true });
  }, [loading, me, navigate]);

  useEffect(() => {
    get("/api/demo/accounts").then((res) => setDemo({ enabled: !!res.enabled, accounts: res.accounts ?? [], publicDemo: !!res.publicDemo })).catch(() => {});
  }, []);

  const doLogin = async (loginEmail: string, loginPassword: string, key: string) => {
    setError(null);
    setBusy(key);
    try {
      await post("/api/auth/login", { email: loginEmail, password: loginPassword });
      await refresh();
      navigate("/app", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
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
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-canvas px-10 py-10 text-ink-900 lg:flex xl:px-14">
        <div className="pointer-events-none absolute right-0 top-0 h-64 w-64 rounded-full bg-primary-soft/40" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-48 w-48 rounded-full bg-primary-soft/30" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <Brand size="lg" subtitle={BRAND.tagline} />
          </div>
          <h1 className="mt-12 max-w-xl text-[34px] font-extrabold leading-[1.12] tracking-tight text-ink-900 xl:text-[42px]">
            Every Business.<br /><span className="text-brand-600">One Platform.</span>
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-600">
            {BRAND.shortTagline} Built for Indian businesses - GST invoices, kitchen stations, recipes, branches and staff permissions, all on one shared database.
          </p>
          <div className="mt-9 grid max-w-xl gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-3 rounded-[10px] border border-line bg-white p-3.5 shadow-[0_1px_3px_rgba(41,37,33,0.04)]">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-brand-700">
                  <f.icon className="h-[18px] w-[18px]" />
                </div>
                <div>
                  <div className="text-[13px] font-bold text-ink-900">{f.title}</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-muted">{f.text}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex max-w-xl flex-wrap gap-1.5">
            {BRAND.products.map((p) => (
              <span key={p.name} className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] font-semibold text-ink-600" title={p.text}>
                {p.name}{p.text.includes("future") ? " · soon" : ""}
              </span>
            ))}
          </div>
        </div>
        <div className="relative mt-10 flex flex-wrap gap-x-6 gap-y-2 text-[11px] font-medium text-muted">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-brand-500" /> Role-based access control</span>
          <span className="inline-flex items-center gap-1.5"><CloudOff className="h-3.5 w-3.5 text-brand-500" /> Offline-first waiter app</span>
          <span className="inline-flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 text-brand-500" /> Tenant-isolated data</span>
          <span className="w-full text-[10px] text-muted/80">{legalFooter()}</span>
        </div>
      </section>

      {/* Form panel */}
      <section className="flex min-h-screen flex-col justify-center px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto w-full max-w-md">
          <a href={MARKETING_SITE_ORIGIN} className="mb-5 inline-flex items-center text-xs font-semibold text-muted hover:text-ink-900">← Back to KAROBIX website</a>
          <div className="mb-6 lg:hidden"><Brand size="lg" subtitle={BRAND.tagline} /></div>
          <h2 className="text-2xl font-bold tracking-tight text-ink-900">Sign in to your workspace</h2>
          <p className="mt-1.5 text-sm text-muted">Owners, managers, cashiers, kitchen and inventory staff use the same sign-in.</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="Work email" required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input type="email" autoComplete="email" placeholder="you@restaurant.in" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" />
              </div>
            </Field>
            <Field label="Password" required>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Input type="password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" />
              </div>
            </Field>
            <div className="-mt-2 text-right">
              <Link to="/forgot-password" className="text-xs font-semibold text-brand-700 hover:underline">Forgot password?</Link>
            </div>
            {error && <InfoNote tone="warning">{error}</InfoNote>}
            <Button type="submit" block size="lg" loading={busy === "form"} icon={<ArrowRight className="h-4 w-4" />}>
              Sign in
            </Button>
          </form>

          <div className="mt-5 text-xs leading-relaxed text-muted">
            {demo.publicDemo ? (
              <span>Want {BRAND.name} for your restaurant? <Link to="/contact" className="font-bold text-brand-700 hover:underline">Talk to us</Link>.</span>
            ) : (
              <span>{BRAND.name} workspaces are set up by our team. <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold text-brand-700 hover:underline">Contact {CONTACT_EMAIL}</a> to arrange onboarding.</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <Link to="/go/login" className="inline-flex items-center gap-1.5 hover:text-ink-800"><UtensilsCrossed className="h-3.5 w-3.5" /> {BRAND.goName} login</Link>
            <Link to="/kitchen/login" className="inline-flex items-center gap-1.5 hover:text-ink-800"><ChefHat className="h-3.5 w-3.5" /> {BRAND.kitchenName} login</Link>
          </div>

          {demo.enabled && demo.accounts.length > 0 && (
            <div className="mt-8 rounded-[10px] border border-line bg-canvas p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-ink-900"><Sparkles className="h-4 w-4 text-brand-500" /> {demo.publicDemo ? "Synthetic-data demo - sample accounts" : "Demo mode - sample accounts"}</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    Demo Restaurant (Hyderabad Main Branch). All data is sample data. Shared password: <code className="rounded bg-white px-1 py-0.5 font-mono text-[10px] text-ink-700 ring-1 ring-line">Demo@1234</code>
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-3">
                {DEMO_GROUPS.map((g) => {
                  const accounts = demo.accounts.filter((a) => g.roles.includes(a.role));
                  if (!accounts.length) return null;
                  return (
                    <div key={g.label}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{g.label}</span>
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
              <p className="mt-3 text-[10px] leading-relaxed text-muted/80">
                {demo.publicDemo ? <>Public product demo with synthetic sample data only. Choose any demo role to explore KAROBIX.</> : <>Demo credentials are shown only when demo mode is on. Set <code className="font-mono">DEMO_MODE=false</code> on the server to hide them.</>}
              </p>
            </div>
          )}
          <p className="mt-5 text-center text-[11px] leading-relaxed text-muted">Need help? Email <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-brand-700 hover:underline">{CONTACT_EMAIL}</a> or call <a href={CONTACT_PHONE_HREF} className="font-semibold text-brand-700 hover:underline">{CONTACT_PHONE}</a>.</p>
          <p className="mt-3 text-center text-[10px] leading-relaxed text-muted/80 lg:hidden">{legalFooter()}</p>
        </div>
      </section>
    </div>
  );
}
