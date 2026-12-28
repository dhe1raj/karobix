import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Container } from "../components";
import SignalFlow from "../SignalFlow";
import FadeContent from "../../components/reactbits/FadeContent";
import { useHeroParallax } from "../Living";

type Shot = {
  src: string;
  label: string;
  alt: string;
};

type Screen = {
  id: string;
  index: string;
  railLabel: string;
  label: string;
  src?: string;
  width: number;
  height: number;
  pair?: [Shot, Shot];
  alt: string;
  title: string;
  text: string;
};

const SCREENS: Screen[] = [
  {
    id: "owner",
    index: "01",
    railLabel: "Owner view",
    label: "KAROBIX Control / Today",
    src: "/product/dashboard.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX Control owner dashboard showing sales trend, today's figures and floor activity with synthetic demo data",
    title: "The whole day, without waiting for a report.",
    text: "Sales, floor activity, kitchen tickets, stock warnings and payments read from the same transactions your team creates during service.",
  },
  {
    id: "counter",
    index: "02",
    railLabel: "Counter",
    label: "KAROBIX Control / Billing counter",
    src: "/product/billing.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX billing counter showing bill requests, open orders and today's collection with synthetic demo data",
    title: "The cashier's queue, already in order.",
    text: "Bill requests, open orders, unpaid invoices and collection sit on one screen. Raise a sequential GST invoice, take a counter payment and keep the next guest moving.",
  },
  {
    id: "kitchen",
    index: "03",
    railLabel: "Kitchen",
    label: "KAROBIX Kitchen / Board",
    src: "/product/kitchen.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX Kitchen board showing station-wise tickets across New tickets, On the line and Ready to serve columns with synthetic demo data",
    title: "Tickets by station. One clear next step.",
    text: "Orders split into kitchen tickets the moment they are sent. The board moves each ticket from New to Accepted, Preparing, Ready and Served.",
  },
  {
    id: "waiter",
    index: "04",
    railLabel: "Waiter app",
    label: "KAROBIX Go / Tables + Menu",
    width: 780,
    height: 1688,
    pair: [
      {
        src: "/product/go-tables.webp",
        label: "Tables",
        alt: "KAROBIX Go waiter app showing the restaurant floor plan and table availability with synthetic demo data",
      },
      {
        src: "/product/go-menu.webp",
        label: "Menu",
        alt: "KAROBIX Go waiter app showing menu categories, dishes, prices and add buttons with synthetic demo data",
      },
    ],
    alt: "KAROBIX Go waiter app showing the restaurant floor plan and menu with synthetic demo data",
    title: "The floor, in your staff's pocket.",
    text: "Waiters open tables, build orders and send them to the kitchen from the phone they already carry. Weak networks do not lose the order.",
  },
];

const CAPABILITIES = [
  {
    index: "01",
    category: "Service",
    title: "Orders and billing",
    text: "Dine-in, takeaway and delivery orders; GST invoices; counter payments; approved refunds; waiter ordering on a phone.",
    slug: "pos-billing",
  },
  {
    index: "02",
    category: "Kitchen",
    title: "Kitchen display",
    text: "Station-wise tickets with a clear New → Preparing → Ready → Served flow.",
    slug: "kitchen",
  },
  {
    index: "03",
    category: "Menu",
    title: "Menu and products",
    text: "Categories, dishes, variants, add-ons, taxes and kitchen stations in one menu.",
    slug: "menu",
  },
  {
    index: "04",
    category: "Stock",
    title: "Inventory",
    text: "Recipe-linked stock deducts on payment, with an append-only movement ledger.",
    slug: "inventory",
  },
  {
    index: "05",
    category: "People",
    title: "Staff and access",
    text: "Branch-scoped roles, shifts and attendance, with permissions checked on the server.",
    slug: "employees",
  },
  {
    index: "06",
    category: "Clarity",
    title: "Reports",
    text: "Fourteen reports and a live owner dashboard built from real transactions, with CSV export.",
    slug: "reports",
  },
];

