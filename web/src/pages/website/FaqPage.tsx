import { usePageMeta } from "../../marketing/seo";
import { FAQ_GROUPS, faqPageJsonLd } from "../../marketing/content";
import { ArrowLink, Container, CtaBand, Eyebrow, FaqAccordion, PageIntro } from "../../marketing/components";

export default function FaqPage() {
  usePageMeta("/faq", faqPageJsonLd());

  return (
    <>
      <PageIntro
        eyebrow="FAQ"
        title={
          <>
            Questions restaurant owners <span className="italic text-brand-700">actually ask.</span>
          </>
        }
        lead="Straight answers about what KAROBIX does today, what it does not do yet and how setup, payments, offline service and data access work."
      >
        <nav aria-label="FAQ sections" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[color:var(--mk-line)] pt-5 text-[13.5px] font-semibold text-ink-700">
          {FAQ_GROUPS.map((group) => (
            <a key={group.id} href={`#${group.id}`} className="hover:text-brand-800 hover:underline hover:underline-offset-4">
              {group.title}
            </a>
          ))}
        </nav>
      </PageIntro>

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-10 sm:py-14">
          <div className="space-y-12">
            {FAQ_GROUPS.map((group, groupIndex) => (
              <div key={group.id} id={group.id} className="scroll-mt-28 grid gap-6 lg:grid-cols-[minmax(0,0.55fr)_minmax(0,1.45fr)] lg:gap-14">
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <span className="mk-serif text-[22px] italic leading-none text-brand-600" aria-hidden="true">{String(groupIndex + 1).padStart(2, "0")}</span>
                    <Eyebrow>Section {String(groupIndex + 1).padStart(2, "0")}</Eyebrow>
                  </div>
                  <h2 className="mk-display-sm mt-2.5 text-[clamp(1.6rem,1.25rem+1.2vw,2.2rem)]">{group.title}</h2>
                  <p className="mt-3 text-[13px] leading-relaxed text-muted">{group.items.length} questions</p>
                </div>
                <div>
                  <FaqAccordion items={group.items} idPrefix={`faq-${group.id}`} />
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-12 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
            <div>
              <Eyebrow>Something not covered?</Eyebrow>
              <h2 className="mk-h3 mt-3">Ask us directly, or see the limits on the Product page.</h2>
              <p className="mt-3 max-w-xl text-[14px] leading-relaxed text-ink-600">
                The Product page lists the capabilities that are not part of the current build. If your question is about a specific workflow, send it through the contact form.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
              <ArrowLink to="/product#clear-boundaries">See what is not in this build</ArrowLink>
              <ArrowLink to="/contact">Ask a question</ArrowLink>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Ready to see it?"
        title="Put your own restaurant in the demo."
        text="Share your menu and floor details, and we will show the parts of KAROBIX that fit your service."
      />
    </>
  );
}
