import { translate } from "./i18n.tsx";

export { formatDate } from "./i18n.tsx";

const LEVEL = { beginner: "common.levelBeginner", intermediate: "common.levelIntermediate", advanced: "common.levelAdvanced" } as const;
export const levelLabel = (level: string): string =>
  level in LEVEL ? translate(LEVEL[level as keyof typeof LEVEL]) : level.charAt(0).toUpperCase() + level.slice(1);
export const hours = (h: { min: number; max: number }): string =>
  h.min === h.max ? translate("common.aboutHours", { n: h.min }) : translate("common.aboutHoursRange", { min: h.min, max: h.max });
const STATUS = { outline: "common.statusOutline", "in-progress": "common.statusInProgress", complete: "common.statusComplete" } as const;
/** The label for a track's status ("outline", "in-progress", "complete"). */
export const statusLabel = (status: string): string => (status in STATUS ? translate(STATUS[status as keyof typeof STATUS]) : status);
