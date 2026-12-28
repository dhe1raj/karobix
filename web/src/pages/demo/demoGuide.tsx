import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, HelpCircle, RotateCcw, Sparkles, X } from "lucide-react";
import { CONTACT_MOBILE_NUMBERS, telHref } from "../../config";

/**
 * Guided assistant for demo.karobix.in.
 *
 * A step points at a real element through a stable `data-tour` id. The assistant:
 *  - scrolls the target into view and draws a spotlight ring around it (never over it),
 *  - explains the screen and the exact control,
 *  - records when the visitor uses that control and explains what just happened,
 *  - gives Previous, Next, Restart, Hide and Reopen at any time.
 * Nothing here calls the network. All state stays in this browser.
 */

export interface GuideStep {
  title: string;
  /** Purpose of the current screen. */
  why: string;
  /** What to do now, in plain words. */
  do?: string;
  /** What happened after the visitor used the control. */
  done?: string;
  /** Stable data-tour ids to highlight. The first one found on screen wins. */
  targets: string | string[];
  /** data-tour ids of the control(s) that complete the action. Defaults to targets. */
  action?: string | string[];
  /** Optional follow-up sentence shown after the action. */
  next?: string;
}

interface GuideAssistantProps {
  steps: GuideStep[];
  step: number;
  label: string;
  storageKey: string;
  finished?: boolean;
  finishTitle?: string;
  finishText?: string;
  nextLabel?: string;
  finishLabel?: string;
  onPrev: () => void;
  onNext: () => void;
  onRestart: () => void;
}

