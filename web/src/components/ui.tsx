import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, Search, X } from "lucide-react";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

// ---------- Button ----------
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dark" | "outline" | "warning";
const BTN_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 active:bg-brand-700",
  secondary: "bg-white text-ink-800 border border-line-strong hover:bg-brand-50",
  ghost: "text-ink-700 hover:bg-brand-50 hover:text-ink-900",
  danger: "bg-red-600 text-white hover:bg-red-700",
  dark: "bg-ink-900 text-white hover:bg-ink-800",
  outline: "border border-brand-700 text-brand-800 hover:bg-brand-50 bg-white",
  warning: "bg-warning text-[#211e1b] hover:bg-amber-400",
};
// sm keeps a 44px touch height on phones and tightens to 36px on pointer screens.
const BTN_SIZES = { sm: "min-h-[44px] px-3 text-[13px] gap-1.5 sm:min-h-0 sm:h-9 sm:text-xs", md: "min-h-[44px] px-4 text-sm gap-2 sm:h-11", lg: "min-h-[48px] px-5 text-[15px] gap-2 font-semibold" };

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: keyof typeof BTN_SIZES;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}
export function Button({ variant = "primary", size = "md", loading, icon, block, className, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center rounded-[7px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
        BTN_VARIANTS[variant],
        BTN_SIZES[size],
        block && "w-full",
        className,
      )}
    >
      {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : icon}
      {children}
    </button>
  );
}

// ---------- Surfaces ----------
export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("kb-panel", className)}>
      {children}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={className}>
      {(title || actions) && (
        <div className="kb-panel-head">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold leading-snug text-ink-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 max-w-2xl text-[12.5px] leading-snug text-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={cx("p-4 sm:p-5", bodyClassName)}>{children}</div>
    </Card>
  );
}

type Tone = "slate" | "green" | "amber" | "red" | "blue" | "violet" | "teal" | "dark";
const BADGE_TONES: Record<Tone, string> = {
  slate: "bg-canvas text-ink-600 ring-line",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  teal: "bg-brand-100 text-brand-800 ring-brand-200",
  dark: "bg-ink-900 text-white ring-ink-900",
};
const BADGE_DOTS: Record<Tone, string> = {
  slate: "bg-muted", green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-red-500", blue: "bg-sky-500", violet: "bg-violet-500", teal: "bg-brand-500", dark: "bg-white",
};

export function Badge({ tone = "slate", children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold leading-tight ring-1 ring-inset", BADGE_TONES[tone], className)}>
      {dot && <span className={cx("h-1.5 w-1.5 rounded-full", BADGE_DOTS[tone])} />}
      {children}
    </span>
  );
}

export function toneForStatus(status?: string | null): Tone {
  switch (String(status ?? "").toUpperCase()) {
    case "PAID":
    case "SUCCESS":
    case "COMPLETED":
    case "SERVED":
    case "PRESENT":
    case "MATCHED":
    case "RECEIVED":
    case "ACTIVE":
    case "AVAILABLE":
    case "APPROVED":
    case "PROCESSED":
    case "READY":
      return "green";
    case "PENDING":
    case "OPEN":
    case "ACCEPTED":
    case "PREPARING":
    case "BILL_REQUESTED":
    case "BILL_PENDING":
    case "PARTIALLY_PAID":
    case "PARTIALLY_REFUNDED":
    case "PARTIALLY_RECEIVED":
    case "ORDERED":
    case "DRAFT":
    case "HALF_DAY":
    case "MISMATCH":
    case "TRIALING":
    case "OCCUPIED":
      return "amber";
    case "FAILED":
    case "CANCELLED":
    case "REJECTED":
    case "ABSENT":
    case "REFUNDED":
    case "INSUFFICIENT_STOCK":
      return "red";
    case "NEW":
    case "RESERVED":
    case "CONFIRMED":
      return "blue";
    case "SEATED":
    case "LEAVE":
      return "violet";
    default:
      return "slate";
  }
}

