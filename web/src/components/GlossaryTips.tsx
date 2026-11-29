import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { GlossaryTerm } from "../lib/types.ts";

/** Delay before a hover opens a definition, and before leaving it closes one (so the pointer can reach it). */
const HOVER_OPEN_MS = 300;
const HOVER_CLOSE_MS = 400;

interface Open {
  id: string;
  button: HTMLButtonElement;
  /** Opened by a click or a key, so it stays until dismissed; a hover-opened one closes when the pointer leaves. */
  pinned: boolean;
}

/**
 * Definitions for the glossary terms marked in a lesson (scripts/lib/glossary.ts renders each first occurrence as
 * `<span class="term-wrap"><button class="term" data-term="id">word</button></span>`). A toggletip:
 * - click, Enter or Space toggles the definition; it is announced through the page's live region and its links
 *   follow the button in the Tab order;
 * - hovering opens it after a short delay; the pointer can move onto it, and it stays while hovered
 *   (WCAG 1.4.13: dismissible, hoverable, persistent);
 * - Escape or a click elsewhere closes it, and Escape returns focus to the term.
 */
export function GlossaryTips({ root, terms, announce }: { root: RefObject<HTMLElement | null>; terms: GlossaryTerm[]; announce: (message: string) => void }) {
  const { t, rich, locale, contentLang } = useI18n();
  const [open, setOpen] = useState<Open | null>(null);
  const byId = useRef(new Map<string, GlossaryTerm>());
  byId.current = new Map(terms.map((t) => [t.id, t]));
  const timer = useRef<number | undefined>(undefined);
  const tipRef = useRef<HTMLSpanElement | null>(null);

  const clearTimer = () => window.clearTimeout(timer.current);
  const show = useCallback(
    (button: HTMLButtonElement, pinned: boolean) => {
      const term = byId.current.get(button.dataset.term ?? "");
      if (!term) return;
      setOpen((current) => (current?.button === button && current.pinned === pinned ? current : { id: term.id, button, pinned }));
      if (pinned) announce(`${term.term}: ${term.definition}`);
    },
    [announce],
  );
  const close = useCallback((returnFocus: boolean) => {
    setOpen((current) => {
      if (current && returnFocus) current.button.focus();
      return null;
    });
  }, []);

  // aria-expanded and aria-controls follow the open term.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    for (const b of el.querySelectorAll<HTMLButtonElement>("button.term")) {
      const isOpen = open?.button === b;
      b.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) b.setAttribute("aria-controls", `term-tip-${open.id}`);
      else b.removeAttribute("aria-controls");
    }
  }, [open, root]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const termButton = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLButtonElement>("button.term") : null);
    const inTip = (target: EventTarget | null) => target instanceof Node && !!tipRef.current?.contains(target);
    const onClick = (e: MouseEvent) => {
      const b = termButton(e.target);
      if (!b) return;
      clearTimer();
      if (open?.button === b && open.pinned) close(false); // a second click closes it
      else show(b, true);
    };
    const onOver = (e: MouseEvent) => {
      const b = termButton(e.target);
      if (b) {
        clearTimer();
        timer.current = window.setTimeout(() => show(b, false), HOVER_OPEN_MS);
      } else if (inTip(e.target)) clearTimer();
    };
    const onOut = (e: MouseEvent) => {
      const leaving = termButton(e.target) ?? (inTip(e.target) ? tipRef.current : null);
      if (!leaving || (e.relatedTarget instanceof Node && leaving.closest(".term-wrap")?.contains(e.relatedTarget))) return;
      clearTimer();
      timer.current = window.setTimeout(() => setOpen((current) => (current && !current.pinned ? null : current)), HOVER_CLOSE_MS);
    };
    el.addEventListener("click", onClick);
    el.addEventListener("mouseover", onOver);
    el.addEventListener("mouseout", onOut);
    return () => {
      el.removeEventListener("click", onClick);
      el.removeEventListener("mouseover", onOver);
      el.removeEventListener("mouseout", onOut);
      clearTimer();
    };
  }, [root, show, close, open]);

  // Escape closes (focus back to the term); a click or focus outside the term and its definition closes too.
  useEffect(() => {
    if (!open) return;
    const wrap = open.button.closest(".term-wrap");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      }
    };
    const onDown = (e: Event) => {
      if (!(e.target instanceof Node) || !wrap?.contains(e.target)) close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("focusin", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("focusin", onDown);
    };
  }, [open, close]);

  // Keep the definition on screen: shift it left when the term is near the right edge.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip) return;
    tip.style.left = "0px";
    const overflow = tip.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    if (overflow > 0) tip.style.left = `${-overflow}px`;
  }, [open]);

  if (!open) return null;
  const term = byId.current.get(open.id);
  const wrap = open.button.closest(".term-wrap");
  if (!term || !wrap) return null;
  return createPortal(
    // Portalled into the (English) lesson text, so the definition's own links name the interface language.
    <span className="term-tip" id={`term-tip-${term.id}`} ref={tipRef} lang={contentLang ? locale : undefined}>
      <strong className="term-tip__term" lang={contentLang}>{term.term}</strong>
      <span className="term-tip__def" lang={contentLang}>{term.definition}</span>
      <span className="term-tip__links">
        {term.lesson ? (
          <Link to={`/tracks/${term.lesson.track}/lessons/${term.lesson.id}`}>
            {rich("components.tipFrom", { title: <span lang={contentLang}>{term.lesson.title}</span> })}
          </Link>
        ) : null}
        <Link to={`/glossary#${term.id}`}>{t("components.tipGlossary")}</Link>
      </span>
    </span>,
    wrap,
    term.id,
  );
}
