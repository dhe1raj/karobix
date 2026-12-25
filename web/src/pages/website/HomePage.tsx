import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, BarChart3, CheckCircle2, ChefHat, CloudOff, LayoutGrid, ReceiptText, Smartphone, UtensilsCrossed } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { ALL_FAQS } from "../../marketing/content";
import { MODULES } from "../../marketing/modules";
import {
  ArrowLink,
  btnPrimary,
  btnSecondary,
  CheckRow,
  Container,
  CtaBand,
  Eyebrow,
  FaqAccordion,
  PhoneShot,
  ProductShot,
} from "../../marketing/components";

const PROBLEMS = [
  {
    title: "The bill does not know what the kitchen is cooking.",
    text: "Waiters write orders on one screen, the kitchen reads slips, and the cashier rebuilds the same order at the counter. Mistakes hide in the gaps.",
  },
  {
    title: "Stock is counted after the loss, not before it.",
    text: "Purchases sit in a notebook, recipes stay in someone's head, and the month-end count becomes an argument instead of a report.",
  },
  {
    title: "The owner waits for yesterday's numbers.",
    text: "When sales, payments and expenses live in different places, decisions during service depend on phone calls and memory.",
  },
  {
    title: "Staff learn five tools for one shift.",
    text: "One app for tables, another for bills, a register for attendance and a spreadsheet for expenses. Every extra screen adds friction.",
  },
];

const FLOW = [
  { label: "Waiter takes the order", note: "KAROBIX Go or the counter, on a live floor plan." },
  { label: "Kitchen receives the KOT", note: "Tickets split by station as soon as the order is sent." },
  { label: "Kitchen prepares and marks ready", note: "New, Accepted, Preparing, Ready, Served." },
  { label: "Cashier generates the bill", note: "Bill request becomes a sequential GST invoice." },
  { label: "Payment is recorded", note: "Counter payment or labelled sandbox simulation." },
  { label: "Owner sees the updated day", note: "Sales, stock, reports and audit trail move together." },
];

const ROLE_VIEWS = [
  {
    role: "Owners",
    icon: BarChart3,
    headline: "The whole day, without chasing updates.",
    text: "Sales trend, floor activity, branch comparison, discounts and refunds that need approval, plus 14 reports and an activity log.",
  },
  {
    role: "Cashiers",
    icon: ReceiptText,
    headline: "One counter queue, in the right order.",
    text: "Bill requests, open orders, unpaid invoices, today's collection, payment records, printed invoices and credit notes.",
  },
  {
    role: "Waiters",
    icon: UtensilsCrossed,
    headline: "Tables, menu and cart in one hand.",
    text: "KAROBIX Go shows the free tables, opens the menu, adds notes and queues orders when the network drops.",
  },
  {
    role: "Kitchen staff",
    icon: ChefHat,
    headline: "Only the tickets that need cooking next.",
    text: "A full-screen board by station, large ticket text and clear status buttons, with a kitchen-only sign in.",
  },
];

const BENEFITS = [
  ["Billing handoff without retyping", "A waiter's order reaches the counter already priced, with its tax and kitchen status attached."],
  ["Kitchen coordination", "KOTs split by station and status changes stay visible to the floor and the counter."],
  ["Stock that follows sales", "Recipe ingredients are deducted when a payment is confirmed, and reversals are posted for refunds or cancellation."],
  ["Control over money actions", "Discounts can need approval. Refunds create credit notes, reserve balance and leave an audit entry."],
  ["One owner view across branches", "Compare outlets without mixing their tables, staff or stock."],
  ["Month-end without the scramble", "Reports come from real transaction rows and export to CSV ready for your accountant."],
];

const HOME_FAQ_QUESTIONS = [
  "What is KAROBIX?",
  "Who can use KAROBIX?",
  "Can waiters use their Android phones?",
  "How does the kitchen display work?",
  "What happens if internet connectivity is interrupted?",
  "Are payments processed through live payment gateways?",
];

