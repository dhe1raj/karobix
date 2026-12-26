import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

function motionAllowed(): boolean {
  if (typeof window === "undefined") return false;
  if (!window.matchMedia("(pointer: fine)").matches) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Subtle magnetic pull for desktop pointer devices. No effect on touch or reduced motion. */
export function Magnetic({
  children,
  className = "",
  strength = 7,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);

  const move = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (event.pointerType === "touch" || !motionAllowed() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const pullX = Math.max(-strength, Math.min(strength, (dx / Math.max(rect.width / 2, 1)) * strength));
    const pullY = Math.max(-strength, Math.min(strength, (dy / Math.max(rect.height / 2, 1)) * strength));
    ref.current.style.transform = `translate3d(${pullX.toFixed(2)}px, ${pullY.toFixed(2)}px, 0)`;
  };

  const reset = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <span ref={ref} className={`mk-magnetic ${className}`} onPointerMove={move} onPointerLeave={reset} onPointerCancel={reset}>
      {children}
    </span>
  );
}

/** Restrained reveal used only on section headers and key media. */
export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return undefined;

    el.classList.add("is-pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.classList.add("is-in");
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const style = delay ? ({ "--mk-reveal-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <div ref={ref} className={`mk-reveal ${className}`} style={style}>
      {children}
    </div>
  );
}

/** Returns a pointer-normalised position (-1..1) for clamped hero parallax. */
export function useHeroParallax(targetRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return undefined;

    let raf = 0;
    let nextX = 0;
    let nextY = 0;
    let currentX = 0;
    let currentY = 0;
    let active = false;

    const apply = () => {
      currentX += (nextX - currentX) * 0.12;
      currentY += (nextY - currentY) * 0.12;
      el.style.setProperty("--mk-px", currentX.toFixed(4));
      el.style.setProperty("--mk-py", currentY.toFixed(4));
      if (active || Math.abs(nextX - currentX) > 0.001 || Math.abs(nextY - currentY) > 0.001) {
        raf = requestAnimationFrame(apply);
      } else {
        raf = 0;
        el.style.removeProperty("--mk-px");
        el.style.removeProperty("--mk-py");
      }
    };

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };

    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = el.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
        nextX = 0;
        nextY = 0;
        active = false;
        wake();
        return;
      }
      nextX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
      nextY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
      active = true;
      wake();
    };

    const leave = () => {
      nextX = 0;
      nextY = 0;
      active = false;
      wake();
    };

    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      if (raf) cancelAnimationFrame(raf);
      el.style.removeProperty("--mk-px");
      el.style.removeProperty("--mk-py");
    };
  }, [targetRef]);
}