// ---------- Figures ----------
// A figure is a typographic unit, not a decorative card: small label, aligned value, plain note.
// Use MetricStrip to place several figures in one band.
export function StatCard({
  label,
  value,
  hint,
  icon,
  delta,
  tone = "slate",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  delta?: number | null;
  tone?: Tone;
  className?: string;
}) {
  const toneText: Record<Tone, string> = {
    slate: "text-ink-600", green: "text-emerald-700", amber: "text-amber-700", red: "text-red-700",
    blue: "text-sky-700", violet: "text-violet-700", teal: "text-brand-800", dark: "text-ink-900",
  };
  return (
    <div className={cx("min-w-0 bg-white px-4 py-3.5 sm:px-5", className)}>
      <div className="flex items-center gap-1.5 text-[12px] font-medium leading-snug text-muted">
        {icon && <span className={cx("shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5", toneText[tone])} aria-hidden="true">{icon}</span>}
        <span className="truncate">{label}</span>
      </div>
      <p className="kb-num mt-1 truncate text-[clamp(19px,16px+0.55vw,26px)] font-bold leading-tight text-ink-900">{value}</p>
      {(hint !== undefined || (delta !== undefined && delta !== null)) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-snug">
          {delta !== undefined && delta !== null && (
            <span className={cx("font-semibold", delta > 0 ? "text-emerald-700" : delta < 0 ? "text-red-700" : "text-muted")}>
              {delta > 0 ? "Up" : delta < 0 ? "Down" : "Flat"} {Math.abs(delta)}% vs yesterday
            </span>
          )}
          {hint && <span className="text-muted">{hint}</span>}
        </div>
      )}
    </div>
  );
}

// One band with hairline dividers. Figures sit side by side and wrap into a 2-column grid on phones.
export function MetricStrip({ children, className, columns = 4 }: { children: ReactNode; className?: string; columns?: 2 | 3 | 4 }) {
  const cols = columns === 2 ? "sm:grid-cols-2" : columns === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4";
  return (
    <div className={cx("grid overflow-hidden rounded-[10px] border border-line bg-white [&>*]:border-b [&>*]:border-line sm:[&>*]:border-b-0 sm:[&>*]:border-l sm:[&>*:first-child]:border-l-0", cols, className)}>
      {children}
    </div>
  );
}

// ---------- Form controls ----------
export const inputCls =
  "w-full min-h-[44px] rounded-lg border border-line-strong bg-white px-3 py-2.5 text-[15px] text-ink-900 placeholder:text-muted/80 transition-colors focus:border-brand-700 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-700 disabled:bg-canvas disabled:text-muted sm:min-h-0 sm:text-sm";

export function Field({ label, hint, error, required, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string | null; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      {label && (
        <span className="mb-1.5 block text-[13px] font-medium text-ink-800">
          {label} {required && <span className="text-red-500">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1 block text-xs leading-snug text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-700">{error}</span>}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(inputCls, className)} />;
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cx(inputCls, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%236B625C%22><path d=%22M5.25 7.5 10 12.25 14.75 7.5%22 stroke=%22%236B625C%22 stroke-width=%221.5%22 fill=%22none%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22/></svg>')] bg-[length:16px] bg-[right_0.7rem_center] bg-no-repeat pr-9", className)}>
      {children}
    </select>
  );
}
export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(inputCls, "min-h-[80px]", className)} />;
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={() => onChange(!checked)} className={cx("flex items-center gap-2.5 text-left", disabled && "opacity-50")} aria-pressed={checked}>
      <span className={cx("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 transition-colors", checked ? "border-brand-700 bg-brand-500" : "border-line-strong bg-canvas")}>
        <span className={cx("inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-[20px]" : "translate-x-0.5")} />
      </span>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="block text-sm text-ink-700">{label}</span>}
          {hint && <span className="block text-[11px] text-muted">{hint}</span>}
        </span>
      )}
    </button>
  );
}

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input type="search" aria-label={placeholder ?? "Search"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? "Search…"} className={cx(inputCls, "pl-9")} />
    </div>
  );
}