export default function HomePage() {
  usePageMeta("/");
  const homeFaqs = HOME_FAQ_QUESTIONS.map((question) => ALL_FAQS.find((item) => item.q === question)).filter(Boolean) as { q: string; a: string }[];

  return (
    <>
      {/* 1. Hero */}
      <section className="overflow-hidden border-b border-[#eadbcb]">
        <Container className="grid gap-12 pb-14 pt-10 sm:pb-16 sm:pt-14 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-12 lg:pb-24 lg:pt-20">
          <div>
            <Eyebrow>Restaurant operating system</Eyebrow>
            <h1 className="mk-display mt-5">
              Run your restaurant.
              <span className="mt-1 block italic text-brand-700">Not a dozen disconnected tools.</span>
            </h1>
            <p className="mk-lead mt-6 max-w-xl">
              KAROBIX brings restaurant billing, orders, kitchen operations, inventory, staff and business insights together in one connected platform built for Indian restaurants.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/book-demo" className={btnPrimary}>
                Book a demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/product" className={btnSecondary}>
                Explore KAROBIX
              </Link>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-[12.5px] font-medium text-ink-600">
              <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> GST-ready billing and invoices</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> Works on the phones your staff carry</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" /> Counter, kitchen and owner views</li>
            </ul>
          </div>
          <div className="relative pb-2 lg:pb-0">
            <div className="absolute -bottom-5 -right-4 left-10 top-16 hidden rounded-[16px] bg-brand-100 sm:block lg:-right-6 lg:left-12" aria-hidden="true" />
            <ProductShot
              className="relative z-10"
              priority
              src="/product/dashboard.webp"
              label="KAROBIX Control · Today's sales"
              alt="KAROBIX Control owner dashboard showing sales trend, today's figures and live floor activity"
              caption="Actual KAROBIX Control dashboard. Demo restaurant with sample data."
            />
          </div>
        </Container>
      </section>

      {/* 2. The problems */}
      <section className="mk-section border-b border-[#eadbcb] bg-white">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <Eyebrow>01 · The daily friction</Eyebrow>
              <h2 className="mk-display-sm mt-4">A busy service should not feel like six jobs.</h2>
              <p className="mk-lead mt-5">
                Most restaurants do not lose control because the team is careless. They lose it because the day is spread across five tools that never speak to each other.
              </p>
            </div>
            <div className="border-t border-ink-900">
              {PROBLEMS.map((problem, index) => (
                <div key={problem.title} className="grid grid-cols-[34px_minmax(0,1fr)] gap-3 border-b border-[#eadbcb] py-5 sm:grid-cols-[44px_minmax(0,1fr)] sm:py-6">
                  <span className="mk-serif pt-0.5 text-[22px] italic leading-none text-brand-600" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="text-[16px] font-bold leading-snug text-ink-900 sm:text-[17px]">{problem.title}</h3>
                    <p className="mt-1.5 max-w-xl text-[14px] leading-relaxed text-ink-600">{problem.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-10 border-l-2 border-brand-500 bg-canvas px-5 py-5 sm:mt-12 sm:px-7 sm:py-6">
            <p className="mk-serif max-w-4xl text-[19px] leading-snug text-ink-800 sm:text-[23px]">
              KAROBIX is built on a simple idea: the order, the ticket, the bill, the stock movement and the report should all describe the same event.
            </p>
          </div>
        </Container>
      </section>

      {/* 3. Introduction to KAROBIX */}
      <section className="mk-section bg-canvas">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <Eyebrow>02 · Meet KAROBIX</Eyebrow>
              <h2 className="mk-display-sm mt-4">Software that follows the restaurant, not the other way round.</h2>
            </div>
            <div>
              <p className="text-[18px] leading-[1.6] text-ink-800 sm:text-[20px]">
                KAROBIX is a connected restaurant operating system for Indian food businesses. It joins the floor, the counter, the kitchen, the store room and the owner's desk on one shared record.
              </p>
              <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-ink-600">
                It is practical software for the work inside a restaurant: taking orders, sending them to the right station, billing correctly, tracking stock and seeing the day clearly. Each screen is shaped for the person using it, from a waiter on a phone to a cashier at the counter to an owner reviewing the week.
              </p>
              <div className="mt-8 grid gap-8 border-t border-[#eadbcb] pt-7 sm:grid-cols-2">
                <div>
                  <h3 className="text-[13px] font-bold uppercase tracking-[0.12em] text-ink-900">What KAROBIX is</h3>
                  <ul className="mt-3 space-y-2.5">
                    <CheckRow>A billing counter, waiter app, kitchen board and owner workspace on one database</CheckRow>
                    <CheckRow>A practical tool for Indian GST invoices, restaurant floor work and kitchen stations</CheckRow>
                    <CheckRow>A system your team can start using in its current roles</CheckRow>
                  </ul>
                </div>
                <div>
                  <h3 className="text-[13px] font-bold uppercase tracking-[0.12em] text-ink-900">What it is not</h3>
                  <ul className="mt-3 space-y-2.5">
                    <CheckRow>A live payment gateway or a holder of merchant funds</CheckRow>
                    <CheckRow>A generic ERP with a restaurant label</CheckRow>
                    <CheckRow>A promise of features that are still on paper. Planned items are marked clearly</CheckRow>
                  </ul>
                </div>
              </div>
              <div className="mt-7">
                <ArrowLink to="/about">Read why we are building KAROBIX</ArrowLink>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* 4. One connected restaurant operating system */}
      <section className="border-y border-[#eadbcb] bg-brand-100/55">
        <Container className="mk-section">
          <div className="max-w-3xl">
            <Eyebrow>03 · One connected system</Eyebrow>
            <h2 className="mk-display-sm mt-4">From the table to the owner's desk, it is the same order.</h2>
            <p className="mk-lead mt-5">
              Follow one order through KAROBIX. Each screen does its own job, then passes the same record forward. Nobody re-enters the order, and nobody guesses what happened next.
            </p>
          </div>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FLOW.map((step, index) => (
              <li key={step.label} className="relative border-t-2 border-ink-900 bg-canvas p-5 sm:p-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-[12px] font-bold text-white">{index + 1}</span>
                <h3 className="mt-4 text-[16px] font-bold leading-snug text-ink-900">{step.label}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">{step.note}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-2xl text-[13.5px] leading-relaxed text-ink-700">
              Refunds and cancellations do not erase history. They add credit notes, payment reversals, stock reversals and audit entries so the original record stays intact.
            </p>
            <ArrowLink to="/product#data-flow" className="shrink-0">See the full data flow</ArrowLink>
          </div>
        </Container>
      </section>

      {/* 5. Product overview */}
      <section className="mk-section bg-white">
        <Container>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <Eyebrow>04 · Product overview</Eyebrow>
              <h2 className="mk-display-sm mt-4">Built for every place the work happens.</h2>
            </div>
            <Link to="/product" className="mk-link shrink-0 text-[14px]">Explore all 16 modules</Link>
          </div>

          <div className="mt-12 space-y-16 sm:space-y-20">
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14">
              <ProductShot
                src="/product/dashboard.webp"
                label="KAROBIX Control · Owner dashboard"
                alt="KAROBIX owner dashboard showing sales trend for 14 days and today's summary"
                caption="Actual KAROBIX Control dashboard with sample data."
              />
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-brand-800">01 · KAROBIX Control</p>
                <h3 className="mk-h3 mt-3">See the whole day, not yesterday's summary.</h3>
                <p className="mt-4 text-[15px] leading-relaxed text-ink-600">
                  The owner workspace puts sales, payments, floor activity and stock warnings on one screen, then lets you go deeper through analytics, reports and the activity log.
                </p>
                <ul className="mt-5 space-y-2.5">
                  <CheckRow>Sales trend with branch and date filters</CheckRow>
                  <CheckRow>Live ribbon for tables, bill requests, kitchen tickets and low stock</CheckRow>
                  <CheckRow>Recent orders beside payment method totals</CheckRow>
                </ul>
                <div className="mt-6"><ArrowLink to="/product#module-owner-control">See Owner Control Centre</ArrowLink></div>
              </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-14">
              <div className="lg:order-2">
                <ProductShot
                  src="/product/billing.webp"
                  label="KAROBIX Control · Billing counter"
                  alt="KAROBIX billing counter showing bill requests, open orders and collection summary"
                  caption="Actual billing counter screen with sample data."
                />
              </div>
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-brand-800">02 · POS and Billing</p>
                <h3 className="mk-h3 mt-3">A calmer counter at the busiest hour.</h3>
                <p className="mt-4 text-[15px] leading-relaxed text-ink-600">
                  Bill requests, open orders and unpaid invoices sit in priority order. Discounts can require approval, payments stay tied to the invoice, and every refund leaves a credit note.
                </p>
                <ul className="mt-5 space-y-2.5">
                  <CheckRow>Sequential GST invoices with print and Save as PDF</CheckRow>
                  <CheckRow>Multiple payments per invoice, counter or sandbox simulation</CheckRow>
                  <CheckRow>Refund requests with approval and audit trail</CheckRow>
                </ul>
                <div className="mt-6"><ArrowLink to="/product#module-pos-billing">See POS and Billing</ArrowLink></div>
              </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14">
              <ProductShot
                src="/product/kitchen.webp"
                label="KAROBIX Kitchen · Ticket board"
                alt="KAROBIX Kitchen display board with tickets grouped by status"
                caption="Actual KAROBIX Kitchen board with sample data."
              />
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-brand-800">03 · KAROBIX Kitchen</p>
                <h3 className="mk-h3 mt-3">The kitchen sees only what to cook next.</h3>
                <p className="mt-4 text-[15px] leading-relaxed text-ink-600">
                  Orders split into tickets by station the moment they are sent. Kitchen staff sign in separately and move tickets through a clear flow without touching the billing counter.
                </p>
                <ul className="mt-5 space-y-2.5">
                  <CheckRow>New, Accepted, Preparing, Ready and Served states</CheckRow>
                  <CheckRow>Station filter and automatic refresh</CheckRow>
                  <CheckRow>Print-only KOT view through the browser</CheckRow>
                </ul>
                <div className="mt-6"><ArrowLink to="/product#module-kitchen">See Kitchen Display System</ArrowLink></div>
              </div>
            </div>

            <div className="grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center lg:gap-14">
              <div className="lg:order-2 grid grid-cols-2 gap-4 sm:gap-6">
                <PhoneShot
                  src="/product/go-tables.webp"
                  alt="KAROBIX Go floor plan on a phone showing table availability"
                  caption="KAROBIX Go · Tables"
                />
                <PhoneShot
                  className="mt-8"
                  src="/product/go-menu.webp"
                  alt="KAROBIX Go menu on a phone showing dishes and add buttons"
                  caption="KAROBIX Go · Menu"
                />
              </div>
              <div>
                <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-brand-800">04 · KAROBIX Go</p>
                <h3 className="mk-h3 mt-3">A waiter app that fits in one hand and survives a weak signal.</h3>
                <p className="mt-4 text-[15px] leading-relaxed text-ink-600">
                  Staff open the floor plan on the phone they already carry, build the order from the menu and send it to the kitchen. If the network drops, new orders wait on the device and sync when the signal returns.
                </p>
                <ul className="mt-5 space-y-2.5">
                  <CheckRow>Installable home-screen web app (PWA) for Android and iOS</CheckRow>
                  <CheckRow>Offline order queue with duplicate-safe sync</CheckRow>
                  <CheckRow>Table status, menu search, variants, add-ons and notes</CheckRow>
                </ul>
                <p className="mt-4 text-[12px] leading-relaxed text-muted">
                  KAROBIX Go is an installable web app today. A native Android APK is not packaged.
                </p>
                <div className="mt-5"><ArrowLink to="/product#module-go">See KAROBIX Go</ArrowLink></div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* 6. Core modules index */}
      <section className="border-y border-[#eadbcb] bg-canvas">
        <Container className="mk-section">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <Eyebrow>05 · Core modules</Eyebrow>
              <h2 className="mk-display-sm mt-4">Sixteen modules. One shared record.</h2>
              <p className="mk-lead mt-5">Use the whole system, or start with the counter and add kitchen, stock and reports as your team is ready.</p>
            </div>
            <Link to="/features" className={`${btnSecondary} hidden shrink-0 sm:inline-flex`}>See every feature</Link>
          </div>
          <div className="mt-9 grid border-t-2 border-ink-900 bg-white md:grid-cols-2">
            {MODULES.map((module, index) => (
              <Link
                key={module.slug}
                to={`/product#module-${module.slug}`}
                className={`group flex items-start gap-4 border-b border-[#eadbcb] px-4 py-4 transition-colors hover:bg-brand-50 sm:px-6 sm:py-5 md:odd:border-r ${
                  index === MODULES.length - 1 && MODULES.length % 2 === 1 ? "md:col-span-2" : ""
                }`}
              >
                <span className="w-6 shrink-0 pt-0.5 text-[11px] font-bold tabular-nums text-brand-700">{String(index + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-ink-900 group-hover:text-brand-900">{module.name}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-600">{module.short}</span>
                </span>
                <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-brand-700" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* 7. How KAROBIX works */}
      <section className="mk-section bg-white">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
            <div>
              <Eyebrow>06 · Getting started</Eyebrow>
              <h2 className="mk-display-sm mt-4">From first conversation to first bill.</h2>
              <p className="mk-lead mt-5">
                A new restaurant does not need a long IT project. Start with the floor, menu and team, then bring stock and reports online as the routine settles.
              </p>
              <div className="mt-7"><ArrowLink to="/how-it-works">See the full onboarding journey</ArrowLink></div>
            </div>
            <ol className="border-t border-ink-900">
              {[
                ["Tell us about your restaurant", "Share your business type, branch count and the part of service that causes the most friction."],
                ["Request a walkthrough", "We contact you to confirm a time, then show the flow with your kind of menu and floor."],
                ["Set up the workspace", "Create your business profile, first branch, taxes and workspace in the onboarding steps."],
                ["Bring in menu and team", "Add dishes and staff by hand or with Smart Import. Invite people to the right role."],
                ["Start operating and review", "Take the first order, print the first bill and review the day in KAROBIX Control."],
              ].map(([title, text], index) => (
                <li key={title} className="grid grid-cols-[42px_minmax(0,1fr)] gap-3 border-b border-[#eadbcb] py-5">
                  <span className="mk-serif text-[22px] italic leading-none text-brand-600" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3 className="text-[16px] font-bold text-ink-900">{title}</h3>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-ink-600">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>

      {/* 8. Role experiences */}
      <section className="bg-ink-900 text-white">
        <Container className="mk-section">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-300">07 · Built for each role</p>
              <h2 className="mk-display-sm mt-4 !text-white">Different jobs. One shared truth.</h2>
              <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-[#d4cbc2]">
                A waiter does not need an owner's chart of accounts, and an owner should not need to walk the floor to know what is happening. Each role gets a screen shaped for its work, with permissions enforced on the server.
              </p>
            </div>
            <div className="border-t border-[#544c45]">
              {ROLE_VIEWS.map((role) => (
                <div key={role.role} className="grid gap-4 border-b border-[#544c45] py-6 sm:grid-cols-[48px_minmax(0,1fr)] sm:gap-5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#5d544c] bg-[#332e2a] text-brand-300">
                    <role.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-300">{role.role}</p>
                    <h3 className="mt-1.5 text-[18px] font-bold leading-snug text-white">{role.headline}</h3>
                    <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#c8beb5]">{role.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* 9. Business benefits */}
      <section className="mk-section bg-canvas">
        <Container>
          <div className="max-w-3xl">
            <Eyebrow>08 · Business benefits</Eyebrow>
            <h2 className="mk-display-sm mt-4">One source of truth means fewer calls to find out what happened.</h2>
            <p className="mk-lead mt-5">These are practical outcomes from connecting the records, not inflated statistics.</p>
          </div>
          <div className="mt-10 grid gap-x-12 gap-y-0 border-t border-ink-900 md:grid-cols-2">
            {BENEFITS.map(([title, text]) => (
              <div key={title} className="border-b border-[#eadbcb] py-6">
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

      {/* 10. Mobile and desktop */}
      <section className="border-y border-[#eadbcb] bg-white">
        <Container className="mk-section">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-16">
            <div>
              <Eyebrow>09 · Mobile and desktop</Eyebrow>
              <h2 className="mk-display-sm mt-4">The right screen for where the work happens.</h2>
              <p className="mk-lead mt-5">
                Waiters work on phones. Cashiers work at a counter. The kitchen reads a large screen from a few feet away. Owners check the day from a laptop or phone. KAROBIX shapes each view for its place, using one shared database.
              </p>
              <div className="mt-7 space-y-5">
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-100 text-brand-800"><Smartphone className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Phones for the floor</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink-600">Install KAROBIX Go from the browser. It opens full-screen, keeps menu and floor data on the device and queues new orders when data drops.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-100 text-brand-800"><CloudOff className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Weak networks handled honestly</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink-600">Queued orders are marked as unsynced. Payments are never marked paid offline, and the app never claims a ticket reached the kitchen until it did.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-100 text-brand-800"><LayoutGrid className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Desktop for depth</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink-600">Billing, inventory, menu, attendance and reports use the extra space of a counter or office screen without shrinking the phone experience.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:gap-7">
              <PhoneShot src="/product/go-tables.webp" alt="KAROBIX Go floor plan with table tiles" caption="Floor plan with live table status." />
              <PhoneShot className="mt-10" src="/product/go-menu.webp" alt="KAROBIX Go menu with dish list and add buttons" caption="Menu with variants, add-ons and notes." />
            </div>
          </div>
        </Container>
      </section>

      {/* 11. Onboarding */}
      <section className="mk-section bg-canvas">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
            <div>
              <Eyebrow>10 · Onboarding</Eyebrow>
              <h2 className="mk-display-sm mt-4">A guided start, with the owner in control.</h2>
              <p className="mk-lead mt-5">
                You can set up KAROBIX yourself or ask for white-glove help. Our implementation specialist can work inside your workspace only after you authorise time-limited access and choose whether financial and employee data are visible.
              </p>
              <ul className="mt-6 space-y-2.5">
                <CheckRow>A phased onboarding tracker with tasks, comments and approvals</CheckRow>
                <CheckRow>An 18-item launch checklist before go-live</CheckRow>
                <CheckRow>Access can be revoked at any time, and every action is logged</CheckRow>
              </ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/book-demo" className={btnPrimary}>Book a demo</Link>
                <Link to="/how-it-works" className={btnSecondary}>See how onboarding works</Link>
              </div>
            </div>
            <div className="border border-[#e3d3c3] bg-white p-5 sm:p-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">What to keep ready</p>
              <ol className="mt-4 space-y-4">
                {[
                  ["Business details", "Restaurant name, branch address, GSTIN if registered, and the invoice prefix you prefer."],
                  ["Menu and prices", "Dishes, categories, tax rates, variants and kitchen stations. Bring a spreadsheet or let Smart Import read a file."],
                  ["Tables and areas", "Your dining sections and table numbers, plus any reservations you already know."],
                  ["Team and roles", "Who needs a login, which branch they work in and what they are allowed to do."],
                  ["Opening stock and suppliers", "Ingredients, opening quantities, reorder levels and regular suppliers if you want stock tracking."],
                ].map(([title, text], index) => (
                  <li key={title} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-900">{index + 1}</span>
                    <div>
                      <p className="text-[14px] font-bold text-ink-900">{title}</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-ink-600">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </Container>
      </section>

      {/* 12. FAQ */}
      <section className="border-t border-[#eadbcb] bg-white">
        <Container className="mk-section">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
            <div>
              <Eyebrow>11 · Common questions</Eyebrow>
              <h2 className="mk-display-sm mt-4">Straight answers before you talk to us.</h2>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink-600">
                Including the practical limits: live payments are not enabled, KAROBIX Go is an installable web app, and online ordering connectors are not built yet.
              </p>
              <div className="mt-6"><ArrowLink to="/faq">Read all FAQs</ArrowLink></div>
            </div>
            <FaqAccordion items={homeFaqs} idPrefix="home-faq" defaultOpenFirst />
          </div>
        </Container>
      </section>

      {/* 13. Final CTA */}
      <CtaBand />

    </>
  );
}
