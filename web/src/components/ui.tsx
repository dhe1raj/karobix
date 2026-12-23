import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Loader2, RefreshCw, Search, X } from "lucide-react";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

// ---------- Button ----------
type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dark" | "outline" | "warning";
const BTN_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 shadow-sm shadow-brand-900/10",
  secondary: "bg-white text-ink-800 border border-line hover:bg-brand-50",
  ghost: "text-slate-600 hover:bg-brand-50 hover:text-ink-900",
  danger: "bg-red-500 text-white hover:bg-red-600",
  dark: "bg-ink-900 text-white hover:bg-ink-800",
  outline: "border border-brand-500 text-brand-700 hover:bg-brand-50 bg-white",
  warning: "bg-warning text-white hover:bg-amber-600",
};
const BTN_SIZES = { sm: "h-9 px-3 text-xs gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-12 px-5 text-[15px] gap-2 font-semibold" };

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
        "inline-flex select-none items-center justify-center rounded-xl font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50",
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
    <div {...rest} className={cx("min-w-0 rounded-2xl border border-line bg-white shadow-[0_1px_3px_rgba(41,37,33,0.05)]", className)}>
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
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-ink-900">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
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
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  teal: "bg-brand-100 text-brand-800 ring-brand-200",
  dark: "bg-ink-900 text-white ring-ink-900",
};
const BADGE_DOTS: Record<Tone, string> = {
  slate: "bg-slate-400", green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-red-500", blue: "bg-sky-500", violet: "bg-violet-500", teal: "bg-brand-500", dark: "bg-white",
};