export default function ProductEnvironment() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionRef = useRef<HTMLElement | null>(null);
  useHeroParallax(sectionRef);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % SCREENS.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + SCREENS.length) % SCREENS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = SCREENS.length - 1;
    else return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  const current = SCREENS[active];

  return (
    <section id="product" ref={sectionRef} className="mk-env" aria-labelledby="product-title">
      <div className="mk-env-glow" aria-hidden="true" />
      <SignalFlow tone="light" className="mk-env-flow" />
      <Container>
        <div className="mk-env-route">
          <span>01 / Inside KAROBIX</span>
          <i aria-hidden="true" />
          <span>Actual screens / synthetic demo data</span>
        </div>

        <FadeContent className="mk-env-head" trigger="scroll" duration={0.7} effect="fade" once threshold={0.15}>
          <h2 id="product-title" className="mk-display-sm">
            One workspace.
            <em>Every station.</em>
          </h2>
          <p className="mk-lead">
            The cashier sees the counter. The kitchen sees tickets. The owner sees the day. All three read the same record.
          </p>
        </FadeContent>

        <div className="mk-env-grid">
          <div className="mk-env-side">
            <div className="mk-env-tabs" role="tablist" aria-label="KAROBIX product screens" aria-orientation="vertical">
              {SCREENS.map((screen, index) => (
                <button
                  key={screen.id}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  id={`mk-env-tab-${screen.id}`}
                  type="button"
                  role="tab"
                  aria-selected={index === active}
                  aria-controls="mk-env-panel"
                  tabIndex={index === active ? 0 : -1}
                  className={`mk-env-tab ${index === active ? "is-active" : ""}`}
                  onClick={() => setActive(index)}
                  onKeyDown={(event) => onTabKeyDown(event, index)}
                >
                  <span className="mk-env-tab-index">{screen.index}</span>
                  <span className="mk-env-tab-name">{screen.railLabel}</span>
                  <ArrowRight className="mk-env-tab-arrow h-4 w-4" aria-hidden="true" />
                </button>
              ))}
            </div>

            <div
              id="mk-env-panel"
              role="tabpanel"
              aria-labelledby={`mk-env-tab-${current.id}`}
              className="mk-env-info"
            >
              <span className="mk-env-info-index">
                {current.index} / 04 — {current.railLabel}
              </span>
              <h3>{current.title}</h3>
              <p>{current.text}</p>
              <Link to="/product" className="mk-text-link">
                Tour the full product <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="mk-env-viewer">
            <div className="mk-viewer-bar">
              <span className="mk-viewer-id">
                <span className="mk-signal-dot" aria-hidden="true" />
                {current.label}
              </span>
              <span className="mk-viewer-meta">Actual screen / synthetic demo data</span>
            </div>
            <div className={`mk-viewer-screen ${current.pair ? "is-pair" : ""}`}>
              {SCREENS.map((screen, index) =>
                screen.pair ? (
                  <div
                    key={screen.id}
                    className={`mk-viewer-phones ${index === active ? "is-active" : ""}`}
                    aria-hidden={index !== active}
                  >
                    {screen.pair.map((phone) => (
                      <figure key={phone.src} className="mk-viewer-phone">
                        <span className="mk-viewer-phone-tag">{phone.label}</span>
                        <div className="mk-viewer-device">
                          <img
                            src={phone.src}
                            width={screen.width}
                            height={screen.height}
                            alt={index === active ? phone.alt : ""}
                            loading="eager"
                            decoding="async"
                          />
                        </div>
                      </figure>
                    ))}
                  </div>
                ) : (
                  <img
                    key={screen.id}
                    src={screen.src}
                    width={screen.width}
                    height={screen.height}
                    alt={index === active ? screen.alt : ""}
                    loading={index === 0 ? "eager" : "lazy"}
                    decoding="async"
                    aria-hidden={index !== active}
                    className={`mk-viewer-img ${index === active ? "is-active" : ""}`}
                  />
                ),
              )}
              <span className="mk-viewer-corner mk-viewer-corner-tl" aria-hidden="true" />
              <span className="mk-viewer-corner mk-viewer-corner-br" aria-hidden="true" />
            </div>
            <div className="mk-viewer-foot" aria-hidden="true">
              <span>KAROBIX / CONTROL ROOM</span>
              <span className="mk-viewer-ticks">+ + + + + + + + + + + + + + + + + + + +</span>
              <span>{current.index} / 04</span>
            </div>
          </div>
        </div>
      </Container>

      <div className="mk-cap-wrap">
        <Container>
          <div id="capabilities" className="mk-cap-rail" aria-labelledby="capabilities-title">
            <FadeContent className="mk-cap-head" trigger="scroll" duration={0.7} effect="fade" once threshold={0.15}>
              <span className="mk-mono-label">Capability index / 01–06</span>
              <h2 id="capabilities-title">Everything the day asks for, on one record.</h2>
              <p>Start with the counter. Add the floor, kitchen, stock and reports as your team is ready.</p>
            </FadeContent>
            <div className="mk-cap-list">
              {CAPABILITIES.map((capability) => (
                <Link key={capability.slug} to={`/product#module-${capability.slug}`} className="mk-cap-item">
                  <span className="mk-cap-item-top">
                    <span className="mk-cap-num">{capability.index}</span>
                    <span className="mk-cap-cat">{capability.category}</span>
                    <ArrowUpRight className="mk-cap-go h-4 w-4" aria-hidden="true" />
                  </span>
                  <strong>{capability.title}</strong>
                  <span className="mk-cap-desc">{capability.text}</span>
                </Link>
              ))}
            </div>
            <div className="mk-cap-foot">
              <span className="mk-cap-foot-note">Every module writes to the same order and payment record.</span>
              <Link to="/features" className="mk-text-link">
                See every feature <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Container>
      </div>
    </section>
  );
}
