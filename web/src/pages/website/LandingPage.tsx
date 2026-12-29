import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, Info } from "lucide-react";
import { DEMO_SITE_URL } from "../../config";
import { usePageMeta } from "../../marketing/seo";
import { ARTICLES } from "../../marketing/articles";
import { LANDING_PAGES, type LandingPageDef } from "../../marketing/landing-pages";
import { ArrowLink, btnPrimary, btnSecondary, Container, CtaBand, Eyebrow, FaqAccordion, PageIntro, ProductShot } from "../../marketing/components";

export default function LandingPage({ def }: { def: LandingPageDef }) {
  usePageMeta(def.path);
  const relatedPages = def.related
    .map((path) => LANDING_PAGES.find((p) => p.path === path))
    .filter((p): p is LandingPageDef => Boolean(p));
  const relatedArticles = def.articleSlugs
    .map((slug) => ARTICLES.find((a) => a.slug === slug))
    .filter((a): a is (typeof ARTICLES)[number] => Boolean(a));

  return (
    <>
      <PageIntro
        eyebrow={def.eyebrow}
        title={
          <>
            {def.h1} <span className="italic text-brand-700">{def.h1Accent}</span>
          </>
        }
        lead={def.lead}
        aside={
          <div className="border border-[color:var(--mk-line-strong)] bg-white p-5">
            <p className="text-[12.5px] font-semibold text-brand-700">See it with your own menu</p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-600">
              Request a working walkthrough focused on your restaurant, floor and counter. The team confirms every demo personally.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/book-demo" className={`${btnPrimary} min-h-[42px] px-4 text-[13px]`}>Book a demo</Link>
              <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnSecondary} min-h-[42px] px-4 text-[13px]`}>
                Explore the demo <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        }
      >
        <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[color:var(--mk-line)] pt-5 text-[13px] font-semibold text-ink-700">
          {def.facts.map((fact) => (
            <li key={fact} className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
              {fact}
            </li>
          ))}
        </ul>
      </PageIntro>

      {/* Problem */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>The problem</Eyebrow>
            <h2 className="mk-display-sm mt-4">{def.problemsTitle}</h2>
          </div>
          <div className="mt-9 grid gap-x-10 border-t border-ink-900 sm:grid-cols-2">
            {def.problems.map((problem, index) => (
              <div key={problem.title} className="border-b border-[color:var(--mk-line)] py-5">
                <span className="mk-serif text-[20px] italic leading-none text-brand-600" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 text-[16.5px] font-bold text-ink-900">{problem.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">{problem.text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <Eyebrow>How KAROBIX handles it</Eyebrow>
              <h2 className="mk-display-sm mt-4">{def.featuresTitle}</h2>
              <div className="mt-6 border border-[color:var(--mk-line-strong)] bg-white p-4 sm:p-5">
                <h3 className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-700">
                  <Info className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" /> Current limits, stated plainly
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {def.limits.map((limit) => (
                    <li key={limit} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-600">
                      <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                      <span>{limit}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 border-t border-[color:var(--mk-line)] pt-3 text-[12px] leading-relaxed text-muted">
                  Product descriptions reflect the current build. Planned features are not sold as available.
                </p>
              </div>
            </div>
            <div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {def.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 border-b border-[color:var(--mk-line)] pb-3 text-[14px] leading-relaxed text-ink-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {def.shot && (
                <div className="mt-8">
                  <ProductShot
                    src={def.shot.src}
                    label={def.shot.label}
                    alt={def.shot.alt}
                    caption={def.shot.caption}
                  />
                </div>
              )}
              {def.moreShots?.map((extraShot) => (
                <div key={extraShot.src} className="mt-6">
                  <ProductShot
                    src={extraShot.src}
                    label={extraShot.label}
                    alt={extraShot.alt}
                    caption={extraShot.caption}
                  />
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Steps */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>How it runs in your restaurant</Eyebrow>
            <h2 className="mk-display-sm mt-4">A simple loop your team can learn quickly.</h2>
          </div>
          <ol className="mt-9 grid gap-5 border-t-2 border-ink-900 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {def.steps.map((step, index) => (
              <li key={step.title} className="border-b border-[color:var(--mk-line)] pb-5 sm:border-b-0 sm:border-r sm:border-[color:var(--mk-line)] sm:pr-5 sm:last:border-r-0">
                <span className="mk-serif text-[24px] italic leading-none text-brand-600" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                <h3 className="mt-2.5 text-[16px] font-bold text-ink-900">{step.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Use cases */}
      {def.useCases && def.useCases.length > 0 && (
        <section className="border-b border-[color:var(--mk-line)] bg-canvas">
          <Container className="py-14 sm:py-20">
            <div className="max-w-3xl">
              <Eyebrow>Who it fits</Eyebrow>
              <h2 className="mk-display-sm mt-4">Built around real restaurant setups.</h2>
            </div>
            <div className="mt-9 grid gap-5 border-t-2 border-ink-900 pt-6 sm:grid-cols-3">
              {def.useCases.map((useCase) => (
                <div key={useCase.title} className="border-b border-[color:var(--mk-line)] pb-5 sm:border-b-0 sm:border-r sm:border-[color:var(--mk-line)] sm:pr-5 sm:last:border-r-0">
                  <h3 className="text-[16px] font-bold text-ink-900">{useCase.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-ink-600">{useCase.text}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* Buying checklist */}
      {def.checks && def.checks.length > 0 && (
        <section className="border-b border-[color:var(--mk-line)] bg-white">
          <Container className="py-14 sm:py-20">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,0.65fr)_minmax(0,1.35fr)] lg:gap-14">
              <div>
                <Eyebrow>Buying checklist</Eyebrow>
                <h2 className="mk-display-sm mt-4">{def.checksTitle ?? "Questions to ask before you choose"}</h2>
                <p className="mt-4 text-[14px] leading-relaxed text-ink-600">
                  Use the same questions for every vendor demo, including ours. Ask for the answers in writing.
                </p>
              </div>
              <ul className="border-t border-ink-900">
                {def.checks.map((check) => (
                  <li key={check} className="flex items-start gap-3 border-b border-[color:var(--mk-line)] py-3.5 text-[14px] leading-relaxed text-ink-700">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                    <span>{check}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Container>
        </section>
      )}

      {/* FAQ */}
      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.6fr)_minmax(0,1.4fr)] lg:gap-14">
            <div>
              <Eyebrow>Questions owners ask</Eyebrow>
              <h2 className="mk-display-sm mt-4">Straight answers before a demo.</h2>
              <div className="mt-5">
                <ArrowLink to="/faq">Read all FAQs</ArrowLink>
              </div>
            </div>
            <FaqAccordion items={def.faqs} idPrefix={`landing-${def.path.replace(/\W+/g, "-")}`} />
          </div>
        </Container>
      </section>

      {/* Related links */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-12 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h2 className="mk-h3">Related KAROBIX pages</h2>
              <ul className="mt-4 border-t border-ink-900">
                {relatedPages.map((p) => (
                  <li key={p.path} className="border-b border-[color:var(--mk-line)] py-3">
                    <Link to={p.path} className="text-[14px] font-semibold text-brand-800 hover:underline hover:underline-offset-4">
                      {p.h1} {p.h1Accent}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-4">
                <ArrowLink to="/product">See all modules</ArrowLink>
                <ArrowLink to="/features">Features by category</ArrowLink>
              </div>
            </div>
            <div>
              <h2 className="mk-h3">Guides worth reading</h2>
              <ul className="mt-4 border-t border-ink-900">
                {relatedArticles.map((a) => (
                  <li key={a.slug} className="border-b border-[color:var(--mk-line)] py-3">
                    <Link to={a.path} className="text-[14px] font-semibold text-brand-800 hover:underline hover:underline-offset-4">
                      {a.h1}
                    </Link>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{a.description}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-4">
                <ArrowLink to="/resources">Open the resource centre</ArrowLink>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Next step"
        title="See how this fits your restaurant."
        text="Tell us how your service runs today. We will focus the walkthrough on the screens your team would use every day."
      />
    </>
  );
}
