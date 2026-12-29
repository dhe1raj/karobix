import { CheckCircle2 } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { useSiteConfig } from "../../marketing/site-config";
import { ArrowLink, Container, CtaBand, Eyebrow, PageIntro } from "../../marketing/components";

const FOCUS = [
  ["Orders lost between the floor and the kitchen", "A waiter writes one thing, the kitchen hears another and the cashier rebuilds it. We want every handover to use the same record."],
  ["Billing that slows the counter", "When a bill needs three people to confirm what was ordered, the queue grows and guests notice. The counter should see the order already priced."],
  ["Stock managed by guesswork", "Purchases, recipes and wastage need to live in one ledger so shortages have an explanation and month-end is not an argument."],
  ["Owners waiting for information", "An owner should be able to check the day while it is still happening, not wait for a spreadsheet at the end of the month."],
  ["Software that adds work", "Tools that need a manual for every screen get abandoned. Business software should be usable by the people doing the job."],
];

const PRINCIPLES = [
  ["One record beats many integrations", "A shared database is more reliable than syncing several tools after the fact. Orders, invoices, stock and reports should describe the same event."],
  ["Respect the pace of service", "A waiter has seconds, a cashier has a queue and the kitchen has heat and noise. Screens should be quick, legible and focused on the next action."],
  ["Honest software", "We mark planned features clearly, never use fake statistics or logos, and never claim a payment or message was sent when it was not."],
  ["The owner stays in control", "Staff have role-based access, specialist help needs owner authorisation and business records remain visible through an audit trail."],
  ["Usable first, powerful next", "A feature that staff cannot understand during a rush is not useful. We add depth without making the core flow harder."],
  ["Grow in steps", "A single outlet should not pay for enterprise complexity. A growing business should not have to replace its software to add another branch."],
];

