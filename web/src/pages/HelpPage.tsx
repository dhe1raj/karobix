import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BookOpen, HelpCircle, Search } from "lucide-react";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, MARKETING_SITE_ORIGIN } from "../config";
import { errorMessage, get } from "../lib/api";
import { Markdown } from "../components/Markdown";
import { Badge, Button, Card, EmptyState, ErrorBanner, Input, LoadingBlock, PageHeader, cx } from "../components/ui";

/** Context help button for page headers. Links to the Help Centre filtered by a context key. */
export function HelpLink({ context, label = "Help", className }: { context: string; label?: string; className?: string }) {
  return (
    <Link
      to={`/help?context=${encodeURIComponent(context)}`}
      className={cx("inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line-strong bg-white px-3 text-[13px] font-semibold text-ink-800 hover:bg-brand-50 hover:text-ink-900 sm:min-h-0 sm:h-9 sm:text-xs", className)}
    >
      <HelpCircle className="h-4 w-4 text-brand-600" /> {label}
    </Link>
  );
}

export default function HelpPage() {
  const [params, setParams] = useSearchParams();
  const context = params.get("context") ?? "";
  const [q, setQ] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [active, setActive] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async (query: string, ctx: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set("q", query.trim());
      if (ctx) qs.set("context", ctx);
      const res = await get(`/api/help/articles${qs.toString() ? `?${qs}` : ""}`);
      setItems(res.items ?? []);
      setCategories(res.categories ?? []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const openArticle = useCallback(async (slug: string) => {
    try {
      const res = await get(`/api/help/articles/${slug}`);
      setActive(res.article);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => loadList(q, context), 250);
    return () => window.clearTimeout(t);
  }, [q, context, loadList]);

  useEffect(() => {
    if (!items.length) return;
    // Open the first result by default, and replace a stale article after a search.
    if (!active || !items.some((i: any) => i.slug === active.slug)) openArticle(items[0].slug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const grouped = categories.map((c) => ({ category: c, items: items.filter((i) => i.category === c) })).filter((g) => g.items.length);

  return (
    <div>
      <PageHeader
        kicker="Help Centre"
        title="How can we help?"
        subtitle="Practical guides for billing, KAROBIX Go, kitchen, stock, smart import, onboarding and security."
      />

      {/* Search and scope sit above the reading workspace. */}
      <div className="kb-panel mb-5 flex flex-col gap-2 p-4 text-[13px] sm:flex-row sm:items-center sm:justify-between"><div><span className="font-semibold text-ink-900">Need help from the KAROBIX team?</span> <span className="text-muted">Email <a className="font-semibold text-brand-800 underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or call <a className="font-semibold text-brand-800 underline underline-offset-2" href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a>.</span></div><a className="font-semibold text-brand-800 underline underline-offset-2" href={MARKETING_SITE_ORIGIN}>Visit karobix.in</a></div>
      <div className="kb-panel mb-5 flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search help: import a menu, invite staff, purchase invoice, launch checklist"
            aria-label="Search help articles"
            className="h-11 w-full rounded-[8px] border border-line-strong bg-white pl-9 pr-3 text-[14px] text-ink-900 placeholder:text-muted focus:border-brand-700 focus:outline-none"
          />
        </div>
        {context && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 text-[12px] text-muted">
            <span>Help for this page:</span>
            <Badge tone="teal">{context}</Badge>
            <button type="button" className="font-semibold text-brand-800 underline-offset-2 hover:underline" onClick={() => setParams({})}>Show all help</button>
          </div>
        )}
      </div>

      {error && <div className="mb-4"><ErrorBanner message={error} onRetry={() => loadList(q, context)} /></div>}

      <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
        {/* Index: grouped list with a rule for the open article. */}
        <nav aria-label="Help topics" className="kb-panel self-start lg:sticky lg:top-[calc(var(--kb-header-h)+16px)] lg:max-h-[calc(100dvh-110px)] lg:overflow-y-auto">
          {loading ? (
            <LoadingBlock label="Loading help…" />
          ) : !grouped.length ? (
            <EmptyState icon={<HelpCircle className="h-5 w-5" />} title="No help articles found" description="Try a shorter search, or browse the KAROBIX guides in the docs folder." />
          ) : (
            <div className="py-1">
              {grouped.map((g) => (
                <div key={g.category} className="border-b border-line py-2 last:border-b-0">
                  <p className="px-4 pb-1 pt-1 text-[11.5px] font-semibold text-muted">{g.category}</p>
                  <ul>
                    {g.items.map((it) => {
                      const isActive = active?.slug === it.slug;
                      return (
                        <li key={it.slug}>
                          <button
                            type="button"
                            onClick={() => openArticle(it.slug)}
                            aria-current={isActive ? "page" : undefined}
                            className={cx(
                              "w-full border-l-[3px] px-4 py-2 text-left transition-colors",
                              isActive ? "border-brand-600 bg-brand-50/80" : "border-transparent hover:bg-canvas",
                            )}
                          >
                            <p className={cx("flex items-center justify-between gap-2 text-[13px] leading-snug", isActive ? "font-bold text-ink-950" : "font-medium text-ink-800")}>
                              <span className="min-w-0">{it.title}</span>
                              {it.source === "docs" && <span className="shrink-0 text-[10.5px] font-semibold text-muted">Guide</span>}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </nav>

        {/* Reader: a document page, not a card. */}
        <article className="kb-panel min-w-0" aria-live="polite">
          {active ? (
            <>
              <header className="border-b border-line px-5 pb-4 pt-5 sm:px-8 sm:pt-7">
                <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                  <span className="font-semibold text-brand-800">{active.category}</span>
                  {active.source === "docs" && <><span aria-hidden="true">·</span><span>Full KAROBIX guide</span></>}
                </div>
                <h2 className="mt-1.5 text-[clamp(21px,19px+0.7vw,28px)] font-bold leading-tight text-ink-900">{active.title}</h2>
                {active.summary && <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-ink-700">{active.summary}</p>}
              </header>
              <div className="max-w-[76ch] px-5 py-5 sm:px-8 sm:py-6">
                <Markdown source={active.body} />
              </div>
            </>
          ) : (
            <div className="flex min-h-[320px] flex-col items-center justify-center px-6 text-center">
              <BookOpen className="mb-3 h-8 w-8 text-ink-300" aria-hidden="true" />
              <p className="text-[15px] font-semibold text-ink-900">Choose a guide to read</p>
              <p className="mt-1 max-w-sm text-[13px] text-muted">Search by task, or use the Help button on a page to see help for that screen.</p>
              <Link to="/onboarding-tracker" className="mt-4"><Button variant="secondary" size="sm">Open onboarding tracker</Button></Link>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
