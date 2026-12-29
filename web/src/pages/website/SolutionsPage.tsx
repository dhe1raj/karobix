import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { usePageMeta } from "../../marketing/seo";
import { CheckRow, Container, CtaBand, Eyebrow, PageIntro, PhoneShot, ProductShot } from "../../marketing/components";
import { LANDING_PAGES } from "../../marketing/landing-pages";

const SEGMENTS = [
  {
    id: "restaurants",
    number: "01",
    name: "Restaurants",
    subtitle: "Table service with a busy floor and a real kitchen line.",
    intro:
      "Full-service restaurants balance guests, waiters, kitchen stations and a cashier at the same time. The day is a chain of handovers: order to kitchen, food to table, bill to counter, payment to the day's books.",
    needs: [
      "Waiters need to take and add to orders quickly without walking back to a terminal.",
      "The kitchen needs tickets split by station, with a clear order of work.",
      "The cashier needs bill requests, approved discounts and clean tax invoices.",
      "The owner needs sales, stock and staff activity without waiting for a manual report.",
    ],
    fit: ["Table areas, live table status and reservations", "KOT routed to main kitchen, beverages, desserts or bakery", "Bill request queue, GST invoice and multiple payments", "Recipes that deduct stock when a payment is confirmed"],
    reality: "KAROBIX handles dine-in service well. Formal split-by-seat billing is not built; several payments can still be recorded against one invoice.",
    image: "/product/tables.webp",
    label: "KAROBIX Control · Tables",
    alt: "Restaurant floor plan in KAROBIX with tables grouped by area and occupied and bill pending states",
    caption: "Actual KAROBIX table floor plan with sample data.",
  },
  {
    id: "cafes",
    number: "02",
    name: "Cafés",
    subtitle: "Quick service at the counter, with room to track what goes into every cup.",
    intro:
      "Cafés often run a short menu, a fast counter and a mix of dine-in and takeaway. The owner wants billing to stay simple while still knowing which items sell and how much stock is left.",
    needs: [
      "Fast counter billing with variants such as size, milk or add-ons.",
      "A menu that is easy to update when a seasonal item changes.",
      "A simple view of stock for milk, coffee, syrups, cups and bakery items.",
      "Daily sales and expense records that do not need an accountant to prepare.",
    ],
    fit: ["Counter POS with variants, modifiers and takeaway orders", "Recipe-linked stock deductions for drinks and dishes", "Daily sales, payment mix and expense reports", "Optional tables and KAROBIX Go for table service if you offer it"],
    reality: "KAROBIX does not include a customer self-ordering screen, a loyalty QR app or e-commerce ordering. Staff attach customers and loyalty points at the counter or table.",
    image: "/product/billing.webp",
    label: "KAROBIX Control · Billing counter",
    alt: "KAROBIX billing counter for a cafe showing bill requests and daily collection",
    caption: "Actual billing counter screen with sample data.",
  },
  {
    id: "quick-service",
    number: "03",
    name: "Quick-service restaurants",
    subtitle: "High-volume counters where the next order should take seconds, not screens.",
    intro:
      "In a QSR, the queue is always visible. Staff need a small number of fast actions for counter orders and takeaway, while the kitchen needs a clear list of tickets and the owner needs to see peak-hour sales.",
    needs: [
      "Counter billing that does not slow down during a rush.",
      "Kitchen tickets that appear as soon as the order is taken.",
      "A quick way to mark an item unavailable when it runs out.",
      "Sales and stock visibility by day and by branch.",
    ],
    fit: ["Counter POS with takeaway order type and multiple payments", "KAROBIX Kitchen display with station filter and statuses", "Menu availability controls", "Stock ledger with low stock indicators and daily sales reports"],
    reality: "There is no self-service kiosk, token display screen or aggregator order import. Orders are entered by staff through the counter or KAROBIX Go.",
    image: "/product/kitchen.webp",
    label: "KAROBIX Kitchen · Board",
    alt: "KAROBIX Kitchen display showing tickets grouped by preparation status",
    caption: "Actual KAROBIX Kitchen board with sample data.",
  },
  {
    id: "cloud-kitchens",
    number: "04",
    name: "Cloud kitchens",
    subtitle: "A kitchen-first operation with no dining room to manage.",
    intro:
      "A cloud kitchen still runs a full order-to-kitchen-to-dispatch flow, just without tables. The team needs to enter orders quickly, keep tickets visible and understand recipe costs and stock usage across a small menu.",
    needs: [
      "Takeaway and delivery order types without a floor plan.",
      "Kitchen tickets that stay on screen until the dish is packed.",
      "Recipes and ingredient stock to keep wastage under control.",
      "Sales reports that separate payment methods and track refunds.",
    ],
    fit: ["Dine-in, takeaway and delivery order types", "KAROBIX Kitchen display and printed KOTs", "Recipes, ingredient stock and wastage movements", "Sales, payment, refund and inventory reports"],
    reality: "KAROBIX does not connect to Zomato or Swiggy, and it does not track delivery riders. Orders placed on other platforms must be entered by staff or through KAROBIX Go.",
    image: "/product/inventory.webp",
    label: "KAROBIX Control · Inventory",
    alt: "KAROBIX inventory screen showing ingredients and reorder levels",
    caption: "Actual inventory stock screen with demo restaurant sample data.",
  },
  {
    id: "multi-outlet",
    number: "05",
    name: "Multi-outlet food businesses",
    subtitle: "One organisation, separate outlets, a single view for the owner.",
    intro:
      "As a food business grows past one outlet, the risk is not only reporting. It is keeping each outlet's tables, staff, stock and numbering separate while giving the owner a reliable comparison.",
    needs: [
      "Each branch keeps its own floor, staff, devices and stock.",
      "Branch managers only see the branch they are assigned to.",
      "Owners compare sales across outlets without merging data.",
      "Roles are controlled centrally without sharing one login.",
    ],
    fit: ["Branches with separate invoice prefixes, devices, tables and stock balances", "Branch-scoped roles enforced on the server", "All-branches and single-branch dashboard and reports", "Registered device records per branch"],
    reality: "A dedicated interface for branch-only menu pricing is not built yet. The database design includes branch products, and the team can discuss suitable options during a demo.",
    image: "/product/branches.webp",
    label: "KAROBIX Control · Branches",
    alt: "KAROBIX branches screen showing two outlets and registered devices",
    caption: "Actual multi-branch overview with demo restaurant sample data.",
  },
];

