import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import {
  Badge, BottomSheet, Button, Card, EmptyState, InfoNote, Input, LoadingBlock, Modal, StatCard, TableWrap, VegMark, cx, toneForStatus,
} from "./ui";
import { humanize } from "../lib/format";

/**
 * KAROBIX shared component library.
 * Every module reuses these components so the product keeps one pale-orange identity.
 */

export const KAROBIXButton = Button;
export const KAROBIXCard = Card;
export const KAROBIXModal = Modal;
export const KAROBIXBottomSheet = BottomSheet;
export const KAROBIXMetricCard = StatCard;

export function KAROBIXInput(props: React.ComponentProps<typeof Input>) {
  return <Input {...props} />;
}

export function KAROBIXHeader({
  title,
  subtitle,
  leading,
  trailing,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      {leading}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-bold tracking-tight text-ink-900">{title}</h1>
        {subtitle ? <p className="truncate text-[11px] text-muted">{subtitle}</p> : null}
      </div>
      {trailing ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}
    </div>
  );
}

export interface KAROBIXNavigationItem {
  to?: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  onClick?: () => void;
  active?: boolean;
}

export function KAROBIXNavigation({ items, className }: { items: KAROBIXNavigationItem[]; className?: string }) {
  return (
    <nav aria-label="Primary" className={cx("safe-bottom grid shrink-0 border-t border-line bg-white", className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const Icon = item.icon;
        const cls = (active: boolean) =>
          cx(
            "relative flex min-h-[var(--kb-nav-h)] flex-col items-center justify-center gap-1 px-1 pb-2 pt-2.5 text-[11px] transition-colors",
            active ? "font-bold text-ink-900 before:absolute before:inset-x-4 before:top-0 before:h-[3px] before:bg-brand-500" : "font-medium text-muted active:bg-brand-50",
          );
        const inner = (
          <>
            <Icon className={cx("h-[21px] w-[21px]", item.active ? "text-brand-800" : "")} aria-hidden="true" />
            <span className="max-w-full truncate">{item.label}</span>
            {item.badge ? (
              <span className="kb-num absolute right-[18%] top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink-900 px-1 text-[10px] font-bold text-white">{item.badge}</span>
            ) : null}
          </>
        );
        return item.to && !item.active ? (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => cls(isActive || !!item.active)}>
            {inner}
          </NavLink>
        ) : (
          <button key={item.label} type="button" onClick={item.onClick} aria-expanded={!!item.active} className={cls(!!item.active)}>
            {inner}
          </button>
        );
      })}
    </nav>
  );
}

export function KAROBIXTable({ children, className }: { children: ReactNode; className?: string }) {
  return <TableWrap className={className}>{children}</TableWrap>;
}

export function KAROBIXStatusBadge({ status, label, dot = true, className }: { status?: string | null; label?: ReactNode; dot?: boolean; className?: string }) {
  return (
    <Badge tone={toneForStatus(status)} dot={dot} className={className}>
      {label ?? humanize(status ?? "-")}
    </Badge>
  );
}

export function KAROBIXEmptyState(props: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return <EmptyState {...props} />;
}

