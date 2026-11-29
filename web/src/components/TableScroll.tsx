import type { ReactNode } from "react";
import { useI18n } from "../lib/i18n.tsx";

/**
 * A wide table scrolls inside this box on a phone instead of widening the page. The box takes focus so keyboard
 * users can scroll it (WCAG 2.1.1; axe: scrollable-region-focusable), and its label says why.
 */
export function TableScroll({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label={t("common.tableScroll")}>
      {children}
    </div>
  );
}
