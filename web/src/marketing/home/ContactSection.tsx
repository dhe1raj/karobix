import { Link } from "react-router-dom";
import { ArrowUpRight, Mail, Phone } from "lucide-react";
import { CONTACT_MOBILE_NUMBERS, DEMO_SITE_URL, telHref } from "../../config";
import { useSiteConfig } from "../site-config";
import { btnPrimary, btnSecondary, Container } from "../components";

export default function ContactSection() {
  const config = useSiteConfig();
  const email = config.contact.email;
  const phone = config.contact.phone;

  return (
    <section id="contact" className="mk-contact" aria-labelledby="contact-title">
      <Container>
        <div className="mk-contact-grid">
          <div className="mk-contact-copy">
            <p className="mk-eyebrow">Start with a look</p>
            <h2 id="contact-title" className="mk-display-sm">
              See how your restaurant <em>could run.</em>
            </h2>
            <p className="mk-contact-lede">
              Open the live demo with synthetic data, or tell us how your service runs today. We will show you the screens that match your floor, menu and counter.
            </p>
            <div className="mk-contact-actions">
              <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
                Explore the demo <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link to="/contact" className={btnSecondary}>
                Talk to our team
              </Link>
            </div>
            <p className="mk-contact-note">Demo uses synthetic data. A demo request is confirmed personally by the team.</p>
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
              <a href={telHref(phone)} className="mk-contact-direct-link" aria-label={`Call KAROBIX at ${phone}`}>
                <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                {phone}
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </a>
            )}
            <ul className="mk-contact-phones" aria-label="Mobile numbers">
              {CONTACT_MOBILE_NUMBERS.map((mobile) => (
                <li key={mobile}>
                  <a href={telHref(mobile)} className="mk-contact-direct-link" aria-label={`Call KAROBIX at ${mobile}`}>
                    <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {mobile}
                    <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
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
