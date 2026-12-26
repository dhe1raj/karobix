import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { ArrowLink, btnPrimary, btnSecondary, CheckRow, Container, CtaBand, Eyebrow, PageIntro } from "../../marketing/components";

const JOURNEY = [
  {
    number: "01",
    phase: "Discover",
    title: "You see what KAROBIX is",
    text: "Read the product pages, compare modules and check the limits. No sales wall is needed to understand the basics.",
    detail: "Useful if you are comparing KAROBIX with separate billing, kitchen or inventory tools, or with your current register-and-spreadsheet routine.",
    next: "Explore the Product page or send an enquiry if something is unclear.",
  },
  {
    number: "02",
    phase: "Talk to us",
    title: "Request a demonstration",
    text: "Share your restaurant type, number of branches and what you want to see. We reply to confirm a time and focus the walkthrough on your workflow.",
    detail: "The website does not claim a meeting is booked at the moment you submit. Your request is stored, and a person confirms the slot with you.",
    next: "Use the Book a Demo form. A preferred date helps us plan, but it is a preference, not a confirmed appointment.",
  },
  {
    number: "03",
    phase: "Set up",
    title: "Create your restaurant workspace",
    text: "During onboarding, the business owner creates the workspace, sets the business name, contact details and tax settings, and chooses the branch structure.",
    detail: "This is the owner's account and company profile. Branches, staff and stock records all live under this business.",
    next: "Keep your GSTIN, registered business details and invoice prefix ready.",
  },
  {
    number: "04",
    phase: "Set up",
    title: "Configure branches and tables",
    text: "Add the first branch, then create dining areas and tables that match your floor. Add more branches if you run multiple outlets.",
    detail: "Each branch keeps its own tables, invoice prefix, devices and staff later. You can start with one and expand when ready.",
    next: "A simple table map with the area names your team already uses works best.",
  },
  {
    number: "05",
    phase: "Set up",
    title: "Set up the menu and employees",
    text: "Add categories, dishes, variants, add-ons, tax rates and kitchen stations. Then create employee records, invite staff and assign branch-scoped roles.",
    detail: "Smart Import can turn an existing spreadsheet, PDF or menu photo into reviewable drafts. Nothing becomes live until you approve the rows.",
    next: "Bring your menu sheet, staff list and supplier list if you have them.",
  },
  {
    number: "06",
    phase: "Prepare",
    title: "Train restaurant staff",
    text: "Walk each role through the screens it will use: waiters on KAROBIX Go, cashiers on billing, kitchen staff on the KOT board and managers on approvals.",
    detail: "The Help Centre and screen-specific guidance inside the app support the first days. Implementation specialists can help if the owner grants access.",
    next: "Run a trial service or a quiet-hour rehearsal before a busy shift.",
  },
  {
    number: "07",
    phase: "Go live",
    title: "Start operating",
    text: "Take real orders, send them to the kitchen, generate bills, record payments and receive stock against purchase orders.",
    detail: "Work through the 18-point launch checklist, including invoice numbering, kitchen routing, payment methods and stock opening balances.",
    next: "Keep the first week focused on the core flow. Add extra modules as the team settles.",
  },
  {
    number: "08",
    phase: "Improve",
    title: "Monitor business performance",
    text: "Review the owner dashboard, daily sales, payment mix, stock usage, expenses and branch comparison. Export reports for your accountant.",
    detail: "Use the activity log and approvals to review discounts, refunds and stock corrections. Reports come from real transactions, not manual summaries.",
    next: "Schedule a weekly review and add reports or branches as you grow.",
  },
];