export function KAROBIXLoadingState({ label = "Loading…", inline }: { label?: string; inline?: boolean }) {
  if (inline) {
    return (
      <div className="flex items-center justify-center py-10">
        <div className="flex items-center gap-2 text-xs font-medium text-muted">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-500" /> {label}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10">
      <img src="/logo.svg" alt="" width={40} height={40} className="h-10 w-10 rounded-[10px]" />
      <LoadingBlock label={label} />
    </div>
  );
}

export function KAROBIXNotification({
  tone = "info",
  title,
  children,
  action,
  onClose,
  className,
}: {
  tone?: "info" | "success" | "warning" | "error";
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  className?: string;
}) {
  const cls =
    tone === "warning"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
        : tone === "error"
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-line bg-brand-50 text-ink-800";
  const Icon = tone === "warning" ? AlertTriangle : tone === "success" ? CheckCircle2 : tone === "error" ? AlertCircle : Info;
  return (
    <div className={cx("flex items-start gap-2.5 rounded-[8px] border px-3.5 py-2.5 text-xs leading-relaxed", cls, className)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? "mt-0.5" : ""}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
      {onClose ? (
        <button type="button" onClick={onClose} className="shrink-0 rounded-lg p-0.5 opacity-70 hover:opacity-100" aria-label="Dismiss">
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

export type OrderCardAccent = "brand" | "success" | "warning" | "error" | "neutral";

export function KAROBIXOrderCard({
  title,
  subtitle,
  status,
  statusLabel,
  meta,
  total,
  children,
  footer,
  onClick,
  accent = "neutral",
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  status?: string | null;
  statusLabel?: ReactNode;
  meta?: ReactNode;
  total?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  onClick?: () => void;
  accent?: OrderCardAccent;
  className?: string;
}) {
  const accentCls: Record<OrderCardAccent, string> = {
    brand: "border-brand-200",
    success: "border-emerald-200",
    warning: "border-amber-200",
    error: "border-red-200",
    neutral: "border-line",
  };
  return (
    <div className={cx("overflow-hidden rounded-[10px] border border-line bg-white", className)}>
      <div className={cx("h-[3px]", accent === "warning" ? "bg-amber-500" : accent === "success" ? "bg-emerald-600" : accent === "error" ? "bg-red-600" : accent === "brand" ? "bg-brand-500" : "bg-transparent")} aria-hidden="true" />
      <div
        className={cx("flex w-full items-start gap-3 p-3.5 text-left", onClick && "cursor-pointer active:bg-brand-50/60")}
        onClick={onClick}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[15px] font-bold tracking-tight text-ink-900">{title}</span>
            {status !== undefined && <KAROBIXStatusBadge status={status} label={statusLabel} />}
          </div>
          {subtitle ? <div className="mt-1 text-xs text-muted">{subtitle}</div> : null}
          {meta ? <div className="mt-1.5 text-[11px] text-muted">{meta}</div> : null}
        </div>
        {total ? <div className="kb-num shrink-0 text-right text-[16px] font-bold text-ink-900">{total}</div> : null}
      </div>
      {children ? <div className="border-t border-line px-4 py-3">{children}</div> : null}
      {footer ? <div className="border-t border-line bg-canvas/50 px-4 py-2.5">{footer}</div> : null}
    </div>
  );
}

// Menu row for KAROBIX Go. One row per dish: name and price are readable at arm's length,
// and the add button stays in the thumb zone on the right.
export function KAROBIXProductCard({
  name,
  price,
  imageUrl,
  color,
  veg,
  available = true,
  hasOptions,
  inCart,
  onSelect,
}: {
  name: string;
  price: ReactNode;
  imageUrl?: string | null;
  color?: string | null;
  veg?: boolean;
  available?: boolean;
  hasOptions?: boolean;
  inCart?: number;
  onSelect: () => void;
}) {
  return (
    <div className={cx("flex min-h-[64px] items-center gap-3 border-b border-line bg-white px-3 py-2.5 last:border-b-0", !available && "opacity-60")}>
      <button type="button" disabled={!available} onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[8px] text-base font-bold text-white"
          style={{ backgroundColor: imageUrl ? "#FCE8D5" : color || "#B5662E" }}
          aria-hidden="true"
        >
          {imageUrl ? <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            {veg !== undefined ? <VegMark veg={veg} /> : null}
            <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-ink-900">{name}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="kb-num text-[15px] font-bold text-ink-900">{price}</span>
            {hasOptions && <span className="text-[11px] font-medium text-muted">Options available</span>}
            {!available && <span className="text-[11px] font-semibold text-red-700">Unavailable</span>}
          </span>
        </span>
      </button>
      {available && (
        <button
          type="button"
          onClick={onSelect}
          className={cx(
            "relative flex h-11 min-w-[64px] shrink-0 items-center justify-center rounded-[7px] px-3 text-sm font-bold transition-colors",
            inCart ? "bg-ink-900 text-white active:bg-ink-800" : "bg-brand-500 text-[#211e1b] active:bg-brand-600",
          )}
          aria-label={inCart ? `${name} in cart: ${inCart}. Add another` : `Add ${name}`}
        >
          {inCart ? <span className="kb-num">{inCart} in cart</span> : <><span aria-hidden="true" className="text-lg leading-none">+</span><span className="sr-only">Add</span></>}
        </button>
      )}
    </div>
  );
}

// Re-export the shared primitives so pages can import everything from one place.
export { Badge, BottomSheet, Button, Card, EmptyState, InfoNote, Input, Modal, StatCard, TableWrap, VegMark, cx, humanize };
