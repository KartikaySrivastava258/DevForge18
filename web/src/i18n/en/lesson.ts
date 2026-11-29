import type { Messages } from "../types.ts";

/** A lesson's page (/tracks/:slug/lessons/:id): the frame around the lesson text. */
export const lesson = {
  loading: "Loading lesson",
  contents: "Lesson contents",
  inThisLesson: "In this lesson",
  checkUnderstanding: "Check your understanding",
  reviewed: "Reviewed {date}",
  cheatSheet: "Cheat sheet",
  verifiedExecuted: "Tested commands.",
  verifiedPending: "Automated test pending.",
  verifiedDocs: "Checked against official documentation.",
  objectives: "By the end you will be able to",
  resources: "Resources",
  navigation: "Lesson navigation",
  previous: "Previous lesson",
  backToTrack: "Back to track",
  next: "Next lesson",
  endOfLessons: "End of published lessons",
  fullCurriculum: "See the full curriculum",
} as const satisfies Messages;
