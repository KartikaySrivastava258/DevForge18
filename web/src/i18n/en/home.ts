import type { Messages } from "../types.ts";

/** The home page: hero, facts, system map and learning paths. */
export const home = {
  heroLine1: "Learn the tools.",
  heroLine2: "Understand the systems.",
  heroLine3: "Build like an engineer.",
  heroIntro:
    "Eighteen industry technologies, taught the way they are used: as parts of one system. Start from a plain-language explanation, see how each tool connects to the others, then practise.",
  factTracks: "technology tracks",
  factPaths: "learning paths",
  factLessons: { one: "published lesson", other: "published lessons" },
  phasesNote: "DevForge is built in phases. Every track has its full curriculum outline; lessons, labs and projects are published as they pass review.",
  continueLearning: "<strong>Continue where you left off:</strong> {lesson}",
  mapTitle: "How the 18 tracks connect",
  browseCatalogue: "Browse the catalogue",
  loadingMap: "Loading the system map",
  pathsTitle: "Choose a learning path",
  allPaths: "All paths",
  pathSummary: "{tracks} tracks, about {min}–{max} hours",
} as const satisfies Messages;
