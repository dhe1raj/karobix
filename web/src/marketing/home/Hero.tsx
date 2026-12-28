import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { DEMO_SITE_URL } from "../../config";
import { btnPrimary, Container } from "../components";
import HeroField, { type FieldMode } from "../HeroField";
import SplitText from "../../components/reactbits/SplitText";
import { Magnetic, useHeroParallax } from "../Living";

const MODES: { id: FieldMode; label: string }[] = [
  { id: "flow", label: "Flow" },
  { id: "attract", label: "Attract" },
  { id: "repel", label: "Repel" },
  { id: "vortex", label: "Vortex" },
  { id: "idle", label: "Idle" },
];

export default function Hero() {
  const heroRef = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<FieldMode>("flow");
  useHeroParallax(heroRef);

  return (
    <section ref={heroRef} className="mk-hero mk-on-dark" aria-labelledby="hero-title">
      <div className="mk-hero-bg" aria-hidden="true">
        <HeroField mode={mode} />
        <div className="mk-hero-blueprint" />
        <div className="mk-hero-vignette" />
      </div>

      <Container className="mk-hero-container">
        <div className="mk-hero-topline">
          <p className="mk-hero-kicker">
            <span className="mk-signal-dot" aria-hidden="true" />
            Restaurant operating system / India
          </p>
          <div className="mk-hero-route" aria-hidden="true">
            <span>Orders</span>
            <i />
            <span>Kitchen</span>
            <i />
            <span>Billing</span>
            <i />
            <span>Stock</span>
            <i />
            <span>Reports</span>
          </div>
        </div>

        <div className="mk-hero-grid">
          <div className="mk-hero-copy">
            <h1 id="hero-title" className="mk-hero-title">
              <SplitText tag="span" text="Your restaurant." splitType="words" textAlign="left" trigger="load" effect="blur" delay={70} duration={0.65} />
              <span className="mk-hero-title-accent">
                <SplitText tag="span" text="All in sync" splitType="words" textAlign="left" trigger="load" effect="blur" delay={70} duration={0.65} />
                <span className="mk-hero-period">.</span>
              </span>
            </h1>
            <p className="mk-hero-lede">
              One operating system for orders, kitchen, billing, stock and the numbers that tell you how the day went.
            </p>
            <div className="mk-hero-actions">
              <Magnetic strength={9}>
                <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} mk-hero-cta`}>
                  Explore the demo <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </Magnetic>
              <Magnetic strength={7}>
                <Link to="/contact" className="mk-btn mk-btn-outline">
                  Talk to our team
                </Link>
              </Magnetic>
            </div>
            <ul className="mk-hero-facts" aria-label="Product facts">
              <li>Built for Indian food businesses</li>
              <li>GST-ready invoices</li>
              <li>Counter, kitchen and owner views</li>
            </ul>
          </div>

          <div className="mk-hero-visual" aria-label="KAROBIX product preview with synthetic demo data">
            <div className="mk-hero-console">
              <div className="mk-console-bar">
                <span className="mk-console-id">
                  <img src="/brand/karobix-mark.svg" alt="" width={18} height={18} />
                  KAROBIX / CONTROL
                </span>
                <span className="mk-console-state">
                  <span className="mk-signal-dot mint" aria-hidden="true" />
                  Demo data
                </span>
              </div>
              <div className="mk-console-screen">
                <img
                  src="/product/dashboard.webp"
                  width={1920}
                  height={1200}
                  alt="KAROBIX Control owner dashboard showing today's sales, floor activity and payment totals with synthetic demo data"
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                />
              </div>
              <div className="mk-console-foot">
                <span>Owner / Today</span>
                <span className="mk-console-foot-mid">Sales · floor · kitchen · payments</span>
                <span>01 / 04</span>
              </div>
            </div>

            <div className="mk-ticket-rail" aria-label="Sample kitchen tickets with synthetic demo data">
              <div className="mk-rail-head">
                <span>THE PASS</span>
                <span className="mk-rail-live">
                  <span className="mk-signal-dot mint" aria-hidden="true" />
                  Live rail
                </span>
              </div>
              <div className="mk-kot mk-kot-a">
                <div className="mk-kot-head">
                  <span>KOT 01 / T1</span>
                  <span className="mk-kot-state is-new">New</span>
                </div>
                <strong>Round 1</strong>
                <p>2 × Paneer Tikka</p>
                <p>2 × Masala Chai</p>
                <small>Main kitchen</small>
              </div>
              <div className="mk-kot mk-kot-b">
                <div className="mk-kot-head">
                  <span>KOT 02 / T7</span>
                  <span className="mk-kot-state is-prep">Preparing</span>
                </div>
                <strong>Round 2</strong>
                <p>1 × Dal Makhani</p>
                <p>3 × Butter Roti</p>
                <small>Main kitchen</small>
              </div>
              <p className="mk-rail-note">Sample tickets / synthetic demo data</p>
            </div>

            <figure className="mk-hero-phone">
              <div className="mk-phone-bar">
                <span>KAROBIX GO</span>
                <span>Floor</span>
              </div>
              <img
                src="/product/go-tables.webp"
                width={780}
                height={1688}
                alt="KAROBIX Go waiter app showing the restaurant floor plan and table availability with synthetic demo data"
                loading="lazy"
                decoding="async"
              />
            </figure>
          </div>
        </div>

        <div className="mk-hero-bottom">
          <div className="mk-field-hud" role="group" aria-label="Hero field interaction mode">
            <div className="mk-field-hud-label">
              <span className="mk-signal-dot" aria-hidden="true" />
              <span className="mk-hud-live">Move your pointer to steer the service field</span>
              <span className="mk-hud-static">Service field / static view</span>
            </div>
            <div className="mk-field-modes">
              {MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`mk-field-mode ${mode === item.id ? "is-active" : ""}`}
                  aria-pressed={mode === item.id}
                  onClick={() => setMode(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="mk-field-readout" aria-hidden="true">
              {mode} / service field
            </span>
          </div>
          <Link to="/#product" className="mk-hero-scroll">
            Enter the workspace <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
