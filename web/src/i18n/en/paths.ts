import type { Messages } from "../types.ts";

/** Learning paths: the list (/paths) and one path (/paths/:slug). */
export const paths = {
  title: "Learning paths",
  lede: "Curated routes through the tracks for a specific goal. You do not need all 18 tracks; pick the path that matches what you want to build.",
  loading: "Loading paths",
  routeLabel: "Tracks in order",
  totalHours: "{hours} in total, an estimate that varies with prior experience",
  loadingPath: "Loading path",
  whoFor: "Who it is for",
  tracks: "Tracks",
  estimatedTime: "Estimated time",
  route: "The route",
  lessonCount: { one: "{count} lesson", other: "{count} lessons" },
  outlineOnly: "Outline only",
  skippedByQuiz: "<tag>Skipped by quiz</tag> best score {score}% — <review>review the track anyway</review>",
  takeQuiz: "Know it already? <quiz>Take the {track} quiz</quiz> to skip ahead.",
  beforeStart: "Before you start",
  alreadyKnow: "If you already know some of this",
  capstone: "Capstone",
  planned: "Planned",
  lastReviewed: "Path last reviewed {date}.",
} as const satisfies Messages;
