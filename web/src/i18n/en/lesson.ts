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
  translationDraft: "This lesson was translated by a machine, and no Hindi-speaking reviewer has checked it yet. Commands, output and figures are the same as in English; where the text is unclear, the English lesson is authoritative.",
  translationReviewed: "Translation reviewed by {name} on {date}.",
  translationStale: "The English lesson has changed since this translation was made, so parts of it may be out of date.",
  readEnglish: "Read the English original",
  readTranslation: "Read in {language}",
  notTranslated: "This lesson is not available in Hindi yet, so it is shown in English.",
  translationNote: "About this translation",
} as const satisfies Messages;