function toList(v: string | string[] | undefined): string[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

function readHidden(key: string): boolean {
  try { return window.localStorage.getItem(`karobix-guide-${key}`) === "hidden"; } catch { return false; }
}

function writeHidden(key: string, hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(`karobix-guide-${key}`, "hidden");
    else window.localStorage.removeItem(`karobix-guide-${key}`);
  } catch { /* ignore */ }
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function findTarget(targets: string | string[]): HTMLElement | null {
  for (const id of toList(targets)) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${id.replace(/"/g, '\\"')}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

/** Collect every data-tour id on the clicked element and its ancestors. */
function tourIdsFromEvent(event: Event): string[] {
  const out: string[] = [];
  let node = event.target as Element | null;
  while (node && node instanceof Element) {
    const id = node.getAttribute("data-tour");
    if (id) out.push(id);
    node = node.parentElement;
  }
  return out;
}

export function GuideAssistant({
  steps, step, label, storageKey, finished = false, finishTitle, finishText, nextLabel, finishLabel,
  onPrev, onNext, onRestart,
}: GuideAssistantProps) {
  const total = steps.length;
  const index = Math.max(0, Math.min(total - 1, step));
  const current = steps[index];
  const last = index >= total - 1;
  const [hidden, setHidden] = useState<boolean>(() => readHidden(storageKey));
  const [hit, setHit] = useState(false);
  const [missing, setMissing] = useState(false);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const reopenRef = useRef<HTMLButtonElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const stepKey = `${storageKey}:${index}`;
  const stepKeyRef = useRef(stepKey);
  stepKeyRef.current = stepKey;

  // A new step (or a new journey) starts with no action recorded.
  useEffect(() => { setHit(false); setMissing(false); }, [stepKey, finished]);
  useEffect(() => { setHidden(readHidden(storageKey)); setHit(false); }, [storageKey]);

  // Watch for the visitor using the highlighted control.
  useEffect(() => {
    if (hidden || finished || !current) return undefined;
    const wanted = new Set([...toList(current.action ?? current.targets)]);
    if (!wanted.size) return undefined;
    const onClick = (event: Event) => {
      const target = event.target as Node | null;
      if (target && panelRef.current?.contains(target)) return;
      const ids = tourIdsFromEvent(event);
      if (ids.some((id) => wanted.has(id))) setHit(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [hidden, finished, current, stepKey]);

  // Scroll to the target when the step changes, then keep the ring aligned while the page scrolls or resizes.
  useEffect(() => {
    if (hidden || finished || !current) { setRect(null); return undefined; }
    let raf = 0;
    let cancelled = false;
    let el: HTMLElement | null = null;

    const measure = () => {
      if (cancelled) return;
      if (!el || !document.body.contains(el)) el = findTarget(current.targets);
      if (!el) {
        setMissing(true);
        setRect(null);
      } else {
        const r = el.getBoundingClientRect();
        const pad = 5;
        const next = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 };
        setMissing(false);
        setRect((prev) => (prev && Math.abs(prev.left - next.left) < 0.5 && Math.abs(prev.top - next.top) < 0.5 && Math.abs(prev.width - next.width) < 0.5 && Math.abs(prev.height - next.height) < 0.5 ? prev : next));
      }
      raf = requestAnimationFrame(measure);
    };

    const timers = [0, 180, 450, 900].map((ms) => window.setTimeout(() => {
      if (cancelled) return;
      el = findTarget(current.targets);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const desktop = window.innerWidth >= 1280;
      const panelH = desktop ? 0 : Math.min(panelRef.current?.getBoundingClientRect().height ?? 0, window.innerHeight * 0.46);
      const viewH = window.innerHeight - panelH;
      const fullyVisible = r.top >= 76 && r.bottom <= viewH - 16;
      if (!fullyVisible) {
        const behavior: ScrollBehavior = prefersReducedMotion() ? "auto" : "smooth";
        el.scrollIntoView({ behavior, block: "center", inline: "nearest" });
        if (!desktop) {
          // On small screens the assistant rises from the bottom. Nudge the target above it.
          window.setTimeout(() => {
            if (cancelled || !el) return;
            const rr = el.getBoundingClientRect();
            const sheetTop = window.innerHeight - panelH;
            if (rr.bottom > sheetTop - 12) window.scrollBy({ top: rr.bottom - sheetTop + 20, behavior: "auto" });
          }, prefersReducedMotion() ? 0 : 260);
        }
      }
    }));
    raf = requestAnimationFrame(measure);
    return () => { cancelled = true; cancelAnimationFrame(raf); timers.forEach((t) => window.clearTimeout(t)); };
  }, [hidden, finished, current, stepKey]);

  const hide = useCallback(() => {
    setHidden(true);
    writeHidden(storageKey, true);
    window.setTimeout(() => reopenRef.current?.focus(), 0);
  }, [storageKey]);

  const reopen = useCallback(() => {
    setHidden(false);
    writeHidden(storageKey, false);
    window.setTimeout(() => headingRef.current?.focus(), 0);
  }, [storageKey]);

  // Escape hides the guide; focus returns to the Reopen button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (hidden) return;
      const target = e.target as HTMLElement | null;
      if (target && panelRef.current && !panelRef.current.contains(target)) return;
      hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden, hide]);

  const progress = finished ? 100 : Math.round(((index + (hit ? 1 : 0)) / Math.max(1, total)) * 100);
  const actionLabel = useMemo(() => {
    if (!current) return "";
    if (current.do) return current.do;
    if (current.action) return "Use the highlighted control.";
    return "Look at the highlighted area to see this part of the screen. Press Next when you are ready.";
  }, [current]);

  if (hidden) {
    return (
      <button
        ref={reopenRef}
        type="button"
        onClick={reopen}
        className="fixed bottom-3 right-3 z-[80] inline-flex min-h-[46px] items-center gap-2 rounded-full border border-brand-700 bg-brand-700 px-4 text-[12.5px] font-bold text-white shadow-[0_10px_28px_-10px_rgba(18,16,14,0.55)] transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        aria-label="Reopen the guided assistant"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" /> Guide: {finished ? "finished" : `step ${index + 1} of ${total}`}
      </button>
    );
  }

  return (
    <>
      {rect && !finished && (
        <div
          aria-hidden="true"
          data-guide-highlight=""
          className="kb-tour-ring pointer-events-none fixed z-[70] rounded-[12px] transition-[left,top,width,height] duration-150 ease-out motion-reduce:transition-none"
          style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height, boxShadow: "0 0 0 9999px rgba(18,16,14,0.5)" }}
        />
      )}
      <aside
        ref={panelRef}
        role="region"
        aria-label={`Guided assistant: ${label}`}
        className="fixed inset-x-3 bottom-3 z-[80] max-h-[46vh] overflow-y-auto rounded-[14px] border border-brand-300 bg-white shadow-[0_18px_50px_-12px_rgba(18,16,14,0.5)] xl:inset-x-auto xl:bottom-auto xl:right-4 xl:top-[92px] xl:w-[304px] xl:max-h-[calc(100vh-108px)]"
      >
        <div className="sticky top-0 z-[1] flex items-center justify-between gap-2 border-b border-line bg-canvas px-3.5 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-800">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Your guide · {label}
          </span>
          <span className="flex items-center gap-1">
            <button type="button" onClick={onRestart} className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-600 hover:bg-brand-50 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700" aria-label="Restart this walkthrough" title="Restart">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button type="button" onClick={hide} className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-600 hover:bg-brand-50 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700" aria-label="Hide guide (Escape)" title="Hide guide (Esc)">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </span>
        </div>
        <div className="h-1 w-full bg-line" aria-hidden="true">
          <div className="h-full rounded-r-full bg-brand-500 transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
        <div className="px-3.5 pb-3.5 pt-3" aria-live="polite">
          {finished ? (
            <>
              <p className="text-[11.5px] font-semibold text-emerald-700">Guide complete</p>
              <h2 ref={headingRef} tabIndex={-1} className="mt-1 font-display text-[19px] font-semibold leading-snug text-ink-900 outline-none">
                {finishTitle ?? "Journey complete"}
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-600">{finishText ?? "You reached the end of this walkthrough. Restart it whenever you like."}</p>
              <div className="mt-3 rounded-[9px] border border-line bg-white px-3 py-2">
                <p className="text-[11.5px] font-semibold text-ink-600">Questions about KAROBIX? Call the team.</p>
                <ul className="mt-1 flex flex-wrap gap-x-4">
                  {CONTACT_MOBILE_NUMBERS.map((mobile) => (
                    <li key={mobile}>
                      <a href={telHref(mobile)} aria-label={`Call KAROBIX at ${mobile}`} className="inline-flex min-h-[44px] items-center text-[12.5px] font-bold text-brand-800 underline underline-offset-2 hover:text-brand-700">
                        {mobile}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={onRestart} className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-line-strong bg-white px-3 text-[12px] font-bold text-ink-800 hover:bg-brand-50">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start again
                </button>
                <button type="button" onClick={hide} className="inline-flex min-h-[40px] items-center justify-center rounded-[8px] px-3 text-[12px] font-bold text-ink-600 hover:bg-brand-50">Hide</button>
              </div>
            </>
          ) : current ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-muted">
                <span>Step {index + 1} of {total}</span>
                <span>{hit ? "Action done" : current.action || current.do ? "Waiting for you" : "Overview"}</span>
              </div>
              <h2 ref={headingRef} tabIndex={-1} className="mt-1 font-display text-[19px] font-semibold leading-snug tracking-tight text-ink-900 outline-none">{current.title}</h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-600">{current.why}</p>
              <div className="mt-2.5 rounded-[9px] border border-brand-200 bg-brand-50 px-3 py-2 text-[12.5px] leading-relaxed text-brand-950">
                <span className="block text-[11.5px] font-semibold text-brand-700">Do this</span>
                <span className="mt-0.5 block font-semibold">{actionLabel}</span>
              </div>
              {hit && (
                <div role="status" className="mt-2.5 rounded-[9px] border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] leading-relaxed text-emerald-900">
                  <span className="block text-[11.5px] font-semibold text-emerald-700">What just happened</span>
                  <span className="mt-0.5 block font-semibold">{current.done ?? "Done. The sample restaurant updated on this screen."}</span>
                </div>
              )}
              {missing && (
                <p className="mt-2.5 rounded-[9px] border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-900">
                  The control for this step is not visible at the moment. Use Next to continue; the guide will pick it up again.
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={onPrev} disabled={index === 0} className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-[8px] border border-line-strong bg-white px-3 text-[12px] font-bold text-ink-800 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
                </button>
                <button type="button" onClick={onNext} className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-[8px] bg-brand-600 px-3 text-[12.5px] font-bold text-white hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
                  {last ? (nextLabel ?? finishLabel ?? "Finish") : (nextLabel ?? "Next")} <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                {last ? "This is the last step. Finish when you are ready." : `Next up: ${steps[index + 1].title}.`} Press <kbd className="rounded border border-line bg-canvas px-1 font-sans text-[10px]">Esc</kbd> to hide the guide.
              </p>
            </>
          ) : null}
        </div>
      </aside>
    </>
  );
}

/** Small helper so pages can turn a plain list of hints into guide steps. */
export function defaultTargetForScreen(screen: string): string[] {
  return [`screen:${screen}`];
}
