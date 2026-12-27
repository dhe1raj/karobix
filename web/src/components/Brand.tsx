import { BRAND } from "../config";
import { cx } from "./ui";

/**
 * KAROBIX brand lockup: the connected-operation symbol with the geometric wordmark.
 * `variant` controls the text colour for light or dark surfaces.
 */
export function Brand({
  variant = "dark",
  compact,
  subtitle,
  size = "md",
  className,
}: {
  variant?: "dark" | "light";
  compact?: boolean;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const icon = size === "lg" ? "h-12 w-12 rounded-[10px]" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-[10px]";
  const name = size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-lg";
  const tag = size === "lg" ? "text-[11px]" : "text-[9.5px]";
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <img src="/logo.svg" alt={`${BRAND.name} logo`} className={cx(icon, "shrink-0 shrink-0 shadow-sm shadow-ink-900/10")} />
      {!compact && (
        <div className="leading-tight">
          <div className={cx("font-display font-semibold tracking-[0.02em]", name, variant === "dark" ? "text-ink-900" : "text-white")}>
            {BRAND.name}
          </div>
          {subtitle ? (
            <div className={cx("mt-0.5 font-semibold uppercase tracking-[0.13em]", tag, variant === "dark" ? "text-muted" : "text-muted")}>
              {subtitle}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