export default function SolutionsPage() {
  usePageMeta("/solutions");

  return (
    <>
      <PageIntro
        eyebrow="Solutions"
        title={
          <>
            Built for the way Indian <span className="italic text-brand-700">food businesses run.</span>
          </>
        }
        lead="A restaurant, a café and a cloud kitchen do not share the same day. KAROBIX adapts to the parts that matter while keeping one consistent record underneath."
      >
        <nav aria-label="Industry solutions" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[color:var(--mk-line)] pt-5 text-[13.5px] font-semibold text-ink-700">
          {SEGMENTS.map((segment) => (
            <a key={segment.id} href={`#${segment.id}`} className="hover:text-brand-800 hover:underline hover:underline-offset-4">
              {segment.name}
            </a>
          ))}
        </nav>
      </PageIntro>

      {SEGMENTS.map((segment, index) => (
        <section key={segment.id} id={segment.id} className={`scroll-mt-24 border-b border-[color:var(--mk-line)] ${index % 2 === 0 ? "bg-white" : "bg-canvas"}`}>
          <Container className="py-14 sm:py-20">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="mk-serif text-[26px] italic leading-none text-brand-600" aria-hidden="true">{segment.number}</span>
                  <h2 className="mk-display-sm text-[clamp(1.9rem,1.4rem+2vw,2.9rem)]">{segment.name}</h2>
                </div>
                <p className="mk-serif mt-3 text-[19px] leading-snug text-ink-700 italic">{segment.subtitle}</p>
                <p className="mt-5 text-[15.5px] leading-relaxed text-ink-600">{segment.intro}</p>

                <div className="mt-7 border-t border-ink-900 pt-5">
                  <h3 className="text-[12.5px] font-semibold text-ink-700">What the day needs</h3>
                  <ul className="mt-3 space-y-2.5">
                    {segment.needs.map((need) => <CheckRow key={need}>{need}</CheckRow>)}
                  </ul>
                </div>

                <div className="mt-7 grid gap-6 border-t border-[color:var(--mk-line)] pt-5 sm:grid-cols-2">
                  <div>
                    <h3 className="text-[12.5px] font-semibold text-brand-700">How KAROBIX helps</h3>
                    <ul className="mt-3 space-y-2.5">
                      {segment.fit.map((item) => (
                        <li key={item} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink-700">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="border-l-2 border-brand-500 bg-canvas px-4 py-4">
                    <h3 className="text-[12.5px] font-semibold text-ink-700">Reality check</h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-ink-600">{segment.reality}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-center">
                <ProductShot
                  src={segment.image}
                  label={segment.label}
                  alt={segment.alt}
                  caption={segment.caption}
                />
                {index === 0 && (
                  <div className="mt-6 grid grid-cols-2 gap-4">
                    <PhoneShot src="/product/go-tables.webp" alt="KAROBIX Go floor plan on a phone" caption="Waiters take the same floor with them." />
                    <div className="self-end pb-4 text-[13px] leading-relaxed text-ink-600">
                      <p className="font-bold text-ink-900">The same floor, on a phone.</p>
                      <p className="mt-1">KAROBIX Go shows availability and bill status from the same tables an owner sees in Control.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Container>
        </section>
      ))}

      {/* Common across formats */}
      <section className="bg-ink-900 text-white">
        <Container className="py-14 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <p className="text-[12.5px] font-semibold text-brand-300">Common ground</p>
              <h2 className="mk-display-sm mt-4 !text-white">Every food business wants the same few things right.</h2>
            </div>
            <div className="grid gap-x-10 gap-y-0 border-t border-[rgba(244,239,230,0.14)] sm:grid-cols-2">
              {[
                ["Orders that reach the kitchen", "A clear ticket and a status everyone can trust, whether the floor has twenty tables or none."],
                ["Bills that add up", "Tax, discounts and payments recorded on the invoice, with a printable copy."],
                ["Stock that explains itself", "A ledger behind the number, so the owner can see what was used, bought, wasted or moved."],
                ["Owners who can check", "Sales, payments and exceptions from real records, on a phone or a desk."],
              ].map(([title, text]) => (
                <div key={title} className="border-b border-[rgba(244,239,230,0.14)] py-5">
                  <h3 className="text-[16px] font-bold text-white">{title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[rgba(244,239,230,0.66)]">{text}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-10 flex flex-wrap gap-4">
            <Link to="/features" className="text-[14px] font-semibold text-brand-300 underline underline-offset-4 hover:text-white">See features by category</Link>
            <Link to="/book-demo" className="text-[14px] font-semibold text-brand-300 underline underline-offset-4 hover:text-white">Book a demo for your format</Link>
          </div>
        </Container>
      </section>

      <section className="border-b border-[color:var(--mk-line)] bg-white">
        <Container className="py-14 sm:py-20">
          <div className="max-w-3xl">
            <Eyebrow>Explore by need</Eyebrow>
            <h2 className="mk-display-sm mt-4">Find the page for the problem you need to solve.</h2>
          </div>
          <div className="mt-8 grid gap-x-8 border-t border-ink-900 sm:grid-cols-2 lg:grid-cols-3">
            {LANDING_PAGES.map((page) => (
              <Link
                key={page.path}
                to={page.path}
                className="group border-b border-[color:var(--mk-line)] py-4 hover:text-brand-800"
              >
                <h3 className="text-[15px] font-bold text-ink-900 group-hover:text-brand-800">{page.eyebrow}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-600">{page.description}</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand
        eyebrow="Not sure which fits?"
        title="Tell us how your service runs. We will show the closest fit."
        text="A short conversation about your menu, floor and team is more useful than a generic feature list."
      />
    </>
  );
}
