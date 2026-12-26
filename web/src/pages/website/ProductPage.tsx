import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { MODULES } from "../../marketing/modules";
import { ArrowLink, btnPrimary, btnSecondary, Container, CtaBand, Eyebrow, PageIntro, ProductShot } from "../../marketing/components";

const FLOW_DETAIL = [
  {
    step: "01",
    title: "Order created",
    who: "KAROBIX Go or billing counter",
    text: "The waiter or cashier picks a table or takeaway, adds dishes with variants, add-ons and notes, and sends the order. KAROBIX checks table availability, prices the items, calculates tax and saves the order with a unique client ID.",
  },
  {
    step: "02",
    title: "Kitchen tickets created",
    who: "KAROBIX Kitchen",
    text: "In the same transaction, items are split into kitchen tickets by station. The kitchen board shows new tickets. The floor sees the order is sent, and the table status updates.",
  },
  {
    step: "03",
    title: "Kitchen prepares",
    who: "KAROBIX Kitchen",
    text: "Kitchen staff move tickets through Accepted, Preparing, Ready and Served. Each change is recorded on the ticket with timestamps.",
  },
  {
    step: "04",
    title: "Bill requested and invoiced",
    who: "KAROBIX Control · Billing",
    text: "The waiter requests the bill. The cashier sees it in the bill request queue, applies an approved discount if needed and generates a sequential GST invoice with a printable tax breakdown.",
  },
  {
    step: "05",
    title: "Payment recorded",
    who: "Billing counter",
    text: "A counter payment is recorded immediately. A sandbox gateway payment starts as pending and finishes only when a staff member simulates success or failure. On the first confirmed payment, recipe-linked stock is deducted through the ledger.",
  },
  {
    step: "06",
    title: "Everything updates",
    who: "Owner Control Centre",
    text: "The invoice, payment, stock ledger, table state, customer loyalty and audit trail are written together. Dashboard, analytics and reports show the change without a separate import.",
  },
];

const NOT_IN_BUILD = [
  ["Live payment gateway processing", "Provider checkout, capture, settlement and live refunds are not enabled. Counter recording and sandbox simulation are the supported paths today."],
  ["Online ordering connectors", "Zomato, Swiggy and own-website order ingestion are not built. Staff enter orders in KAROBIX Go or at the counter."],
  ["WhatsApp and SMS messages", "Notifications are in-app only. No messages are sent to customers or staff."],
  ["Accounting software sync", "Tally, Zoho Books and similar connectors are not built. Reports export to CSV."],
  ["AI business insights", "Analytics are deterministic totals from your records, not forecasts or generated advice."],
  ["Native Android app package", "KAROBIX Go is an installable web app (PWA). No APK or AAB is packaged."],
  ["Direct thermal printer control", "Invoices and KOTs print through the browser dialog. Silent ESC-POS printing is not integrated."],
  ["Split-by-seat billing screen", "Multiple payments on one invoice are supported. A guided split-by-seat interface is not built."],
  ["Branch-only menu pricing screen", "The database design supports branch products. A dedicated screen to create branch-only menu prices is not built yet."],
];

const FLOW_LEDGER = [
  ["Order", "Kitchen tickets, billing queue, table status, order history"],
  ["Invoice", "Payments, credit notes, stock deduction or reversal, reports"],
  ["Payment", "Refund balance, owner dashboard, payment reports, reconciliation"],
  ["Stock movement", "Branch balance, recipe usage, low stock warnings, inventory reports"],
  ["Employee and role", "Permissions across every module, waiter orders, attendance"],
];

