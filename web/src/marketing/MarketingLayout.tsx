import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { APP_LOGIN_URL, BRAND, CONTACT_EMAIL, CONTACT_PHONE, DEMO_SITE_URL, IS_MARKETING_SITE } from "../config";
import { useSiteConfig } from "./site-config";
import { btnPrimary, Container } from "./components";
import { Magnetic } from "./Living";

const NAV = [
  { label: "Product", to: "/#product", index: "01" },
  { label: "Capabilities", to: "/#capabilities", index: "02" },
  { label: "About", to: "/#about", index: "03" },
  { label: "Contact", to: "/#contact", index: "04" },
];

function navActive(to: string, pathname: string, hash: string) {
  if (to === "/#product") return pathname === "/product" || (pathname === "/" && hash === "#product");
  if (to === "/#capabilities") return pathname === "/" && hash === "#capabilities";
  if (to === "/#about") return pathname === "/about" || (pathname === "/" && hash === "#about");
  if (to === "/#contact") return pathname === "/contact" || pathname === "/book-demo" || (pathname === "/" && hash === "#contact");
  return false;
}

function BrandLockup({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`mk-brand ${className}`}>
      <img src="/brand/karobix-mark.svg" alt="" className="mk-brand-mark" width={38} height={38} />
      <span className="mk-brand-text">
        <span className="mk-brand-word">KAROBIX</span>
        <span className="mk-brand-sub">Restaurant operating system</span>
      </span>
    </Link>
  );
}

