import { Link } from "react-router-dom";
import { usePageMeta } from "../../marketing/seo";
import { ArrowLink, btnPrimary, CheckRow, Container, CtaBand, Eyebrow, PageIntro } from "../../marketing/components";
import { ARTICLES } from "../../marketing/articles";

const GUIDES = [
  {
    id: "launch-checklist",
    number: "01",
    title: "A practical launch checklist",
    summary: "Eighteen things worth checking before your first live service on KAROBIX.",
  },
  {
    id: "module-order",
    number: "02",
    title: "Choosing modules without switching everything on at once",
    summary: "A sensible adoption order from billing and kitchen to stock, reports and multi-branch.",
  },
  {
    id: "offline-go",
    number: "03",
    title: "How KAROBIX Go behaves when the network drops",
    summary: "What is cached, what waits in the queue, what needs a connection and how duplicate orders are prevented.",
  },
  {
    id: "payments-refunds",
    number: "04",
    title: "Payments and refunds, explained plainly",
    summary: "Counter payments, labelled sandbox simulations, partial refunds, credit notes and failed attempts.",
  },
  {
    id: "smart-import",
    number: "05",
    title: "Bringing your existing data in with Smart Import",
    summary: "Supported files, the nine import types, draft review and keeping source documents private.",
  },
  {
    id: "access-control",
    number: "06",
    title: "Who can see what: roles, branches and audit",
    summary: "Server-side permissions, branch scope, platform administration and owner-approved specialist access.",
  },
];

