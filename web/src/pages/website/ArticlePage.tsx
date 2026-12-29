import { Link } from "react-router-dom";
import { CalendarDays, Clock, UserRound } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { ARTICLES, type ArticleDef } from "../../marketing/articles";
import { LANDING_PAGES } from "../../marketing/landing-pages";
import { ArrowLink, Container, CtaBand, Eyebrow, FaqAccordion, PageIntro } from "../../marketing/components";

function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export default function ArticlePage({ article }: { article: ArticleDef }) {
  usePageMeta(article.path);
  const relatedArticles = ARTICLES.filter((a) => a.slug !== article.slug && a.related.some((r) => article.related.includes(r) || r === article.path)).slice(0, 3);
  const moreArticles = relatedArticles.length ? relatedArticles : ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3);
  const relatedPages = article.related.map((path) => {
    const landing = LANDING_PAGES.find((page) => page.path === path);
    const fallback = path.split("/").filter(Boolean).pop()?.replace(/-/g, " ") ?? path;
    return { path, label: landing?.eyebrow ?? fallback };
  });

  return (
    <>
      <PageIntro
        eyebrow={article.eyebrow}
        title={
          <>
            {article.h1}
          </>
        }
        lead={article.lead}
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[color:var(--mk-line)] pt-4 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1.5"><UserRound className="h-3.5 w-3.5" aria-hidden="true" /> KAROBIX team</span>
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Updated {formatDate(article.dateModified)}</span>
          <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" aria-hidden="true" /> {article.readMinutes} min read</span>
        </div>
      </PageIntro>

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-10 sm:py-14">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.45fr)_minmax(0,1.55fr)] lg:gap-14">
            <aside className="hidden lg:block">
              <div className="sticky top-28 border-t-2 border-ink-900 pt-4">
                <p className="text-[12.5px] font-semibold text-ink-500">In this guide</p>
                <ol className="mt-3 space-y-2">
                  {article.sections.map((section, index) => (
                    <li key={section.heading}>
                      <a href={`#section-${index + 1}`} className="block border-b border-[color:var(--mk-line)] py-2 text-[13px] font-semibold leading-snug text-ink-700 hover:text-brand-800">
                        {section.heading}
                      </a>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 bg-canvas p-4">
                  <p className="text-[12.5px] leading-relaxed text-ink-600">Want to see the product behind this guide?</p>
                  <div className="mt-2"><ArrowLink to="/book-demo">Book a demo</ArrowLink></div>
                </div>
              </div>
            </aside>

            <article>
              <div className="space-y-10">
                {article.sections.map((section, index) => (
                  <section key={section.heading} id={`section-${index + 1}`} className="scroll-mt-28">
                    <h2 className="text-[22px] font-bold tracking-tight text-ink-900 sm:text-[25px]">{section.heading}</h2>
                    {section.paragraphs?.map((paragraph) => (
                      <p key={paragraph} className="mt-3.5 max-w-[74ch] text-[15px] leading-[1.75] text-ink-600">{paragraph}</p>
                    ))}
                    {section.bullets && (
                      <ul className="mt-4 max-w-[74ch] space-y-2.5">
                        {section.bullets.map((bullet) => (
                          <li key={bullet} className="flex items-start gap-3 text-[14.5px] leading-[1.7] text-ink-600">
                            <span className="mt-[10px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>

              {article.faqs.length > 0 && (
                <section className="mt-12 border-t border-[color:var(--mk-line)] pt-8">
                  <Eyebrow>Quick answers</Eyebrow>
                  <h2 className="mk-h3 mt-3">Frequently asked questions</h2>
                  <div className="mt-5">
                    <FaqAccordion items={article.faqs} idPrefix={`article-${article.slug}`} />
                  </div>
                </section>
              )}

              <div className="mt-10 rounded-[8px] border border-[color:var(--mk-line)] bg-white p-5 sm:p-6">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-brand-700">About the author</p>
                <h2 className="mk-h3 mt-2">Written by the KAROBIX product team</h2>
                <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-ink-600">
                  This guide is written in-house by the people who build and support the KAROBIX restaurant system. We check product details against the current build, state limits plainly and update the page when something changes. We do not publish paid placements or invented reviews. Corrections and questions:{" "}
                  <a href="mailto:hello@karobix.in" className="font-semibold text-brand-800 underline underline-offset-2">hello@karobix.in</a>.
                </p>
                <div className="mt-4 flex flex-wrap gap-4">
                  <ArrowLink to="/about">About KAROBIX</ArrowLink>
                  <ArrowLink to="/contact">Contact the team</ArrowLink>
                </div>
              </div>

              <div className="mt-6 rounded-[8px] border border-[color:var(--mk-line-strong)] bg-canvas p-5 sm:p-6">
                <h2 className="mk-h3">See KAROBIX on your own menu</h2>
                <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-ink-600">
                  Request a walkthrough of billing, kitchen tickets, stock and reports. We show the current build, including its limits.
                </p>
                <div className="mt-4 flex flex-wrap gap-4">
                  <ArrowLink to="/book-demo">Book a demo</ArrowLink>
                  <ArrowLink to="/product">Explore the product</ArrowLink>
                </div>
              </div>
            </article>
          </div>
        </Container>
      </section>

      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-12 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h2 className="mk-h3">Keep reading</h2>
              <ul className="mt-4 border-t border-ink-900">
                {moreArticles.map((a) => (
                  <li key={a.slug} className="border-b border-[color:var(--mk-line)] py-3">
                    <Link to={a.path} className="text-[14px] font-semibold text-brand-800 hover:underline hover:underline-offset-4">{a.h1}</Link>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{a.description}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="mk-h3">Related product pages</h2>
              <ul className="mt-4 border-t border-ink-900">
                {relatedPages.map(({ path, label }) => (
                  <li key={path} className="border-b border-[color:var(--mk-line)] py-3">
                    <Link to={path} className="text-[14px] font-semibold text-brand-800 hover:underline hover:underline-offset-4">{label}</Link>
                  </li>
                ))}
                <li className="border-b border-[color:var(--mk-line)] py-3">
                  <Link to="/resources" className="text-[14px] font-semibold text-brand-800 hover:underline hover:underline-offset-4">All guides and resources</Link>
                </li>
              </ul>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Ready for a closer look?"
        title="See the screens your team would use every day."
        text="Tell us how your service runs. We will use that to focus the walkthrough."
      />
    </>
  );
}