function Footer() {
  const config = useSiteConfig();
  const year = new Date().getFullYear();
  const email = config.contact.email ?? CONTACT_EMAIL;
  const phone = config.contact.phone ?? CONTACT_PHONE;
  const legalLine = config.legalName
    ? `© ${year} ${config.legalName}. All rights reserved. ${BRAND.name} is a product of ${config.legalName}.`
    : `© ${year} ${BRAND.name}. ${BRAND.name} is a product name. Official legal entity and registration details are pending approval.`;

  const exploreLinks: [string, string][] = [
    ["Product", "/product"],
    ["Capabilities", "/#capabilities"],
    ["How it fits", "/#flow"],
    ["Solutions", "/solutions"],
    ["Features", "/features"],
    ["How it works", "/how-it-works"],
    ["Resources", "/resources"],
    ["FAQ", "/faq"],
  ];

  const connectLinks: [string, string][] = [
    ["About KAROBIX", "/about"],
    ["Book a demo", "/book-demo"],
    ["Contact", "/contact"],
    ["Explore the demo", DEMO_SITE_URL],
    ["Workspace sign in", IS_MARKETING_SITE ? APP_LOGIN_URL : "/login"],
  ];

  return (
    <footer className="mk-footer mk-on-dark">
      <Container>
        <div className="mk-footer-rail" aria-hidden="true">
          <span />
          <i />
          <span />
          <i />
          <span />
          <i />
          <span />
          <i />
          <span />
        </div>

        <div className="mk-footer-grid">
          <div className="mk-footer-brand">
            <BrandLockup />
            <p className="mk-footer-summary">
              Connected restaurant software for Indian restaurants. Orders, kitchen, billing, stock, staff and reports on one shared record.
            </p>
            <div className="mk-footer-contact">
              {email && (
                <a href={`mailto:${email}`} className="mk-footer-contact-link">
                  {email}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
              {phone && (
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="mk-footer-contact-link">
                  {phone}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <div className="mk-footer-cols">
            <nav aria-label="Explore links">
              <h2 className="mk-footer-heading">Explore</h2>
              <ul className="mk-footer-list">
                {exploreLinks.map(([label, to]) => (
                  <li key={to}>
                    <Link to={to} className="mk-footer-link">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label="Connect links">
              <h2 className="mk-footer-heading">Connect</h2>
              <ul className="mk-footer-list">
                {connectLinks.map(([label, to]) => (
                  <li key={to}>
                    {to.startsWith("http") ? (
                      <a href={to} target="_blank" rel="noopener noreferrer" className="mk-footer-link">
                        {label}
                      </a>
                    ) : (
                      <Link to={to} className="mk-footer-link">
                        {label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>

        <div className="mk-footer-wordmark" aria-hidden="true">
          <svg viewBox="0 0 800 150" focusable="false">
            <text x="0" y="135">KAROBIX</text>
          </svg>
        </div>

        <div className="mk-footer-bottom">
          <p>{legalLine}</p>
          <div className="mk-footer-legal">
            <Link to="/privacy" className="mk-footer-link">
              Privacy
            </Link>
            <Link to="/terms" className="mk-footer-link">
              Terms
            </Link>
            <Link to="/cookies" className="mk-footer-link">
              Cookies
            </Link>
            <span className="mk-footer-note">Built for Indian restaurants.</span>
          </div>
        </div>
      </Container>
    </footer>
  );
}

export default function MarketingLayout() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const config = useSiteConfig();
  const loginHref = IS_MARKETING_SITE ? APP_LOGIN_URL : "/login";
  const email = config.contact.email ?? CONTACT_EMAIL;
  const phone = config.contact.phone ?? CONTACT_PHONE;

  useEffect(() => {
    setOpen(false);
    if (location.hash) {
      const id = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
        } else {
          window.scrollTo(0, 0);
        }
      }, 70);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!open) return undefined;
    const toggle = toggleRef.current;
    document.querySelector<HTMLAnchorElement>("#mobile-navigation .mk-mobile-link")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle?.focus();
      }
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  return (
    <div className="mk-site flex min-h-[100dvh] flex-col">
      <a href="#main" className="mk-skip">
        Skip to main content
      </a>
      <header className="mk-header">
        <Container className="mk-header-inner">
          <BrandLockup />

          <nav aria-label="Main navigation" className="mk-nav">
            {NAV.map((item) => {
              const active = navActive(item.to, location.pathname, location.hash);
              return (
                <Link key={item.to} to={item.to} className={`mk-nav-link ${active ? "is-active" : ""}`} aria-current={active ? "location" : undefined}>
                  <span className="mk-nav-index" aria-hidden="true">
                    {item.index}
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mk-header-actions">
            {IS_MARKETING_SITE ? (
              <a href={loginHref} className="mk-signin">
                Sign in
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <Link to={loginHref} className="mk-signin">
                Sign in
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            <Magnetic strength={6} className="mk-header-cta-wrap">
              <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} mk-btn-sm mk-header-cta`}>
                Explore the demo <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Magnetic>
          </div>

          <button
            ref={toggleRef}
            type="button"
            className="mk-mobile-toggle"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </Container>

        {open && (
          <div id="mobile-navigation" className="mk-mobile-menu">
            <Container className="mk-mobile-inner">
              <nav aria-label="Mobile navigation" className="mk-mobile-nav">
                {NAV.map((item) => (
                  <Link key={item.to} to={item.to} className="mk-mobile-link" onClick={() => setOpen(false)}>
                    <span className="mk-mobile-num" aria-hidden="true">
                      {item.index}
                    </span>
                    <span>{item.label}</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ))}
              </nav>
              <div className="mk-mobile-actions">
                <Magnetic strength={0} className="w-full">
                  <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} w-full`} onClick={() => setOpen(false)}>
                    Explore the demo <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </Magnetic>
                <Link to="/contact" className="mk-btn mk-btn-outline w-full" onClick={() => setOpen(false)}>
                  Talk to our team
                </Link>
                {IS_MARKETING_SITE ? (
                  <a href={loginHref} className="mk-mobile-signin">
                    Sign in to your workspace
                  </a>
                ) : (
                  <Link to={loginHref} className="mk-mobile-signin" onClick={() => setOpen(false)}>
                    Sign in to your workspace
                  </Link>
                )}
              </div>
              <div className="mk-mobile-contact">
                {email && <a href={`mailto:${email}`}>{email}</a>}
                {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>}
              </div>
            </Container>
          </div>
        )}
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