export default function AboutPage() {
  usePageMeta("/about");
  const config = useSiteConfig();
  const pending = "Pending approval";

  return (
    <>
      <PageIntro
        eyebrow="About KAROBIX"
        title={
          <>
            Business software should feel like it was <span className="italic text-brand-700">made for the work.</span>
          </>
        }
        lead="KAROBIX is an Indian business software company building a connected restaurant operating system: practical tools for billing, orders, kitchen operations, inventory, staff and the owner's view of the business."
      />

      {/* Who we are */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <Eyebrow>Who we are</Eyebrow>
              <h2 className="mk-display-sm mt-4">A product company with one clear focus.</h2>
            </div>
            <div>
              <p className="text-[18px] leading-[1.65] text-ink-800 sm:text-[20px]">
                KAROBIX exists to make restaurant operations clearer. We are building a platform where the floor, the counter, the kitchen, the store room and the owner can work from the same information.
              </p>
              <p className="mt-5 text-[15px] leading-relaxed text-ink-600">
                Our focus is Indian restaurants and food businesses: the way bills are written, the way kitchens are organised into stations, the way stock is bought and used, and the way owners keep watch over one outlet or several. We would rather build a small number of screens that fit the job properly than a generic platform that must be reshaped for every restaurant.
              </p>
              <p className="mt-4 text-[15px] leading-relaxed text-ink-600">
                KAROBIX is developed in India. The product is designed and built in-house, and every claim on this website is tied to what the current application can do.
              </p>
            </div>
          </div>
        </Container>
      </section>

      {/* Why */}
      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <Eyebrow>Why we are building it</Eyebrow>
              <h2 className="mk-display-sm mt-4">The problem is rarely the effort. It is the gaps.</h2>
              <p className="mk-lead mt-5">
                Restaurant teams work hard. What slows them down is the space between their tools: orders retyped at the counter, stock counted after a loss, owners calling for updates during service. We started KAROBIX to close those gaps.
              </p>
            </div>
            <div className="border-t border-ink-900">
              {FOCUS.map(([title, text], index) => (
                <div key={title} className="grid grid-cols-[36px_minmax(0,1fr)] gap-3 border-b border-[color:var(--mk-line)] py-5 sm:grid-cols-[46px_minmax(0,1fr)]">
                  <span className="mk-serif text-[22px] italic leading-none text-brand-600" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="text-[16px] font-bold text-ink-900">{title}</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink-600">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Principles */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>What we believe</Eyebrow>
            <h2 className="mk-display-sm mt-4">Product principles we can be held to.</h2>
            <p className="mk-lead mt-5">These guide what we build, what we leave out and how we describe it.</p>
          </div>
          <div className="mt-10 grid gap-x-12 gap-y-0 border-t border-ink-900 md:grid-cols-2">
            {PRINCIPLES.map(([title, text]) => (
              <div key={title} className="border-b border-[color:var(--mk-line)] py-6">
                <h3 className="flex items-start gap-2.5 text-[16px] font-bold text-ink-900">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                  {title}
                </h3>
                <p className="mt-2 pl-[26px] text-[14px] leading-relaxed text-ink-600">{text}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Vision */}
      <section className="border-b border-[color:var(--mk-line)] bg-brand-100/55">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
            <div>
              <Eyebrow>Our vision</Eyebrow>
              <h2 className="mk-display-sm mt-4">Connected restaurant operations, from the first counter to every outlet.</h2>
              <p className="mk-lead mt-5">
                Our long-term ambition is to support growing food businesses as they add branches and complexity, without forcing them to stitch together a new set of disconnected tools at every stage.
              </p>
              <p className="mt-4 text-[15px] leading-relaxed text-ink-700">
                That means keeping the core of KAROBIX simple while making the platform deeper where it helps: clearer insights, better ways to bring existing data in, and more reliable ways to keep every part of the business on the same record.
              </p>
            </div>
            <div className="border-l-2 border-brand-500 bg-canvas p-5 sm:p-7">
              <h3 className="text-[12.5px] font-semibold text-ink-700">Ambition is not availability</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-600">
                We are working towards broader capabilities over time. They are not sold as features until they are built and tested. The current product is described on the <a href="/product" className="font-semibold text-brand-800 underline underline-offset-4">Product page</a>, and known limits are stated plainly on the <a href="/faq" className="font-semibold text-brand-800 underline underline-offset-4">FAQ page</a>.
              </p>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-600">
                We do not publish dates, customer numbers, awards, investors or milestones that have not been verified.
              </p>
            </div>
          </div>
        </Container>
      </section>

      {/* Company facts placeholders */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>Company information</Eyebrow>
            <h2 className="mk-display-sm mt-4">Facts we publish only after approval.</h2>
            <p className="mk-lead mt-5">
              We will not invent legal or company details. Fields that are still awaiting owner approval are shown as placeholders instead of guesses.
            </p>
          </div>
          <dl className="mt-9 grid border-t-2 border-ink-900 sm:grid-cols-2">
            {[
              ["Legal company name", config.legalName || pending],
              ["Business type", "Restaurant software (SaaS)"],
              ["Service area", "India"],
              ["Registered address", config.contact.address || pending],
              ["Official email", config.contact.email || pending],
              ["Official phone", config.contact.phone || pending],
              ["Founder biographies", "Not published until approved"],
              ["Incorporation and registrations", "Not published until approved"],
            ].map(([label, value]) => (
              <div key={label} className="border-b border-[color:var(--mk-line)] py-4 sm:odd:border-r sm:odd:pr-8 sm:even:pl-8">
                <dt className="text-[12.5px] font-semibold text-ink-500">{label}</dt>
                <dd className={`mt-1 text-[15px] font-semibold ${value === pending || value.startsWith("Not published") ? "text-ink-600" : "text-ink-900"}`}>{label === "Official email" && config.contact.email ? <a href={`mailto:${config.contact.email}`} className="text-brand-800 underline underline-offset-2">{value}</a> : label === "Official phone" && config.contact.phone ? <a href={`tel:${config.contact.phone.replace(/[^\d+]/g, "")}`} className="text-brand-800 underline underline-offset-2">{value}</a> : value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-[12.5px] leading-relaxed text-muted">
            Approved details appear here automatically once the official company configuration is set. Pending fields are not legal or contact details.
          </p>
          <div className="mt-7 border-l-2 border-brand-500 bg-canvas px-4 py-4 sm:px-5">
            <h3 className="text-[13px] font-bold text-ink-900">Name and brand clarity</h3>
            <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-ink-600">
              KAROBIX at karobix.in is an independent Indian restaurant software product. It is not affiliated with karobix.biz, karobix.com or any other business that uses a similar name. The official website is karobix.in and official contact is hello@karobix.in.
            </p>
          </div>
          <div className="mt-7 flex flex-wrap gap-4">
            <ArrowLink to="/contact">Contact the KAROBIX team</ArrowLink>
            <ArrowLink to="/book-demo">Request a demonstration</ArrowLink>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="See what we have built"
        title="A working product tells you more than a company page."
        text="Book a walkthrough and judge KAROBIX by the screens your team would actually use."
      />
    </>
  );
}