export default function ProductPage() {
  usePageMeta("/product");

  return (
    <>
      <PageIntro
        eyebrow="Product"
        title={
          <>
            One connected restaurant <span className="italic text-brand-700">operating system.</span>
          </>
        }
        lead="KAROBIX connects the work of a restaurant from the first order to the owner's review. Start with the modules you need today, then add more without moving to another system."
        aside={
          <div className="border border-[color:var(--mk-line-strong)] bg-white p-5">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-800">Current release</p>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-600">
              Every module on this page is present in the current KAROBIX application. Capabilities that are planned or not included are listed separately near the bottom.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/book-demo" className={`${btnPrimary} min-h-[42px] px-4 text-[13px]`}>Book a demo</Link>
              <Link to="/features" className={`${btnSecondary} min-h-[42px] px-4 text-[13px]`}>Compare features</Link>
            </div>
          </div>
        }
      />

      {/* What is KAROBIX */}
      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <Eyebrow>What it is</Eyebrow>
              <h2 className="mk-display-sm mt-4">A shared record for the whole restaurant.</h2>
            </div>
            <div>
              <p className="text-[17px] leading-[1.65] text-ink-800">
                KAROBIX is built as a connected restaurant operating system, not a collection of separate apps. A single order feeds the kitchen, the bill, the payment, the stock ledger and the owner's reports.
              </p>
              <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-600">
                That design does two things. It removes repeated entry for staff, and it gives owners numbers they can trace back to the exact order or ledger movement. Each module below works on its own, but the value grows when they share the same database.
              </p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {["One order record", "One stock ledger", "One audit trail"].map((item) => (
                  <div key={item} className="flex items-center gap-2 border-t-2 border-brand-500 bg-canvas px-3.5 py-3 text-[13px] font-bold text-ink-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /> {item}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Module index */}
      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-10 sm:py-12">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="mk-h3">Explore the 16 modules</h2>
            <p className="text-[12.5px] text-muted">Jump to a module</p>
          </div>
          <nav aria-label="Product modules" className="mt-5 grid gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
            {MODULES.map((module, index) => (
              <a
                key={module.slug}
                href={`#module-${module.slug}`}
                className="group flex items-baseline gap-2 border-b border-[color:var(--mk-line)] py-2 text-[13.5px] font-semibold text-ink-700 hover:text-brand-800"
              >
                <span className="w-5 shrink-0 text-[10.5px] font-bold tabular-nums text-brand-700">{String(index + 1).padStart(2, "0")}</span>
                <span className="group-hover:underline group-hover:underline-offset-4">{module.name}</span>
              </a>
            ))}
          </nav>
        </Container>
      </section>

      {/* Modules */}
      <section className="bg-white">
        <Container className="py-6 sm:py-10">
          {MODULES.map((module, index) => (
            <article key={module.slug} id={`module-${module.slug}`} className="scroll-mt-28 border-b border-[color:var(--mk-line)] py-10 first:pt-4 sm:py-14">
              <div className={module.image ? "grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start lg:gap-14" : "max-w-4xl"}>
                <div className={module.image && index % 2 === 1 ? "lg:order-2" : ""}>
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-800">
                    Module {String(index + 1).padStart(2, "0")} / {String(MODULES.length).padStart(2, "0")}
                  </p>
                  <h2 className="mk-display-sm mt-3 text-[clamp(1.7rem,1.3rem+1.5vw,2.5rem)]">{module.name}</h2>
                  <p className="mt-4 text-[16px] leading-relaxed text-ink-700">{module.description}</p>
                  <ul className="mt-5 space-y-2.5">
                    {module.points.map((point) => (
                      <li key={point} className="flex items-start gap-3 text-[14px] leading-relaxed text-ink-600">
                        <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {module.image && (
                  <div className={index % 2 === 1 ? "lg:order-1" : ""}>
                    {module.slug === "go" ? (
                      <div className="mx-auto grid max-w-[360px] grid-cols-2 gap-4">
                        <ProductShot
                          src="/product/go-tables.webp"
                          label="KAROBIX Go · Floor plan"
                          alt={module.imageAlt ?? ""}
                          width={780}
                          height={1688}
                          caption={module.imageCaption}
                        />
                        <div className="pt-10">
                          <ProductShot
                            src="/product/go-menu.webp"
                            label="KAROBIX Go · Menu"
                            alt="KAROBIX Go menu on a phone showing dish categories, prices and add buttons"
                            width={780}
                            height={1688}
                          />
                        </div>
                      </div>
                    ) : (
                      <ProductShot
                        src={module.image}
                        label={module.imageLabel ?? module.name}
                        alt={module.imageAlt ?? `${module.name} in KAROBIX`}
                        caption={module.imageCaption}
                      />
                    )}
                  </div>
                )}
              </div>
            </article>
          ))}
        </Container>
      </section>

      {/* Data flow */}
      <section id="data-flow" className="scroll-mt-24 border-y border-[color:var(--mk-line)] bg-brand-100/55">
        <Container className="mk-section">
          <div className="max-w-3xl">
            <Eyebrow>How information flows</Eyebrow>
            <h2 className="mk-display-sm mt-4">Follow one order through the whole system.</h2>
            <p className="mk-lead mt-5">
              This is the path an order takes in KAROBIX today. The important part is not any single screen. It is that the next screen already has the record it needs.
            </p>
          </div>
          <ol className="mt-10 grid gap-5 lg:grid-cols-2">
            {FLOW_DETAIL.map((item) => (
              <li key={item.step} className="border-t-2 border-ink-900 bg-canvas p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="mk-serif text-[22px] italic text-brand-700">{item.step}</span>
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">{item.who}</span>
                </div>
                <h3 className="mt-2.5 text-[17px] font-bold text-ink-900">{item.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">{item.text}</p>
              </li>
            ))}
          </ol>

          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div>
              <h3 className="mk-h3">What moves between modules</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-600">
                When one record changes, the dependent records update in the same database transaction or through a recorded operation. Nothing is retyped into a second tool.
              </p>
              <p className="mt-4 border-l-2 border-brand-600 pl-4 text-[13.5px] leading-relaxed text-ink-700">
                Refunds and cancellations are additive. They create credit notes, reversals and audit entries. Original invoices and payments are never deleted or rewritten to hide a change.
              </p>
            </div>
            <div className="border-t border-ink-900 bg-canvas">
              {FLOW_LEDGER.map(([record, updates]) => (
                <div key={record} className="grid gap-1 border-b border-[color:var(--mk-line)] px-4 py-3.5 sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-[13px] font-bold text-ink-900">{record}</dt>
                  <dd className="text-[13.5px] leading-relaxed text-ink-600">{updates}</dd>
                </div>
              ))}
            </div>
          </div>
        </Container>
      </section>

      {/* Honest limits */}
      <section id="clear-boundaries" className="mk-section scroll-mt-24 bg-white">
        <Container>
          <div className="max-w-3xl">
            <Eyebrow>Clear boundaries</Eyebrow>
            <h2 className="mk-display-sm mt-4">What KAROBIX does not do today.</h2>
            <p className="mk-lead mt-5">
              Good software should be clear about its edges. These capabilities are not part of the current build. They are listed as planned or pending, not as working features.
            </p>
          </div>
          <div className="mt-9 grid border-t border-ink-900 sm:grid-cols-2">
            {NOT_IN_BUILD.map(([title, text], index) => (
              <div key={title} className={`border-b border-[color:var(--mk-line)] py-5 sm:odd:border-r sm:odd:pr-8 sm:even:pl-8 ${index % 2 === 0 ? "" : ""}`}>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Not in this build</span>
                </div>
                <h3 className="mt-1.5 text-[15.5px] font-bold text-ink-900">{title}</h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-ink-600">{text}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap gap-4 text-[14px]">
            <ArrowLink to="/faq">Read the FAQ for payment and setup details</ArrowLink>
            <ArrowLink to="/features">See every feature by category</ArrowLink>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Walk through the product"
        title="See the modules that matter to your restaurant."
        text="Tell us how your service runs. We will use that to focus the walkthrough on the screens your team will use every day."
      />
    </>
  );
}
