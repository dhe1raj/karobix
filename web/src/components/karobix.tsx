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
    <nav className={cx("safe-bottom grid shrink-0 border-t border-line bg-white", className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const Icon = item.icon;
        const cls = (active: boolean) =>
          cx(
            "relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 pb-1.5 pt-2 text-[10.5px] font-semibold transition-colors",
            active ? "text-brand-800" : "text-muted active:text-ink-800",
          );
        const inner = (
          <>
            <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition-colors", item.active ? "bg-primary-soft" : "")}>
              <Icon className="h-[19px] w-[19px]" />
            </span>
            <span className="max-w-full truncate">{item.label}</span>
            {item.badge ? (
              <span className="absolute right-[20%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 text-[9px] font-bold text-white">{item.badge}</span>
            ) : null}
          </>
        );
        return item.to && !item.active ? (
          <NavLink key={item.to} to={item.to} className={({ isActive }) => cls(isActive || !!item.active)}>
            {inner}
          </NavLink>
        ) : (
          <button key={item.label} type="button" onClick={item.onClick} className={cls(!!item.active)}>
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
      {label ?? humanize(status ?? "—")}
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
      <img src="/logo.svg" alt="" className="h-10 w-10 rounded-xl shadow-sm" />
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
    <div className={cx("flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed", cls, className)}>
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
    <div className={cx("rounded-2xl border bg-white shadow-[0_1px_3px_rgba(41,37,33,0.05)]", accentCls[accent], className)}>
      <div
        className={cx("flex w-full items-start gap-3 p-4 text-left", onClick && "cursor-pointer rounded-2xl active:bg-brand-50/60")}
        onClick={onClick}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-ink-900">{title}</span>
            {status !== undefined && <KAROBIXStatusBadge status={status} label={statusLabel} />}
          </div>
          {subtitle ? <div className="mt-1 text-xs text-muted">{subtitle}</div> : null}
          {meta ? <div className="mt-1.5 text-[11px] text-muted">{meta}</div> : null}
        </div>
        {total ? <div className="shrink-0 text-right text-sm font-bold text-ink-900">{total}</div> : null}
      </div>
      {children ? <div className="border-t border-line px-4 py-3">{children}</div> : null}
      {footer ? <div className="border-t border-line bg-canvas/50 px-4 py-2.5">{footer}</div> : null}
    </div>
  );
}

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
    <div className={cx("relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(41,37,33,0.04)]", !available && "opacity-60")}>
      <button type="button" disabled={!available} onClick={onSelect} className="flex flex-1 flex-col px-3 pt-3 text-left active:bg-brand-50/60">
        <div className="flex items-start justify-between gap-2">
          <div
            className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl text-lg font-bold text-white"
            style={{ backgroundColor: imageUrl ? "#FCE8D5" : color || "#E99652" }}
          >
            {imageUrl ? <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
          </div>
          {veg !== undefined ? <VegMark veg={veg} /> : null}
        </div>
        <p className="mt-2.5 line-clamp-2 text-[13px] font-semibold leading-snug text-ink-900">{name}</p>
      </button>
      <div className="flex items-end justify-between gap-1.5 px-3 pb-3 pt-2">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold text-ink-900">{price}</div>
          {hasOptions && <span className="mt-1 inline-block rounded-full bg-primary-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand-800">Options</span>}
          {!available && <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-red-500">Unavailable</span>}
        </div>
        {available && (
          <button
            type="button"
            onClick={onSelect}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-xl font-bold leading-none text-white shadow-sm shadow-brand-900/20 active:scale-95"
            aria-label={`Add ${name}`}
          >
            +
          </button>
        )}
      </div>
      {inCart ? (
        <span className="absolute left-2 top-2 z-10 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">{inCart}</span>
      ) : null}
    </div>
  );
}

// Re-export the shared primitives so pages can import everything from one place.
export { Badge, BottomSheet, Button, Card, EmptyState, InfoNote, Input, Modal, StatCard, TableWrap, VegMark, cx, humanize };
