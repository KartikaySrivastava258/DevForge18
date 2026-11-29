import { levelLabel } from "../lib/format.ts";
import { useI18n } from "../lib/i18n.tsx";

export function LevelTag({ level }: { level: string }) {
  useI18n(); // re-render on a language switch
  return <span className={`tag tag--${level}`}>{levelLabel(level)}</span>;
}

const MODE_LABEL = { local: "common.modeLocal", simulation: "common.modeSimulation", "read-through": "common.modeReadThrough" } as const;

export function ModeTag({ mode }: { mode: string | undefined }) {
  const { t } = useI18n();
  if (!mode) return null;
  return <span className={`tag${mode === "simulation" ? " tag--sim" : ""}`}>{mode in MODE_LABEL ? t(MODE_LABEL[mode as keyof typeof MODE_LABEL]) : mode}</span>;
}
