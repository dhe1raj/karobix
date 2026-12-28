import { Link } from "react-router-dom";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { DEMO_SITE_URL } from "../../config";
import { btnPrimary, btnSecondary, Container } from "../components";

const FACTS = ["Built for Indian food businesses", "GST-ready invoices", "Counter, kitchen and owner views"];

export default function Hero() {
  return (
    <section className="mk-hero" aria-labelledby="hero-title">
      <Container className="mk-hero-container">
        <div className="mk-hero-grid">
          <div className="mk-hero-copy">
            <p className="mk-eyebrow">Restaurant operating system</p>
            <h1 id="hero-title" className="mk-hero-title">
              Your restaurant.
              <span className="mk-hero-title-accent">All in sync.</span>
            </h1>
            <p className="mk-hero-lede">
              One operating system for orders, kitchen, billing, stock and the numbers that tell you how the day went.
            </p>
            <div className="mk-hero-actions">
              <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} mk-hero-cta`}>
                Explore the demo <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link to="/contact" className={btnSecondary}>
                Talk to our team
              </Link>
            </div>
            <ul className="mk-hero-facts" aria-label="Product facts">
              {FACTS.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </div>

          <div className="mk-hero-visual" aria-label="KAROBIX product preview with synthetic demo data">
            <div className="mk-hero-console">
              <div className="mk-console-bar">
                <span className="mk-console-id">
                  <img src="/brand/karobix-mark.svg" alt="" width={18} height={18} />
                  KAROBIX Control / Today
                </span>
                <span className="mk-console-state">Demo data</span>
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
            </div>
            <p className="mk-hero-caption">Owner dashboard. Screens use synthetic demo data.</p>
          </div>
        </div>

        <div className="mk-hero-bottom">
          <Link to="/#product" className="mk-hero-scroll">
            See the product <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Container>
    </section>
  );
}
