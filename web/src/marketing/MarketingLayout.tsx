import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowRight, Mail, MapPin, Menu, Phone, X } from "lucide-react";
import { APP_LOGIN_URL, BRAND, DEMO_SITE_URL, IS_MARKETING_SITE } from "../config";
import { useSiteConfig } from "./site-config";
import { btnPrimary, btnSecondary, Container } from "./components";

const NAV = [
  { label: "Home", to: "/", end: true },
  { label: "Product", to: "/product" },
  { label: "Features", to: "/features" },
  { label: "Solutions", to: "/solutions" },
  { label: "About", to: "/about" },
  { label: "Resources", to: "/resources" },
  { label: "FAQ", to: "/faq" },
  { label: "Contact", to: "/contact" },
];

function navClass({ isActive }: { isActive: boolean }) {
  return `relative py-1 text-[13px] font-semibold transition-colors ${
    isActive ? "text-ink-900 after:absolute after:inset-x-0 after:-bottom-[3px] after:h-[2px] after:bg-brand-600" : "text-ink-600 hover:text-brand-800"
  }`;
}

function Footer() {
  const config = useSiteConfig();
  const year = new Date().getFullYear();
  const hasContact = Boolean(config.contact.email || config.contact.phone || config.contact.address);
  const legalLine = config.legalName
    ? `© ${year} ${config.legalName}. All rights reserved. ${BRAND.name} is a product of ${config.legalName}.`
    : `© ${year} ${BRAND.name}. ${BRAND.name} is a product name. Official legal entity and registration details are pending approval.`;

  const columns = [
    {
      title: "Product",
      links: [
        ["Product overview", "/product"],
        ["Features", "/features"],
        ["Solutions", "/solutions"],
        ["How it works", "/how-it-works"],
        ["Book a demo", "/book-demo"],
      ],
    },
    {
      title: "Company",
      links: [
        ["About KAROBIX", "/about"],
        ["Contact", "/contact"],
        ["Resources", "/resources"],
        ["FAQ", "/faq"],
        ["Workspace sign in", "/login"],
        ["Demo (sample data)", DEMO_SITE_URL],
      ],
    },
    {
      title: "Legal",
      links: [
        ["Privacy Policy", "/privacy"],
        ["Terms of Service", "/terms"],
        ["Cookie Policy", "/cookies"],
      ],
    },
  ];

  return (
    <footer className="bg-ink-950 text-[#e0d8d0]">
      <Container className="py-14 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
          <div>
            <Link to="/" className="inline-flex items-center gap-3" aria-label="KAROBIX home">
              <img src="/logo.svg" alt="" className="h-11 w-11 rounded-[10px]" />
              <span className="text-[17px] font-extrabold tracking-[0.12em] text-white">KAROBIX</span>
            </Link>
            <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-[#bdb3a9]">
              A connected restaurant operating system for Indian food businesses. Billing, kitchen, inventory, staff and insights on one record.
            </p>
            <div className="mt-6 max-w-sm border border-[#4a433d] bg-[#24201c] p-4">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-brand-300">Official contact details</p>
              {hasContact ? (
                <div className="mt-3 space-y-2 text-[13px] leading-relaxed">
                  {config.contact.email && (
                    <p className="flex items-start gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" /><a href={`mailto:${config.contact.email}`} className="underline underline-offset-2 hover:text-white">{config.contact.email}</a></p>
                  )}
                  {config.contact.phone && (
                    <p className="flex items-start gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" /><a href={`tel:${config.contact.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-2 hover:text-white">{config.contact.phone}</a></p>
                  )}
                  {config.contact.address && (
                    <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" /><span>{config.contact.address}</span></p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#bdb3a9]">
                  Pending approval. Use the <Link to="/contact" className="font-semibold text-brand-300 underline underline-offset-2">contact form</Link> and the KAROBIX team will respond.
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <nav key={column.title} aria-label={`${column.title} links`}>
                <h2 className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-brand-300">{column.title}</h2>
                <ul className="mt-4 space-y-2.5">
                  {column.links.map(([label, to]) => (
                    <li key={to}>
                      {to.startsWith("http") ? (
                        <a href={to} className="text-[13.5px] text-[#e0d8d0] transition-colors hover:text-white hover:underline hover:underline-offset-4">
                          {label}
                        </a>
                      ) : to === "/login" && IS_MARKETING_SITE ? (
                        <a href={APP_LOGIN_URL} className="text-[13.5px] text-[#e0d8d0] transition-colors hover:text-white hover:underline hover:underline-offset-4">
                          {label}
                        </a>
                      ) : (
                        <Link to={to} className="text-[13.5px] text-[#e0d8d0] transition-colors hover:text-white hover:underline hover:underline-offset-4">
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-[#3e3833] pt-6 text-[12px] leading-relaxed text-[#9f958b] lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-3xl">{legalLine}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/privacy" className="hover:text-white hover:underline hover:underline-offset-4">Privacy</Link>
            <Link to="/terms" className="hover:text-white hover:underline hover:underline-offset-4">Terms</Link>
            <Link to="/cookies" className="hover:text-white hover:underline hover:underline-offset-4">Cookies</Link>
            <span>Made for Indian restaurants.</span>
          </div>
        </div>
      </Container>
    </footer>
  );
}

export default function MarketingLayout() {
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    if (location.hash) {
      const id = location.hash.slice(1);
      const timer = window.setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ block: "start" });
        else window.scrollTo(0, 0);
      }, 60);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-ink-900">
      <a href="#main" className="mk-skip">Skip to main content</a>
      <header className="sticky top-0 z-50 border-b border-[#eadbcb] bg-canvas">
        <Container className="flex h-[68px] items-center justify-between gap-4 sm:h-[74px]">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="KAROBIX home">
            <img src="/logo.svg" alt="" className="h-9 w-9 rounded-[9px] shadow-sm sm:h-10 sm:w-10" />
            <span className="flex flex-col leading-none">
              <span className="text-[16px] font-extrabold tracking-[0.13em] text-ink-900 sm:text-[17px]">KAROBIX</span>
              <span className="mt-1 hidden text-[9px] font-semibold uppercase tracking-[0.15em] text-muted xl:block">Restaurant operating system</span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-x-4 lg:flex xl:gap-x-6">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <Link to="/product" className={`${btnSecondary} hidden min-h-[40px] px-3.5 text-[13px] xl:inline-flex`}>Explore KAROBIX</Link>
            <Link to="/book-demo" className={`${btnPrimary} min-h-[40px] px-4 text-[13px]`}>
              Book a demo <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[7px] border border-[#c9b9a9] bg-white text-ink-900 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </Container>

        {open && (
          <div id="mobile-navigation" className="border-t border-[#eadbcb] bg-canvas lg:hidden">
            <Container className="py-4">
              <nav aria-label="Mobile navigation" className="flex flex-col">
                {NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex min-h-[46px] items-center justify-between border-b border-[#eadbcb] text-[15px] font-semibold ${
                        isActive ? "text-brand-800" : "text-ink-800"
                      }`
                    }
                  >
                    {item.label}
                    <ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" />
                  </NavLink>
                ))}
              </nav>
              <div className="mt-5 grid gap-2.5">
                <Link to="/book-demo" className={btnPrimary}>Book a demo <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
                <Link to="/product" className={btnSecondary}>Explore KAROBIX</Link>
                {IS_MARKETING_SITE ? (
                  <a href={APP_LOGIN_URL} className="flex min-h-[44px] items-center justify-center text-[14px] font-semibold text-ink-700 underline underline-offset-4">Sign in to your workspace</a>
                ) : (
                  <Link to="/login" className="flex min-h-[44px] items-center justify-center text-[14px] font-semibold text-ink-700 underline underline-offset-4">Sign in to your workspace</Link>
                )}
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