export function Badge({ tone = "slate", children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", BADGE_TONES[tone], className)}>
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

// ---------- Stat card ----------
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
  const iconBg: Record<Tone, string> = {
    slate: "bg-slate-100 text-slate-600", green: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", red: "bg-red-50 text-red-600",
    blue: "bg-sky-50 text-sky-600", violet: "bg-violet-50 text-violet-600", teal: "bg-brand-100 text-brand-700", dark: "bg-ink-900 text-white",
  };
  return (
    <Card className={cx("p-3.5 sm:p-4", className)}>
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold text-muted sm:text-xs">{label}</p>
          <p className="mt-1.5 truncate text-lg font-bold tracking-tight text-ink-900 sm:text-[22px]">{value}</p>
          {(hint !== undefined || (delta !== undefined && delta !== null)) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              {delta !== undefined && delta !== null && (
                <span className={cx("inline-flex items-center rounded-md px-1.5 py-0.5 font-medium", delta > 0 ? "bg-emerald-50 text-emerald-700" : delta < 0 ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-600")}>
                  {delta > 0 ? "▲" : delta < 0 ? "▼" : "•"} {Math.abs(delta)}% vs yesterday
                </span>
              )}
              {hint && <span className="text-muted">{hint}</span>}
            </div>
          )}
        </div>
        {icon && <div className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", iconBg[tone])}>{icon}</div>}
      </div>
    </Card>
  );
}

// ---------- Form controls ----------
export const inputCls =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-slate-400 shadow-[0_1px_1px_rgba(41,37,33,0.03)] transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500";

export function Field({ label, hint, error, required, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string | null; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      {label && (
        <span className="mb-1.5 block text-[13px] font-medium text-slate-600">
          {label} {required && <span className="text-red-500">*</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="mt-1 block text-[11px] leading-snug text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] text-red-600">{error}</span>}
    </label>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...rest} className={cx(inputCls, "min-h-[44px] sm:min-h-0", className)} />;
}
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cx(inputCls, "min-h-[44px] appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 20 20%22 fill=%22%2379716b%22><path d=%22M5.25 7.5 10 12.25 14.75 7.5%22 stroke=%22%2379716b%22 stroke-width=%221.5%22 fill=%22none%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22/></svg>')] bg-[length:16px] bg-[right_0.7rem_center] bg-no-repeat pr-9 sm:min-h-0", className)}>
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
      <span className={cx("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors", checked ? "bg-brand-500" : "bg-slate-300")}>
        <span className={cx("inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
      </span>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="block text-sm text-slate-700">{label}</span>}
          {hint && <span className="block text-[11px] text-muted">{hint}</span>}
        </span>
      )}
    </button>
  );
}

export function SearchInput({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder ?? "Search…"} className={cx(inputCls, "min-h-[44px] pl-9 sm:min-h-0")} />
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
    <div className="no-print fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-ink-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className={cx("kb-sheet-enter relative flex max-h-[92dvh] w-full flex-col rounded-t-[26px] bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl", MODAL_SIZES[size])}>
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" />
        <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-2.5 sm:border-b sm:border-line sm:py-4">
          <div className="min-w-0">
            {title && <h3 className="truncate text-base font-bold text-ink-900">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-brand-50 hover:text-ink-700" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className={cx("flex-1 overflow-y-auto px-5 pb-4 pt-1 sm:py-4 sm:pt-4", bodyClassName)}>{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/70 px-5 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3.5 sm:rounded-b-2xl">{footer}</div>}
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
    <div className="no-print fixed inset-0 z-[95] flex items-end justify-center bg-ink-950/45 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        className={cx(
          "kb-sheet-enter flex w-full max-w-lg flex-col rounded-t-[26px] bg-white shadow-2xl sm:mb-6 sm:rounded-[26px]",
          tall ? "h-[94dvh] sm:h-[min(860px,90dvh)]" : "max-h-[88dvh]",
          className,
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line" />
        {(title || subtitle) && (
          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-2">
            <div className="min-w-0">
              {title && <h3 className="text-base font-bold tracking-tight text-ink-900">{title}</h3>}
              {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
            </div>
            <button onClick={onClose} className="rounded-xl p-2 text-slate-400 active:bg-brand-50" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
        )}
        <div className={cx("flex-1 overflow-y-auto px-5", title || subtitle ? "pb-3" : "pb-3 pt-3")}>{children}</div>
        {footer && <div className="border-t border-line bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{footer}</div>}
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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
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
    <div className={cx("flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed", cls)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">{icon ?? <Inbox className="h-5 w-5" />}</div>
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ---------- Layout helpers ----------
export function PageHeader({ title, subtitle, actions, badge }: { title: string; subtitle?: string; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3 sm:mb-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="mt-1 text-xs text-muted sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs({ tabs, active, onChange, className }: { tabs: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cx("no-scrollbar flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "relative shrink-0 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors",
            active === t.id ? "text-brand-700 after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-brand-500" : "text-slate-500 hover:text-ink-800",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className={cx("ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold", active === t.id ? "bg-brand-100 text-brand-800" : "bg-slate-100 text-slate-500")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SegmentedPills({ options, value, onChange, className }: { options: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={cx("no-scrollbar flex gap-1.5 overflow-x-auto", className)}>
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={cx(
            "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
            value === o.id ? "border-brand-200 bg-primary-soft text-brand-800" : "border-line bg-white text-slate-600 hover:border-brand-200 hover:text-ink-900",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className={cx("ml-1.5", value === o.id ? "text-brand-700" : "text-slate-400")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const thCls = "whitespace-nowrap px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-muted first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5";
export const tdCls = "px-3 py-3 align-middle text-sm text-slate-700 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5";

export function Th({ children, className, ...rest }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th {...rest} className={cx(thCls, className)}>{children}</th>;
}

export function Td({ children, className, ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td {...rest} className={cx(tdCls, className)}>{children}</td>;
}

export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("max-w-full overflow-x-auto", className)}>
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
        <span className="px-2 font-medium text-slate-700">{page} / {pages}</span>
        <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <span className="shrink-0 text-muted">{label}</span>
      <span className="min-w-0 text-right font-medium text-ink-900">{children}</span>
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
