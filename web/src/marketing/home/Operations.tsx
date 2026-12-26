import { useRef, useState, type KeyboardEvent } from "react";
import { Container } from "../components";
import SignalFlow from "../SignalFlow";
import { useHeroParallax } from "../Living";

const STEPS = [
  {
    key: "floor",
    number: "01",
    station: "Floor",
    state: "Order opens",
    title: "The order starts where the guest is.",
    text: "A waiter opens a table in KAROBIX Go or a cashier starts at the counter. Items, variants and notes stay on one order.",
    handoff: "Floor → Kitchen",
    label: "KAROBIX Control / Tables",
    image: "/product/tables.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX floor plan showing available, occupied and bill pending tables with synthetic demo data",
  },
  {
    key: "kitchen",
    number: "02",
    station: "Kitchen",
    state: "Ticket fires",
    title: "Tickets arrive before the paper would.",
    text: "Sending the order splits it into station-wise KOTs. The board moves each ticket from New through Accepted, Preparing, Ready and Served.",
    handoff: "Kitchen → Counter",
    label: "KAROBIX Kitchen / Board",
    image: "/product/kitchen.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX Kitchen board with station-wise tickets across New tickets, On the line and Ready to serve with synthetic demo data",
  },
  {
    key: "counter",
    number: "03",
    station: "Counter",
    state: "Bill is raised",
    title: "The bill is ready before the guest asks.",
    text: "A bill request reaches the cashier. KAROBIX raises a sequential GST invoice and records cash or counter payments against it.",
    handoff: "Counter → Stock",
    label: "KAROBIX Control / Billing counter",
    image: "/product/billing.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX billing counter showing bill requests, open orders and collection totals with synthetic demo data",
  },
  {
    key: "store",
    number: "04",
    station: "Store",
    state: "Stock moves",
    title: "Stock moves when the sale is real.",
    text: "Recipe ingredients deduct when payment is confirmed. Refunds and cancellations write reversal entries instead of erasing history.",
    handoff: "Stock → Owner",
    label: "KAROBIX Control / Inventory",
    image: "/product/inventory.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX inventory screen showing ingredient stock levels and reorder state with synthetic demo data",
  },
  {
    key: "owner",
    number: "05",
    station: "Owner",
    state: "Day reads back",
    title: "The day is already on one screen.",
    text: "Sales, payments, stock and reports update from the same transactions. No one rebuilds the day in a spreadsheet.",
    handoff: "One shared record",
    label: "KAROBIX Control / Reports",
    image: "/product/reports.webp",
    width: 1920,
    height: 1200,
    alt: "KAROBIX daily sales report showing invoice, tax, refund and net sales figures built from synthetic demo transactions",
  },
];

export default function Operations() {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const sectionRef = useRef<HTMLElement | null>(null);
  useHeroParallax(sectionRef);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % STEPS.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + STEPS.length) % STEPS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = STEPS.length - 1;
    else return;
    event.preventDefault();
    setActive(next);
    stepRefs.current[next]?.focus();
  };

  const current = STEPS[active];

  return (
    <section id="flow" ref={sectionRef} className="mk-ops mk-on-dark" aria-labelledby="ops-title">
      <div className="mk-ops-texture" aria-hidden="true" />
      <SignalFlow tone="dark" className="mk-ops-flow" />
      <Container>
        <div className="mk-env-route mk-env-route-dark">
          <span>02 / The pass</span>
          <i aria-hidden="true" />
          <span>One order · five handoffs · one record</span>
        </div>

        <div className="mk-ops-head">
          <h2 id="ops-title" className="mk-display-sm">
            One order.
            <em>Every station in step.</em>
          </h2>
          <p className="mk-lead">
            Follow a single order through the restaurant. Each screen does its own job, then passes the same record forward.
          </p>
        </div>

        <div className="mk-ops-rail" role="tablist" aria-label="Restaurant operating journey">
          <div className="mk-ops-track" aria-hidden="true">
            <span style={{ transform: `scaleX(${(active + 1) / STEPS.length})` }} />
          </div>
          {STEPS.map((step, index) => (
            <button
              key={step.key}
              ref={(node) => {
                stepRefs.current[index] = node;
              }}
              id={`mk-ops-tab-${step.key}`}
              type="button"
              role="tab"
              aria-selected={index === active}
              aria-controls="mk-ops-panel"
              tabIndex={index === active ? 0 : -1}
              className={`mk-ops-stop ${index === active ? "is-active" : ""} ${index < active ? "is-past" : ""}`}
              onClick={() => setActive(index)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              <span className="mk-ops-stop-top">
                <span className="mk-ops-stop-num">{step.number}</span>
                <span className="mk-ops-stop-dot" aria-hidden="true" />
              </span>
              <span className="mk-ops-stop-name">{step.station}</span>
              <span className="mk-ops-stop-state">{step.state}</span>
            </button>
          ))}
        </div>

        <div id="mk-ops-panel" role="tabpanel" aria-labelledby={`mk-ops-tab-${current.key}`} className="mk-ops-stage">
          <div className="mk-ops-copy">
            <span className="mk-ops-ghost" aria-hidden="true">{current.number}</span>
            <span className="mk-ops-index">
              Station {current.number} / 05 — {current.station}
            </span>
            <h3>{current.title}</h3>
            <p>{current.text}</p>
            <div className="mk-ops-handoff">
              <span>Handoff</span>
              <strong>{current.handoff}</strong>
            </div>
            <div className="mk-ops-record" aria-hidden="true">
              <span>ORDER</span>
              <b>#DEMO-1042</b>
              <span>TABLE T1</span>
              <b>2 ITEMS</b>
              <span>ROUND 1</span>
            </div>
          </div>

          <div className="mk-ops-viewer">
            <div className="mk-ops-bar">
              <span className="mk-ops-bar-id">
                <span className="mk-signal-dot" aria-hidden="true" />
                {current.label}
              </span>
              <span className="mk-ops-bar-meta">Actual KAROBIX screen / synthetic demo data</span>
            </div>
            <div className="mk-ops-screen">
              {STEPS.map((step, index) => (
                <img
                  key={step.key}
                  src={step.image}
                  width={step.width}
                  height={step.height}
                  alt={index === active ? step.alt : ""}
                  loading={index === 0 ? "eager" : "lazy"}
                  decoding="async"
                  aria-hidden={index !== active}
                  className={`mk-ops-img ${index === active ? "is-active" : ""}`}
                />
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