const CHECKLIST = [
  "Confirm your business name, address, GSTIN and invoice prefix with your accountant.",
  "Set tax components and choose tax-inclusive or tax-exclusive pricing to match your menu.",
  "Create dining areas and tables in the order your floor team uses them.",
  "Add menu categories and at least your core dishes, with prices and GST rates.",
  "Map each dish to its kitchen station — main kitchen, beverages, desserts or bakery.",
  "Add variants and add-on modifiers for the dishes that need them.",
  "Invite staff to their own accounts and assign the right role and branch.",
  "Switch off demo payment methods you do not want the counter to use.",
  "Decide who can approve discounts and who can request or approve refunds.",
  "Test one full cycle: order → KOT → bill request → invoice → payment.",
  "Test KAROBIX Go on the actual phone and network your waiters will use.",
  "Test a queued offline order, restore the network and confirm only one order arrives.",
  "Enter opening stock quantities and reorder levels for key ingredients.",
  "Add recipes for the dishes whose stock usage you want to track automatically.",
  "Add regular suppliers and receive one test purchase order into stock.",
  "Create the expense categories your owner uses every week.",
  "Print one invoice and one KOT on the printer and browser you will use.",
  "Review the dashboard and one report after your first service, and note anything your team found confusing.",
];

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[14px] leading-relaxed text-ink-700">
      <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export default function ResourcesPage() {
  usePageMeta("/resources");

  return (
    <>
      <PageIntro
        eyebrow="Resources"
        title={
          <>
            Practical guides for running a restaurant <span className="italic text-brand-700">on one record.</span>
          </>
        }
        lead="Short, honest guides written for owners and managers preparing to use KAROBIX. No gated PDFs and no inflated promises — everything is on this page."
      >
        <nav aria-label="Resource guides" className="grid gap-x-6 gap-y-2 border-t border-[color:var(--mk-line)] pt-5 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDES.map((guide) => (
            <a key={guide.id} href={`#${guide.id}`} className="flex items-baseline gap-2 py-1 text-[13.5px] font-semibold text-ink-700 hover:text-brand-800 hover:underline hover:underline-offset-4">
              <span className="text-[10.5px] font-bold tabular-nums text-brand-700">{guide.number}</span>
              <span>{guide.title}</span>
            </a>
          ))}
        </nav>
      </PageIntro>

      <section className="border-b border-[color:var(--mk-line)] bg-canvas">
        <Container className="py-10 sm:py-14">
          <div className="max-w-3xl">
            <Eyebrow>Guides and articles</Eyebrow>
            <h2 className="mk-display-sm mt-3">Original guides for restaurant owners and managers.</h2>
            <p className="mk-lead mt-4">
              Practical reads on choosing software, GST billing, kitchen tickets, stock control and online ordering. Written by the KAROBIX team and reviewed for accuracy.
            </p>
            <div className="mt-5 border-l-2 border-brand-500 bg-white px-4 py-4 sm:px-5">
              <h3 className="text-[13px] font-bold text-ink-900">How our guides are written</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-600">
                Every guide is written in-house by the people who build and support the KAROBIX restaurant system. We check product details against the current build, state current limits, show the updated date and do not publish paid placements or invented reviews. Send corrections to{" "}
                <a href="mailto:hello@karobix.in" className="font-semibold text-brand-800 underline underline-offset-2">hello@karobix.in</a>.
              </p>
            </div>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ARTICLES.map((article) => (
              <article key={article.slug} className="flex flex-col border border-[color:var(--mk-line-strong)] bg-white p-5">
                <p className="text-[11.5px] font-semibold text-brand-700">{article.eyebrow} · {article.readMinutes} min read</p>
                <h3 className="mt-2 text-[17px] font-bold leading-snug tracking-tight text-ink-900">
                  <Link to={article.path} className="hover:text-brand-800 hover:underline hover:underline-offset-4">{article.h1}</Link>
                </h3>
                <p className="mt-2 flex-1 text-[13.5px] leading-relaxed text-ink-600">{article.description}</p>
                <div className="mt-4">
                  <ArrowLink to={article.path}>Read the guide</ArrowLink>
                </div>
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-10 sm:py-14">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.55fr)_minmax(0,1.45fr)] lg:gap-14">
            {/* Side index */}
            <aside className="hidden lg:block">
              <div className="sticky top-28 border-t-2 border-ink-900 pt-4">
                <p className="text-[12.5px] font-semibold text-ink-500">In this section</p>
                <ol className="mt-3 space-y-3">
                  {GUIDES.map((guide) => (
                    <li key={guide.id}>
                      <a href={`#${guide.id}`} className="block border-b border-[color:var(--mk-line)] pb-3 hover:text-brand-800">
                        <span className="text-[10.5px] font-bold tabular-nums text-brand-700">{guide.number}</span>
                        <span className="mt-0.5 block text-[13.5px] font-semibold leading-snug text-ink-800">{guide.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 bg-canvas p-4">
                  <p className="text-[12.5px] leading-relaxed text-ink-600">Have a workflow question that is not covered here?</p>
                  <div className="mt-2"><ArrowLink to="/contact">Ask the team</ArrowLink></div>
                </div>
              </div>
            </aside>

            <div className="space-y-14 sm:space-y-20">
              {/* 01 */}
              <article id="launch-checklist" className="scroll-mt-28">
                <p className="text-[12.5px] font-semibold text-brand-700">Guide 01</p>
                <h2 className="mk-display-sm mt-2 text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">A practical launch checklist</h2>
                <p className="mk-lead mt-4">
                  Work through this before a live service. You do not need every item on day one, but the first eleven make a real difference to opening week.
                </p>
                <ol className="mt-6 grid gap-x-8 gap-y-0 border-t border-ink-900 sm:grid-cols-2">
                  {CHECKLIST.map((item, index) => (
                    <li key={item} className="flex gap-3 border-b border-[color:var(--mk-line)] py-3.5">
                      <span className="w-5 shrink-0 pt-0.5 text-[11px] font-bold tabular-nums text-brand-700">{String(index + 1).padStart(2, "0")}</span>
                      <span className="text-[13.5px] leading-relaxed text-ink-700">{item}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-[12.5px] leading-relaxed text-muted">
                  The in-app onboarding tracker includes its own 18-point launch checklist, plus tasks, comments and approvals for guided setups.
                </p>
              </article>

              {/* 02 */}
              <article id="module-order" className="scroll-mt-28 border-t border-[color:var(--mk-line)] pt-10">
                <p className="text-[12.5px] font-semibold text-brand-700">Guide 02</p>
                <h2 className="mk-display-sm mt-2 text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">Choosing modules without switching everything on at once</h2>
                <p className="mk-lead mt-4">
                  KAROBIX works as one connected system, but your team does not have to learn every screen in week one. This is a suggested adoption order, not a pricing plan.
                </p>
                <div className="mt-6 space-y-5">
                  {[
                    ["Stage 1 · Run service", "Menu, tables, order flow, KAROBIX Go, KAROBIX Kitchen and billing. This is the core loop. Get it comfortable before adding anything else."],
                    ["Stage 2 · Control stock and costs", "Ingredients, recipes, opening stock, suppliers, purchase receipts, wastage and expenses. Add this once the counter and kitchen are consistent, because recipe deductions depend on accurate billing."],
                    ["Stage 3 · Review and expand", "Owner analytics, the full report set, Smart Import for existing records, approval workflows, attendance and additional branches. Use the first weeks of real data to decide what matters."],
                  ].map(([title, text]) => (
                    <div key={title} className="border-l-2 border-brand-500 bg-canvas px-4 py-4">
                      <h3 className="text-[15px] font-bold text-ink-900">{title}</h3>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">{text}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-5 text-[14px] leading-relaxed text-ink-600">
                  A useful rule: only enable a module when someone owns it. Recipes need a kitchen lead to verify quantities; stock needs whoever receives goods; approvals need an owner or manager who will actually respond during service.
                </p>
                <div className="mt-4"><ArrowLink to="/product">See all 16 modules</ArrowLink></div>
              </article>

              {/* 03 */}
              <article id="offline-go" className="scroll-mt-28 border-t border-[color:var(--mk-line)] pt-10">
                <p className="text-[12.5px] font-semibold text-brand-700">Guide 03</p>
                <h2 className="mk-display-sm mt-2 text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">How KAROBIX Go behaves when the network drops</h2>
                <p className="mk-lead mt-4">
                  Mobile signal inside a restaurant is rarely perfect. KAROBIX Go is designed to keep taking new orders without pretending everything reached the kitchen.
                </p>
                <ul className="mt-6 space-y-3">
                  <Bullet><span><strong className="text-ink-900">What is stored on the device:</strong> a local copy of the floor plan and menu, so tables and dishes can still be browsed.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">What happens offline:</strong> new orders are saved in a queue inside the browser and marked as unsynced. They are not shown as sent to the kitchen until they sync.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">What happens on reconnect:</strong> queued orders are sent automatically. Each order carries a unique client ID, so a retry cannot create a duplicate order.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">Payments:</strong> never marked paid offline. Payment recording stays at the counter with a connection.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">Adding a round:</strong> needs a connection to the existing order; only new orders are queued offline.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">Other screens:</strong> billing, KAROBIX Kitchen, inventory, reports and owner screens need network access.</span></Bullet>
                </ul>
                <div className="mt-6 border border-[color:var(--mk-line-strong)] bg-canvas p-4 text-[13.5px] leading-relaxed text-ink-700">
                  <strong className="text-ink-900">For staff training:</strong> if a phone shows an unsynced order, do not re-enter it at the counter. Let it sync, or ask the cashier to check the orders list first. KAROBIX Go is an installable web app today; no native Android package is distributed.
                </div>
                <div className="mt-4"><ArrowLink to="/product#module-go">See the KAROBIX Go module</ArrowLink></div>
              </article>

              {/* 04 */}
              <article id="payments-refunds" className="scroll-mt-28 border-t border-[color:var(--mk-line)] pt-10">
                <p className="text-[12.5px] font-semibold text-brand-700">Guide 04</p>
                <h2 className="mk-display-sm mt-2 text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">Payments and refunds, explained plainly</h2>
                <p className="mk-lead mt-4">
                  KAROBIX records payments; it does not process live gateway money in this build. Being clear about that avoids confusion at the counter.
                </p>
                <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Counter payments</h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">Cash, UPI, card or other payment that staff have already collected. They are recorded against the invoice and complete immediately. A card reference can be typed in; card numbers and CVV are never collected or stored.</p>
                  </div>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Sandbox gateway payments</h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">Clearly labelled simulations for demonstrations and training. They start as pending and finish only when a staff member simulates a success or failure. No real money moves. Live gateway processing, settlement and live gateway refunds are disabled.</p>
                  </div>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Refunds</h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">A refund is requested against a successful payment and approved by someone with refund permission. The remaining refundable amount is calculated in paise from the original payment minus completed refunds. Over-refunds are rejected. A failed refund is not marked as returned and can be retried. A fully refunded payment cannot be refunded again.</p>
                  </div>
                  <div>
                    <h3 className="text-[15px] font-bold text-ink-900">Credit notes and stock</h3>
                    <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">Each successful refund creates a credit note and an audit entry. If a dish was linked to a recipe, the corresponding ingredient quantities are reversed proportionally. The original invoice and payment remain in history.</p>
                  </div>
                </div>
                <div className="mt-4"><ArrowLink to="/faq#billing-payments">Read billing and payment FAQs</ArrowLink></div>
              </article>

              {/* 05 */}
              <article id="smart-import" className="scroll-mt-28 border-t border-[color:var(--mk-line)] pt-10">
                <p className="text-[12.5px] font-semibold text-brand-700">Guide 05</p>
                <h2 className="mk-display-sm mt-2 text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">Bringing your existing data in with Smart Import</h2>
                <p className="mk-lead mt-4">
                  Most restaurants already have a menu spreadsheet, a staff list and maybe an opening stock sheet. Smart Import turns those files into drafts that a person reviews.
                </p>
                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                  <div>
                    <h3 className="text-[13px] font-semibold text-ink-700">Supported sources</h3>
                    <ul className="mt-3 space-y-2.5">
                      <CheckRow>Excel workbooks and CSV files</CheckRow>
                      <CheckRow>PDF files with a real text layer</CheckRow>
                      <CheckRow>One image per job through English OCR</CheckRow>
                      <CheckRow>Pasted text for a quick list</CheckRow>
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold text-ink-700">Import types</h3>
                    <p className="mt-3 text-[13.5px] leading-relaxed text-ink-600">Menu categories, products, employees, suppliers, customers, expenses, opening stock, purchase invoices and recipes. A full menu import can combine categories and products in one file.</p>
                  </div>
                </div>
                <ul className="mt-6 space-y-3 border-t border-[color:var(--mk-line)] pt-5">
                  <Bullet><span><strong className="text-ink-900">Nothing goes live blindly:</strong> each row is shown as a draft with a confidence score and warnings. Duplicates are flagged. You approve all, approve selected or reject rows.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">Scanned PDFs:</strong> a PDF without a text layer cannot be read as text. Upload a clear image instead, or paste the list.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">Employee imports are restricted:</strong> only work details are read. Password, Aadhaar, PAN, bank and UPI columns are skipped.</span></Bullet>
                  <Bullet><span><strong className="text-ink-900">Source files stay private:</strong> the document is stored in the branch's private Document Centre with authenticated downloads, an access log and a manual purge action after retention.</span></Bullet>
                </ul>
                <div className="mt-4"><ArrowLink to="/product#module-smart-import">See Smart Import in the product</ArrowLink></div>
              </article>

              {/* 06 */}
              <article id="access-control" className="scroll-mt-28 border-t border-[color:var(--mk-line)] pt-10">
                <p className="text-[12.5px] font-semibold text-brand-700">Guide 06</p>
                <h2 className="mk-display-sm mt-2 text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">Who can see what: roles, branches and audit</h2>
                <p className="mk-lead mt-4">
                  Access in KAROBIX is not just a hidden button. Permissions, branch scope and business ownership are checked on the server for every request.
                </p>
                <div className="mt-6 space-y-5">
                  {[
                    ["Roles", "Each employee has a role such as owner, branch manager, cashier, waiter, kitchen or inventory manager. The role decides which screens and API actions are allowed. Owners can also grant permissions such as discount, refund or report approval."],
                    ["Branch scope", "A branch-scoped user is pinned to their assigned outlet, so a manager at one branch cannot read or change another branch's tables, sales or stock. Owners and company administrators can switch between branches or view all branches."],
                    ["Your data stays yours", "Every business record carries a tenant ID. A request for another tenant's record returns not found, not data. Platform administrators see aggregate organisation counts, not restaurant operational pages."],
                    ["Specialist access", "An implementation specialist can enter a workspace only after the owner authorises time-limited access and chooses separately whether financial and employee data are visible. Access can be revoked early and every action is logged."],
                    ["Audit trail", "Logins, invoice cancellations, discount and refund decisions, payments, stock movements and permission changes are recorded with the actor and time. Entries are append-only."],
                  ].map(([title, text]) => (
                    <div key={title} className="grid gap-2 border-b border-[color:var(--mk-line)] pb-5 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-6">
                      <h3 className="text-[14.5px] font-bold text-ink-900">{title}</h3>
                      <p className="text-[14px] leading-relaxed text-ink-600">{text}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap gap-4">
                  <ArrowLink to="/faq#setup-security">Setup and security FAQs</ArrowLink>
                  <Link to="/book-demo" className={`${btnPrimary} min-h-[42px] px-4 text-[13px]`}>Book a demo</Link>
                </div>
              </article>
            </div>
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Have a question?"
        title="If a guide does not answer it, ask us directly."
        text="We would rather give you a clear answer before you commit time to a demo."
      />
    </>
  );
}
