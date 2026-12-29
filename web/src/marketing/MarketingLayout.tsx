import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { APP_LOGIN_URL, BRAND, CONTACT_EMAIL, CONTACT_MOBILE_NUMBERS, CONTACT_PHONE, DEMO_SITE_URL, IS_MARKETING_SITE, telHref } from "../config";
import { useSiteConfig } from "./site-config";
import { btnPrimary, Container } from "./components";
import { LANDING_PAGES } from "./landing-pages";

const NAV = [
  { label: "Product", to: "/product" },
  { label: "Solutions", to: "/solutions" },
  { label: "Resources", to: "/resources" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

function navActive(to: string, pathname: string, hash: string) {
  if (to === "/product") return pathname === "/product" || pathname === "/features";
  if (to === "/solutions") return pathname === "/solutions" || LANDING_PAGES.some((p) => p.path === pathname);
  if (to === "/resources") return pathname === "/resources" || /^\/resources\/(?!$)/.test(pathname);
  if (to === "/about") return pathname === "/about";
  if (to === "/contact") return pathname === "/contact" || pathname === "/book-demo";
  return false;
}

const LANDING_LABELS: Record<string, string> = {
  "/restaurant-pos-software": "Restaurant POS software",
  "/restaurant-management-software": "Restaurant management software",
  "/restaurant-billing-software": "GST billing software",
  "/restaurant-inventory-management-software": "Inventory management",
  "/kot-and-kitchen-display-software": "KOT and kitchen display",
  "/restaurant-online-order-management-software": "Online order management",
  "/restaurant-ordering-website-software": "Ordering website",
  "/cloud-kitchen-management-software": "Cloud kitchen software",
  "/multi-outlet-restaurant-management-software": "Multi-outlet software",
};

function BrandLockup({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`mk-brand ${className}`}>
      <img src="/brand/karobix-mark.svg" alt="" className="mk-brand-mark" width={36} height={36} />
      <span className="mk-brand-word">KAROBIX</span>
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
    ["Solutions", "/solutions"],
    ["Features", "/features"],
    ["How it works", "/how-it-works"],
    ["Resources and guides", "/resources"],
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
                <a href={telHref(phone)} className="mk-footer-contact-link" aria-label={`Call KAROBIX at ${phone}`}>
                  {phone}
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="mk-footer-phones">
              <span className="mk-footer-heading">Call the team</span>
              <ul className="mk-footer-phones-list">
                {CONTACT_MOBILE_NUMBERS.map((mobile) => (
                  <li key={mobile}>
                    <a href={telHref(mobile)} className="mk-footer-contact-link" aria-label={`Call KAROBIX at ${mobile}`}>
                      {mobile}
                    </a>
                  </li>
                ))}
              </ul>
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

        <nav aria-label="Restaurant software by need" className="mt-10 border-t border-white/15 pt-6">
          <h2 className="mk-footer-heading">Restaurant software by need</h2>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {LANDING_PAGES.map((page) => (
              <li key={page.path}>
                <Link to={page.path} className="mk-footer-link text-[13px]">
                  {LANDING_LABELS[page.path] ?? page.eyebrow}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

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
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mk-header-actions">
            {IS_MARKETING_SITE ? (
              <a href={loginHref} className="mk-signin">
                Sign in
              </a>
            ) : (
              <Link to={loginHref} className="mk-signin">
                Sign in
              </Link>
            )}
            <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} mk-btn-sm mk-header-cta`}>
              Explore the demo <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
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
                    <span>{item.label}</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ))}
              </nav>
              <div className="mk-mobile-actions">
                <a href={DEMO_SITE_URL} target="_blank" rel="noopener noreferrer" className={`${btnPrimary} w-full`} onClick={() => setOpen(false)}>
                  Explore the demo <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </a>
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
                {phone && (
                  <a href={telHref(phone)} aria-label={`Call KAROBIX at ${phone}`}>
                    {phone}
                  </a>
                )}
                {CONTACT_MOBILE_NUMBERS.map((mobile) => (
                  <a key={mobile} href={telHref(mobile)} aria-label={`Call KAROBIX at ${mobile}`}>
                    {mobile}
                  </a>
                ))}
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