// ---------- Modal (centred on desktop, bottom sheet on phones) ----------
const MODAL_SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl", full: "sm:max-w-6xl" };

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = "md",
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof MODAL_SIZES;
  bodyClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-ink-950/55 p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Dialog"} className={cx("kb-sheet-enter relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-3xl", MODAL_SIZES[size])}>
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" />
        <div className="flex items-start justify-between gap-4 px-4 pb-3 pt-2.5 sm:border-b sm:border-line sm:px-5 sm:py-4">
          <div className="min-w-0">
            {title && <h2 className="text-base font-bold text-ink-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-brand-50 hover:text-ink-900" aria-label="Close dialog">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className={cx("flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-5 sm:py-4 sm:pt-4", bodyClassName)}>{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3.5 sm:rounded-b-3xl sm:px-5">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Bottom sheet (mobile-first) ----------
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  tall,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
  className?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[95] flex items-end justify-center bg-ink-950/55" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : "Bottom sheet"}
        className={cx(
          "kb-sheet-enter flex w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-2xl sm:mb-6 sm:rounded-3xl",
          tall ? "h-[94dvh] sm:h-[min(860px,90dvh)]" : "max-h-[88dvh]",
          className,
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line" />
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-2 sm:px-5">
            <div className="min-w-0">
              {title && <h2 className="text-base font-bold text-ink-900">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted active:bg-brand-50" aria-label="Close sheet">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className={cx("flex-1 overflow-y-auto px-4 sm:px-5", title || subtitle ? "pb-3" : "pb-3 pt-3")}>{children}</div>
        {footer && <div className="border-t border-line bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-5">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Feedback ----------
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("h-5 w-5 animate-spin text-brand-500", className)} />;
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted">
      <Spinner /> {label}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" /> {message}</span>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} icon={<RefreshCw className="h-3.5 w-3.5" />}>Retry</Button>
      )}
    </div>
  );
}

export function InfoNote({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warning" | "success" }) {
  const cls = tone === "warning" ? "border-amber-200 bg-amber-50 text-amber-900" : tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-line bg-brand-50 text-ink-800";
  const Icon = tone === "warning" ? AlertTriangle : tone === "success" ? CheckCircle2 : AlertCircle;
  return (
    <div className={cx("flex items-start gap-2 rounded-[10px] border px-3.5 py-2.5 text-xs leading-relaxed", cls)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[10px] border border-line bg-brand-50 text-brand-800">{icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}</div>
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---------- Layout helpers ----------
export function PageHeader({ title, subtitle, actions, badge, kicker }: { title: string; subtitle?: string; actions?: ReactNode; badge?: ReactNode; kicker?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 sm:mb-6">
      <div className="min-w-0 max-w-3xl">
        {kicker && <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brand-700">{kicker}</div>}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-bold text-ink-900">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="mt-1 text-[13px] leading-snug text-muted sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs({ tabs, active, onChange, className }: { tabs: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cx("no-scrollbar flex gap-5 overflow-x-auto border-b border-line", className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "relative min-h-[46px] shrink-0 whitespace-nowrap text-sm transition-colors",
            active === t.id ? "-mb-px border-b-2 border-ink-900 font-bold text-ink-900" : "font-medium text-muted hover:text-ink-900",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className={cx("kb-num ml-1.5 text-[12px]", active === t.id ? "font-semibold text-brand-800" : "text-muted")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SegmentedPills({ options, value, onChange, className }: { options: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cx("no-scrollbar inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[8px] border border-line bg-white p-0.5", className)} role="group">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            "min-h-[40px] shrink-0 rounded-[6px] px-3 text-[13px] transition-colors sm:min-h-[32px]",
            value === o.id ? "bg-ink-900 font-semibold text-white" : "font-medium text-muted hover:bg-brand-50 hover:text-ink-900",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="kb-num ml-1.5 opacity-80">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const thCls = "whitespace-nowrap px-[var(--kb-cell-pad-x)] py-2.5 text-left text-[11.5px] font-semibold text-muted";
export const tdCls = "px-[var(--kb-cell-pad-x)] py-[var(--kb-row-pad-y)] align-middle text-[13.5px] text-ink-800";

export function Th({ children, className, ...rest }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th {...rest} className={cx(thCls, className)}>{children}</th>;
}

export function Td({ children, className, ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td {...rest} className={cx(tdCls, className)}>{children}</td>;
}

export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("max-w-full overflow-x-auto [contain:paint] [-webkit-overflow-scrolling:touch]", className)}>
      <table className="w-full border-collapse">{children}</table>
    </div>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <div className="no-print flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
      <span>
        Showing {Math.min(total, (page - 1) * pageSize + 1)}–{Math.min(total, page * pageSize)} of {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} icon={<ChevronLeft className="h-4 w-4" />}>Prev</Button>
        <span className="px-2 font-medium text-ink-700">{page} / {pages}</span>
        <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="kb-num min-w-0 text-right font-medium text-ink-900">{children}</span>
    </div>
  );
}

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span className={cx("inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border", veg ? "border-emerald-600" : "border-red-600")} title={veg ? "Vegetarian" : "Non-vegetarian"}>
      <span className={cx("h-1.5 w-1.5 rounded-full", veg ? "bg-emerald-600" : "bg-red-600")} />
    </span>
  );
}

export function ModeBadge({ mode }: { mode?: string | null }) {
  if (mode === "SANDBOX") return <Badge tone="violet">Sandbox · simulated</Badge>;
  if (mode === "COUNTER") return <Badge tone="slate">Counter</Badge>;
  if (mode === "LIVE") return <Badge tone="red">Live</Badge>;
  return null;
}
