import { Link } from "react-router-dom";
import { ArrowUpRight, Mail, Phone } from "lucide-react";
import { DEMO_SITE_URL } from "../../config";
import { useSiteConfig } from "../site-config";
import { Container } from "../components";
import { Magnetic } from "../Living";

export default function ContactSection() {
  const config = useSiteConfig();
  const email = config.contact.email;
  const phone = config.contact.phone;

  return (
    <section id="contact" className="mk-contact" aria-labelledby="contact-title">
      <div className="mk-contact-mark" aria-hidden="true">
        K
      </div>
      <Container className="relative">
        <div className="mk-contact-route">
          <span>04 / Start with a look</span>
          <i aria-hidden="true" />
          <span>Live demo / synthetic data / no sign-up</span>
        </div>

        <div className="mk-contact-grid">
          <div className="mk-contact-copy">
            <h2 id="contact-title" className="mk-display-sm">
              See how your restaurant <em>could run.</em>
            </h2>
            <p className="mk-contact-lede">
              Open the live demo with synthetic data, or tell us how your service runs today. We will show you the screens that match your floor, menu and counter.
            </p>
            <div className="mk-contact-actions">
              <Magnetic strength={9}>
                <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className="mk-btn mk-btn-ink">
                  Explore the demo <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </Magnetic>
              <Magnetic strength={7}>
                <Link to="/contact" className="mk-btn mk-btn-ember-outline">
                  Talk to our team
                </Link>
              </Magnetic>
            </div>
            <p className="mk-contact-note">
              <span className="mk-signal-dot" aria-hidden="true" />
              Demo uses synthetic data. A demo request is confirmed personally by the team.
            </p>
          </div>

          <div className="mk-contact-direct">
            <span className="mk-contact-direct-label">Reach the team directly</span>
            {email && (
              <a href={`mailto:${email}`} className="mk-contact-direct-link">
                <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                {email}
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            )}
            {phone && (
              <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="mk-contact-direct-link">
                <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                {phone}
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            )}
            <p className="mk-contact-small">
              Prefer a guided walkthrough?{" "}
              <Link to="/book-demo" className="mk-contact-inline-link">
                Book a demo
              </Link>
              .
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
