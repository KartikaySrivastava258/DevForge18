import type { Messages } from "../types.ts";

/** A lesson's printable cheat sheet (/tracks/:slug/lessons/:id/cheat-sheet). */
export const cheatSheet = {
  title: "Cheat sheet",
  titleWith: "Cheat sheet: {title}",
  noteFailed: "Could not load your note.",
  loading: "Loading the cheat sheet",
  kicker: "DevForge 18 · {track} · cheat sheet",
  generated: "Generated from the lesson (version {version}, reviewed {date}). Full lesson: {link}",
  print: "Print or save as PDF",
  includeNote: "Include my note (private: shown and printed only here)",
  idea: "The idea",
  objectives: "You should be able to",
  commands: "Commands from the lesson",
  kindShell: "Shell",
  noCommands: "This lesson has no commands to run.",
  noCommandsDocs: "This lesson has no commands to run (it is checked against the official documentation).",
  order: "In the order the lesson runs them.",
  orderOmitted: "In the order the lesson runs them; {count} setup and helper lines are left out (see the lesson).",
  mistakes: "Common mistakes",
  terms: "Terms",
  myNote: "My note",
  loadingNote: "Loading your note…",
  noNote: "You have no note on this lesson yet. <write>Write one in the lesson.</write>",
} as const satisfies Messages;
