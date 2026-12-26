import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { DEMO_SITE_URL } from "../config";
import { Magnetic } from "./Living";

export const btnPrimary = "mk-btn mk-btn-primary";
export const btnSecondary = "mk-btn mk-btn-secondary";
export const btnDark = "mk-btn mk-btn-ink";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mk-wrap ${className}`}>{children}</div>;
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`mk-eyebrow ${className}`}>{children}</p>;
}

export function ArrowLink({ to, children, className = "" }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={`mk-link inline-flex items-center gap-1.5 text-[14px] ${className}`}>
      {children}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

export function ArrowUpLink({ to, children, className = "" }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={`mk-link inline-flex items-center gap-1.5 text-[14px] ${className}`}>
      {children}
      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

export function PageIntro({
  eyebrow,
  title,
  lead,
  children,
  aside,
}: {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="mk-page-intro mk-on-dark">
      <div className="mk-page-intro-lines" aria-hidden="true" />
      <Container>
        <div className="mk-page-intro-route">
          <span>{eyebrow}</span>
          <i aria-hidden="true" />
          <span>KAROBIX / restaurant operating system</span>
        </div>
        <div className={aside ? "mk-page-intro-grid" : ""}>
          <div className="mk-page-intro-main">
            <h1 className="mk-display">{title}</h1>
            {lead && <p className="mk-lead mt-6 max-w-2xl">{lead}</p>}
            {children && <div className="mt-7">{children}</div>}
          </div>
          {aside && <div className="mk-page-intro-aside">{aside}</div>}
        </div>
      </Container>
    </section>
  );
}

const PRODUCT_IMAGE_SIZE: Record<string, [number, number]> = {
  "/product/dashboard.webp": [1920, 1200],
  "/product/billing.webp": [1920, 1200],
  "/product/kitchen.webp": [1920, 1200],
  "/product/tables.webp": [1920, 1200],
  "/product/inventory.webp": [1920, 1200],
  "/product/reports.webp": [1920, 1200],
  "/product/branches.webp": [1920, 1200],
  "/product/smart-import.webp": [1920, 1200],
  "/product/invoice.webp": [1920, 1200],
  "/product/go-tables.webp": [780, 1688],
  "/product/go-menu.webp": [780, 1688],
};

export function ProductShot({
  src,
  alt,
  label,
  caption,
  width,
  height,
  priority = false,
  tone = "light",
  className = "",
}: {
  src: string;
  alt: string;
  label: string;
  caption?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  tone?: "light" | "dark";
  className?: string;
}) {
  const fallback = PRODUCT_IMAGE_SIZE[src] ?? [1920, 1200];
  const imgWidth = width ?? fallback[0];
  const imgHeight = height ?? fallback[1];
  return (
    <figure className={`mk-shot ${tone === "dark" ? "mk-shot-dark" : ""} ${className}`}>
      <div className="mk-shot-frame">
        <div className="mk-shot-bar">
          <span className="mk-shot-signal" aria-hidden="true" />
          <span className="mk-shot-label">{label}</span>
          <span className="mk-shot-meta hidden shrink-0 sm:inline">Actual KAROBIX screen</span>
        </div>
        <div className="mk-shot-screen">
          <img src={src} alt={alt} width={imgWidth} height={imgHeight} loading={priority ? "eager" : "lazy"} decoding="async" />
        </div>
        <span className="mk-shot-tick mk-shot-tick-tl" aria-hidden="true" />
        <span className="mk-shot-tick mk-shot-tick-br" aria-hidden="true" />
      </div>
      {caption && <figcaption className="mk-shot-caption">{caption}</figcaption>}
    </figure>
  );
}

export function PhoneShot({
  src,
  alt,
  caption,
  className = "",
}: {
  src: string;
  alt: string;
  caption?: string;
  className?: string;
}) {
  return (
    <figure className={`mk-phone ${className}`}>
      <div className="mk-phone-frame">
        <img src={src} alt={alt} width={780} height={1688} loading="lazy" decoding="async" className="block h-auto w-full" />
      </div>
      {caption && <figcaption className="mk-shot-caption">{caption}</figcaption>}
    </figure>
  );
}

export function FaqAccordion({
  items,
  idPrefix = "faq",
  defaultOpenFirst = false,
}: {
  items: { q: string; a: ReactNode }[];
  idPrefix?: string;
  defaultOpenFirst?: boolean;
}) {
  return (
    <div className="mk-faq">
      {items.map((item, index) => (
        <details key={`${idPrefix}-${index}`} className="group mk-faq-item" open={defaultOpenFirst && index === 0}>
          <summary className="mk-faq-summary">
            <span className="mk-faq-q">{item.q}</span>
            <span className="mk-faq-icon" aria-hidden="true">
              <Plus className="h-4 w-4 transition-transform duration-200 group-open:rotate-45" />
            </span>
          </summary>
          <div className="mk-faq-a">
            <div className="max-w-[68ch]">{item.a}</div>
          </div>
        </details>
      ))}
    </div>
  );
}

export function CheckRow({ children }: { children: ReactNode }) {
  return (
    <li className="mk-check">
      <span className="mk-check-dot" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export function CtaBand({
  eyebrow = "A closer look",
  title = "See how your restaurant could run.",
  text = "Open the live demo with synthetic data, or tell us how your service runs today.",
}: {
  eyebrow?: string;
  title?: string;
  text?: string;
}) {
  return (
    <section className="mk-cta-band" aria-label="Explore KAROBIX">
      <div className="mk-cta-mark" aria-hidden="true">
        K
      </div>
      <Container className="relative">
        <div className="mk-cta-route">
          <span>{eyebrow}</span>
          <i aria-hidden="true" />
          <span>Live demo / synthetic data</span>
        </div>
        <div className="mk-cta-grid">
          <div className="mk-cta-copy">
            <h2 className="mk-display-sm">{title}</h2>
            <p className="mk-lead">{text}</p>
          </div>
          <div className="mk-cta-actions">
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
        </div>
      </Container>
    </section>
  );
}