export default function HowItWorksPage() {
  usePageMeta("/how-it-works");

  return (
    <>
      <PageIntro
        eyebrow="How it works"
        title={
          <>
            From first look to first bill, <span className="italic text-brand-700">without the drama.</span>
          </>
        }
        lead="Eight clear steps from discovering KAROBIX to running your day on it. Some restaurants set up themselves; others ask for white-glove help. Either way, the owner decides how access and data are shared."
        aside={
          <div className="border border-[color:var(--mk-line-strong)] bg-white p-5">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-800">No instant booking claim</p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-600">
              Submitting a demo request sends your details to the KAROBIX team. It does not create a calendar booking. A person confirms the appointment with you.
            </p>
            <div className="mt-4">
              <Link to="/book-demo" className={`${btnPrimary} min-h-[42px] px-4 text-[13px]`}>Request a demo</Link>
            </div>
          </div>
        }
      />

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-12 sm:py-16">
          <ol className="border-t-2 border-ink-900">
            {JOURNEY.map((step) => (
              <li key={step.number} id={`step-${step.number}`} className="scroll-mt-24 grid gap-5 border-b border-[color:var(--mk-line)] py-7 lg:grid-cols-[120px_minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-10">
                <div>
                  <span className="mk-serif block text-[34px] italic leading-none text-brand-600" aria-hidden="true">{step.number}</span>
                  <span className="mt-2 inline-block text-[10.5px] font-bold uppercase tracking-[0.15em] text-muted">{step.phase}</span>
                </div>
                <div>
                  <h2 className="mk-h3">{step.title}</h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-ink-700">{step.text}</p>
                  <p className="mt-2.5 max-w-2xl text-[13.5px] leading-relaxed text-ink-600">{step.detail}</p>
                </div>
                <div className="border-l-2 border-brand-500 bg-canvas px-4 py-4 self-start">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-brand-800">What helps at this step</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-700">{step.next}</p>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Implementation help */}
      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <Eyebrow>Onboarding and implementation help</Eyebrow>
              <h2 className="mk-display-sm mt-4">Help is available. Control stays with you.</h2>
              <p className="mk-lead mt-5">
                KAROBIX includes a white-glove onboarding workflow for owners who want a specialist to assist with setup. The specialist cannot enter the workspace without an owner or manager authorising access first.
              </p>
              <div className="mt-6">
                <ArrowLink to="/product#module-onboarding-support">See onboarding in the product</ArrowLink>
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {[
                ["Time-limited access", "The owner chooses an access window. When it expires, the specialist loses access automatically."],
                ["Separate data permissions", "Financial data and employee data have separate toggles, so the owner chooses what a specialist can see."],
                ["Phased tracker", "Setup moves through clear phases with tasks, comments and approvals, so both sides know what is pending."],
                ["Launch checklist", "An 18-point checklist covers the practical details before service goes live."],
                ["Revocable at any time", "Access can be revoked before it expires, and the owner can see the access history."],
                ["Every action logged", "Work done during specialist access is recorded in the audit trail so nothing is hidden."],
              ].map(([title, text]) => (
                <div key={title} className="border-t-2 border-ink-900 bg-white p-5">
                  <h3 className="flex items-center gap-2 text-[14.5px] font-bold text-ink-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /> {title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-600">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Before you start */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
            <div>
              <Eyebrow>Good to do before setup</Eyebrow>
              <h2 className="mk-display-sm mt-4">A little preparation makes go-live smoother.</h2>
              <p className="mt-5 text-[15px] leading-relaxed text-ink-600">
                You do not need everything on day one, but having these ready shortens setup and reduces corrections later. Online ordering connectors and live payment gateways are not required because they are not part of the current build.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/book-demo" className={btnPrimary}>Book a demo</Link>
                <Link to="/contact" className={btnSecondary}>Ask a question</Link>
              </div>
            </div>
            <ul className="space-y-2.5 border-t border-ink-900 pt-5">
              <CheckRow>A current menu with prices, tax rates and variants your team actually uses</CheckRow>
              <CheckRow>Dining areas and table numbers, plus any standing reservations</CheckRow>
              <CheckRow>Staff list with the role and branch each person needs</CheckRow>
              <CheckRow>Supplier list and opening stock if you plan to track inventory</CheckRow>
              <CheckRow>An invoice prefix and GST details if your business is registered</CheckRow>
              <CheckRow>A quiet hour for the team to practise one full order-to-bill cycle</CheckRow>
            </ul>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Next step"
        title="Walk through your own workflow with us."
        text="Tell us how service runs today. We will map it to KAROBIX and answer the practical questions."
      />
    </>
  );
}
