import { CheckCircle2 } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { useSiteConfig } from "../../marketing/site-config";
import LeadForm from "../../marketing/LeadForm";
import { CheckRow, Container, Eyebrow, PageIntro } from "../../marketing/components";

const AGENDA = [
  ["Your current routine", "How orders move from the floor to the kitchen and the counter today, and where the gaps show up."],
  ["Billing and KOT flow", "A live walkthrough of sending an order, generating a GST invoice and recording payment or a sandbox simulation."],
  ["Floor and waiter flow", "Tables, bill requests, KAROBIX Go on a phone and the offline order queue."],
  ["Owner view and reports", "Dashboard, stock movements, approvals, 14 reports and CSV export."],
  ["Your questions", "Onboarding, imports, branches, access and any limits you need to check."],
];

export default function BookDemoPage() {
  usePageMeta("/book-demo");
  const config = useSiteConfig();

  return (
    <>
      <PageIntro
        eyebrow="Book a demo"
        title={
          <>
            See KAROBIX with your own <span className="italic text-brand-700">menu and floor.</span>
          </>
        }
        lead="Request a working walkthrough of KAROBIX. Tell us a little about your restaurant and a preferred date. The KAROBIX team then contacts you personally to confirm the time."
        aside={
          <div className="border border-[color:var(--mk-line-strong)] bg-white p-5">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-800">How this works</p>
            <ol className="mt-3.5 space-y-3">
              {[
                "You submit the demo request below.",
                "It is stored as a lead with a reference number.",
                "A person from KAROBIX contacts you to confirm a time.",
                "You get a live walkthrough focused on your workflow.",
              ].map((text, index) => (
                <li key={text} className="flex gap-3 text-[13px] leading-relaxed text-ink-700">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[10.5px] font-bold text-brand-900">{index + 1}</span>
                  <span>{text}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-[color:var(--mk-line)] pt-3 text-[12px] leading-relaxed text-muted">
              This form is a request, not a calendar. No meeting is booked until the team confirms with you.
            </p>
          </div>
        }
      />

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-12 sm:py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.28fr)_minmax(0,0.72fr)] lg:gap-14">
            <div>
              <div className="mb-5">
                <Eyebrow>Demo request</Eyebrow>
                <h2 className="mk-h3 mt-2">Tell us about your restaurant.</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-600">
                  Fields marked with <span className="font-bold text-brand-800">*</span> are required. The preferred date and time are optional; the team confirms the final slot with you.
                </p>
              </div>
              <LeadForm kind="demo" sourcePage="/book-demo" />
            </div>

            <aside className="space-y-8">
              <div>
                <Eyebrow>What the walkthrough covers</Eyebrow>
                <div className="mt-4 border-t-2 border-ink-900">
                  {AGENDA.map(([title, text], index) => (
                    <div key={title} className="flex gap-3.5 border-b border-[color:var(--mk-line)] py-4">
                      <span className="mk-serif w-6 shrink-0 text-[19px] italic leading-none text-brand-600" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <h3 className="text-[14.5px] font-bold text-ink-900">{title}</h3>
                        <p className="mt-1 text-[13px] leading-relaxed text-ink-600">{text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[color:var(--mk-line-strong)] bg-canvas p-5">
                <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-ink-900">Useful to keep ready</h3>
                <ul className="mt-3 space-y-2.5">
                  <CheckRow>An idea of your monthly order volume</CheckRow>
                  <CheckRow>How many tables, areas or counters you run</CheckRow>
                  <CheckRow>The tools you use today for billing, KOT and stock</CheckRow>
                  <CheckRow>Any report your accountant asks for every month</CheckRow>
                </ul>
              </div>

              <div className="border-l-2 border-brand-500 bg-canvas px-4 py-4">
                <h3 className="flex items-center gap-2 text-[13px] font-bold text-ink-900">
                  <CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden="true" /> Honest walkthrough
                </h3>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-600">
                  We show the current build, including its limits. Live payment gateway processing, aggregator connectors, WhatsApp messaging and native Android packages are not part of this release.
                </p>
              </div>

              <div className="border-t border-[color:var(--mk-line)] pt-4">
                <h3 className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Or reach us directly</h3>
                <dl className="mt-2.5 space-y-2 text-[13.5px]">
                  <div className="flex gap-2"><dt className="text-ink-600">Email:</dt><dd className="font-semibold text-ink-900">{config.contact.email ? <a href={`mailto:${config.contact.email}`} className="text-brand-800 underline underline-offset-2">{config.contact.email}</a> : "Not published yet"}</dd></div>
                  <div className="flex gap-2"><dt className="text-ink-600">Phone:</dt><dd className="font-semibold text-ink-900">{config.contact.phone ? <a href={`tel:${config.contact.phone.replace(/[^\d+]/g, "")}`} className="text-brand-800 underline underline-offset-2">{config.contact.phone}</a> : "Not published yet"}</dd></div>
                </dl>
                <p className="mt-2 text-[12px] leading-relaxed text-muted">You can also contact the KAROBIX team directly using the details above.</p>
              </div>
            </aside>
          </div>
        </Container>
      </section>

      <section className="bg-canvas">
        <Container className="py-12 sm:py-16">
          <div className="grid gap-8 border-t border-ink-900 pt-8 sm:grid-cols-3">
            <div>
              <p className="mk-serif text-[21px] leading-snug text-ink-900">No instant meeting claim.</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-600">The date you choose is a preference. A person confirms the appointment with you.</p>
            </div>
            <div>
              <p className="mk-serif text-[21px] leading-snug text-ink-900">No automatic email.</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-600">Your request is saved in KAROBIX. The website does not send or claim to send an email confirmation.</p>
            </div>
            <div>
              <p className="mk-serif text-[21px] leading-snug text-ink-900">Your details stay private.</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-600">Leads are visible only to authorised KAROBIX platform administrators. Read the Privacy Policy for details.</p>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
