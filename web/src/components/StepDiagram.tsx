import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n.tsx";

/** Milliseconds each step stays on screen while playing. */
const PLAY_INTERVAL = 2800;
/** Milliseconds a data-move element takes to travel to its drawn position (shorter than PLAY_INTERVAL). */
const MOVE_DURATION = 1100;

/**
 * Moves the elements that appear at `step` along their data-move offsets ("dx,dy dx,dy …", in the figure's
 * units) to where they are drawn. A CSS transform animation through the Web Animations API: no timers, no
 * layout work, and the final state is the drawn figure, so stopping it early loses nothing.
 */
function animateStep(root: HTMLElement, step: number): Animation[] {
  const animations: Animation[] = [];
  for (const el of root.querySelectorAll<SVGElement>(`[data-move][data-step="${step}"]`)) {
    const points = (el.dataset.move ?? "").trim().split(/\s+/).map((p) => p.split(",").map(Number) as [number, number]);
    const frames = [...points.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })), { transform: "translate(0px, 0px)" }];
    animations.push(el.animate(frames, { duration: MOVE_DURATION, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }));
  }
  return animations;
}

function usePrefersReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setReduced(mql.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/**
 * Controls for one build-time step-through (scripts/lib/media.ts renders the
 * figure, the step list and an empty [data-controls] slot; this component is
 * portalled into that slot). Elements with data-step="N" appear at step N and
 * are highlighted while it is current; data-until="M" hides them after step M.
 * Play advances automatically and is offered only when the learner has not
 * asked for reduced motion; Previous/Next and the arrow keys always work.
 * Elements with data-move travel into place when the learner moves to their
 * step (never on load, never under reduced motion, where they simply appear).
 */
export function StepDiagram({ root }: { root: HTMLElement }) {
  const total = Number(root.dataset.steps) || 1;
  const captions = Array.from(root.querySelectorAll(".step-diagram__all li"), (li) => li.textContent ?? "");
  const [step, setStep] = useState(1);
  const [playing, setPlaying] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const { t, locale, contentLang } = useI18n();
  // The controls are portalled into the (English) figure, so they name their own language in a translated interface.
  const uiLang = contentLang ? locale : undefined;

  const go = useCallback((next: number) => setStep(Math.min(total, Math.max(1, next))), [total]);

  // Reflect the current step in the SVG through data attributes styled in components.css.
  useEffect(() => {
    root.dataset.enhanced = "true";
    for (const el of root.querySelectorAll<SVGElement>("[data-step], [data-until]")) {
      const from = Number(el.dataset.step ?? 1);
      const until = el.dataset.until ? Number(el.dataset.until) : Infinity;
      el.dataset.stepState = step < from ? "future" : step > until ? "gone" : step === from && el.dataset.step ? "current" : "past";
    }
  }, [root, step]);

  // Movement: only after the learner changed the step, and never under reduced motion.
  const shownStep = useRef(step);
  const running = useRef<Animation[]>([]);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    for (const a of running.current) a.finish();
    running.current = reducedMotion ? [] : animateStep(root, step);
  }, [root, step, reducedMotion]);
  useEffect(() => () => running.current.forEach((a) => a.cancel()), []);

  // Playing: advance on a timer, stop at the end. Never runs under reduced motion.
  useEffect(() => {
    if (!playing || reducedMotion) return;
    if (step >= total) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep((s) => s + 1), PLAY_INTERVAL);
    return () => window.clearTimeout(timer);
  }, [playing, reducedMotion, step, total]);

  // Arrow keys anywhere in the figure, unless they are needed to scroll a cut-off figure.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const scroller = (e.target as HTMLElement).closest(".figure__scroll");
      if (scroller && scroller.scrollWidth > scroller.clientWidth) return;
      e.preventDefault();
      setPlaying(false);
      setStep((s) => Math.min(total, Math.max(1, s + (e.key === "ArrowRight" ? 1 : -1))));
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [root, total]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      for (const a of running.current) a.finish(); // Pause stops movement too: everything is shown where it belongs
    }
    else {
      if (step >= total) setStep(1);
      setPlaying(true);
    }
  };

  return (
    <>
      <p className="step-diagram__caption" aria-live="polite">
        <span className="sr-only" lang={uiLang}>{t("components.stepOfLabel", { step, total })}</span>
        <span lang={contentLang}>{captions[step - 1]}</span>
      </p>
      {/* aria-disabled, not disabled: a disabled button would drop keyboard focus at the first or last step. */}
      <button type="button" className="btn btn--small" lang={uiLang} onClick={() => { setPlaying(false); go(step - 1); }} aria-disabled={step === 1}>
        {t("components.stepPrevious")}
      </button>
      <button type="button" className="btn btn--small" lang={uiLang} onClick={() => { setPlaying(false); go(step + 1); }} aria-disabled={step === total}>
        {t("components.stepNext")}
      </button>
      {reducedMotion ? null : (
        <button type="button" className="btn btn--small btn--ghost" lang={uiLang} onClick={togglePlay}>
          {playing ? t("components.stepPause") : step >= total ? t("components.stepPlayAgain") : t("components.stepPlay")}
        </button>
      )}
      <span className="step-diagram__count" lang={uiLang} aria-hidden="true">
        {t("components.stepOf", { step, total })}
      </span>
    </>
  );
}
