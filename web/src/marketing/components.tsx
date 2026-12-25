import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Plus } from "lucide-react";

export const btnPrimary =
  "inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-[7px] bg-brand-500 px-5 text-[14px] font-bold leading-none text-[#211e1b] transition-colors duration-150 hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";
export const btnSecondary =
  "inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#8f8276] bg-white px-5 text-[14px] font-bold leading-none text-ink-900 transition-colors duration-150 hover:border-ink-900 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700";
export const btnDark =
  "inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-[7px] bg-ink-900 px-5 text-[14px] font-bold leading-none text-white transition-colors duration-150 hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300";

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
    <section className="border-b border-[#eadbcb] pb-12 pt-12 sm:pb-16 sm:pt-16 lg:pb-20 lg:pt-20">
      <Container>
        <div className={aside ? "grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)] lg:items-end" : ""}>
          <div className="max-w-3xl">
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1 className="mk-display mt-5">{title}</h1>
            {lead && <p className="mk-lead mt-6 max-w-2xl">{lead}</p>}
            {children && <div className="mt-7">{children}</div>}
          </div>
          {aside && <div>{aside}</div>}
        </div>
      </Container>
    </section>
  );
}

const PRODUCT_IMAGE_SIZE: Record<string, [number, number]> = {
  "/product/dashboard.webp": [938, 580],
  "/product/billing.webp": [1050, 732],
  "/product/kitchen.webp": [1050, 733],
  "/product/tables.webp": [938, 580],
  "/product/inventory.webp": [938, 580],
  "/product/reports.webp": [938, 580],
  "/product/branches.webp": [938, 580],
  "/product/smart-import.webp": [1050, 732],
};

export function ProductShot({
  src,
  alt,
  label,
  caption,
  width,
  height,
  priority = false,
  className = "",
}: {
  src: string;
  alt: string;
  label: string;
  caption?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  className?: string;
}) {
  const fallback = PRODUCT_IMAGE_SIZE[src] ?? [938, 580];
  const imgWidth = width ?? fallback[0];
  const imgHeight = height ?? fallback[1];
  return (
    <figure className={className}>
      <div className="overflow-hidden rounded-[10px] border border-[#d9c8b7] bg-white shadow-[0_22px_55px_-30px_rgba(41,37,33,0.45)]">
        <div className="flex items-center gap-1.5 border-b border-[#eadbcb] bg-[#fbf4ec] px-3 py-2.5">
          <span className="h-2 w-2 rounded-full bg-[#d9c8b7]" aria-hidden="true" />
          <span className="h-2 w-2 rounded-full bg-[#d9c8b7]" aria-hidden="true" />
          <span className="h-2 w-2 rounded-full bg-[#d9c8b7]" aria-hidden="true" />
          <span className="ml-2 truncate text-[11px] font-semibold text-ink-600">{label}</span>
          <span className="ml-auto hidden shrink-0 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted sm:inline">Actual KAROBIX screen</span>
        </div>
        <img
          src={src}
          alt={alt}
          width={imgWidth}
          height={imgHeight}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="block h-auto w-full"
        />
      </div>
      {caption && <figcaption className="mt-2.5 text-[12px] leading-relaxed text-muted">{caption}</figcaption>}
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
    <figure className={className}>
      <div className="overflow-hidden rounded-[24px] border border-[#d9c8b7] bg-white p-1.5 shadow-[0_22px_45px_-24px_rgba(41,37,33,0.45)]">
        <img src={src} alt={alt} width={315} height={621} loading="lazy" decoding="async" className="block h-auto w-full rounded-[18px]" />
      </div>
      {caption && <figcaption className="mt-2.5 text-[12px] leading-relaxed text-muted">{caption}</figcaption>}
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
    <div className="border-t border-[#eadbcb]">
      {items.map((item, index) => (
        <details key={`${idPrefix}-${index}`} className="group border-b border-[#eadbcb]" open={defaultOpenFirst && index === 0}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-5 py-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 [&::-webkit-details-marker]:hidden">
            <span className="flex items-baseline gap-3">
              <span className="hidden w-6 shrink-0 text-[12px] font-semibold tabular-nums text-brand-700 sm:inline" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-[16px] font-semibold leading-snug text-ink-900 sm:text-[17px]">{item.q}</span>
            </span>
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#d9c8b7] bg-white text-ink-700 transition-colors group-open:border-brand-600 group-open:bg-brand-100 group-open:text-brand-900">
              <Plus className="h-4 w-4 transition-transform duration-150 group-open:rotate-45" aria-hidden="true" />
            </span>
          </summary>
          <div className="pb-6 pl-0 pr-8 text-[15px] leading-[1.7] text-ink-600 sm:pl-9">
            <div className="max-w-[68ch]">{item.a}</div>
          </div>
        </details>
      ))}
    </div>
  );
}

export function CheckRow({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-[14.5px] leading-relaxed text-ink-700">
      <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-600" aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export function CtaBand({
  eyebrow = "See it with your own menu",
  title = "Bring your restaurant into one connected system.",
  text = "Book a walkthrough. We will look at your floor, menu and reporting needs, then show how KAROBIX fits them.",
}: {
  eyebrow?: string;
  title?: string;
  text?: string;
}) {
  return (
    <section className="bg-ink-900 text-white">
      <Container className="py-14 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_auto] lg:items-end">
          <div className="max-w-3xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-300">{eyebrow}</p>
            <h2 className="mk-display-sm mt-4 !text-white">{title}</h2>
            <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-[#e0d8d0]">{text}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
            <Link to="/book-demo" className={btnPrimary}>
              Book a demo <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link to="/contact" className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#6b625a] px-5 text-[14px] font-bold text-white transition-colors hover:border-brand-300 hover:text-brand-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300">
              Contact the team
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
