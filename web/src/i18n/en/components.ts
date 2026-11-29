import type { Messages } from "../types.ts";

/** Shared lesson components: step-throughs, self-checks, notes, videos, glossary tips and the system map. */
export const components = {
  // StepDiagram
  stepOfLabel: "Step {step} of {total}: ",
  stepOf: "Step {step} of {total}",
  stepPrevious: "Previous",
  stepNext: "Next",
  stepPlay: "Play",
  stepPlayAgain: "Play again",
  stepPause: "Pause",

  // SelfCheck
  checkTitle: "Check your understanding",
  checkIntro:
    "Answer every question. The lesson counts as complete only when all answers are right. A wrong answer shows no hint, so re-read the relevant section and try again.",
  checkUnanswered: "Answer all {total} questions first ({left} left).",
  checkFailed: "Could not check your answers. Try again.",
  checkCorrect: "<strong>Correct.</strong> {explanation}",
  checkNotQuite: "<strong>Not quite.</strong> Revisit the lesson and choose again.",
  checkComplete: "<strong>Lesson complete.</strong> It now counts towards your progress. <link>See your progress</link>",
  checkAllCorrect: "<strong>All correct.</strong> <signin>Sign in</signin> or <register>create an account</register> to record completed lessons.",
  checkScore: "{correct} of {total} correct.",
  checkScoreSaved: "{correct} of {total} correct. Your best score is saved.",
  checkChecking: "Checking…",
  checkAgain: "Check again",
  checkAnswers: "Check answers",

  // LessonNotes
  notesTitle: "My notes",
  notesSignIn: "<link>Sign in</link> to keep private notes on this lesson.",
  noteLabel: "Your note on this lesson",
  noteHelp: "Private: only you can see it, not your teachers or administrators. Included in your data export.",
  noteCount: "{length} / {max} characters",
  noteCountSaved: "{length} / {max} characters · saved {date}",
  noteCountUnsaved: "{length} / {max} characters · not saved yet",
  noteSavedAt: "Note saved at {time}.",
  noteDeleted: "Note deleted.",
  noteLoadFailed: "Could not load your note.",
  noteSaveFailed: "Could not save your note. Try again.",
  noteSaving: "Saving…",
  noteSave: "Save note",
  noteDelete: "Delete note",

  // LessonVideos
  videosHeading: { one: "Video", other: "Videos" },
  videoFrameTitle: "Video: {title}",
  videoPlay: "Play video: {title}",
  videoPlayNote: "{duration} · loads the player from youtube-nocookie.com",
  videoMeta: "{creator} · {duration} · {captions} · watched in full by a reviewer on {date} · <link>open on YouTube</link>",
  videoCaptionsHuman: "captions written by people",
  videoCaptionsAuto: "automatic captions only",
  videoCaptionsNone: "no captions",
  videoShows: "<strong>What the video shows:</strong> {summary}",

  // GlossaryTips
  tipFrom: "From: {title}",
  tipGlossary: "Glossary",

  // SystemMap
  mapColPlan: "Plan & code",
  mapColBuild: "Build & deliver",
  mapColRun: "Run & route",
  mapColData: "Data & events",
  mapColApis: "APIs & automation",
  mapColAi: "AI & ML",
  mapColObserve: "Observe",
  mapDescription:
    "Diagram of the 18 tracks grouped by role. Each technology is a link; focusing one lists how it connects to the others in the panel beside the diagram.",
  mapLabel: "How the 18 tracks connect",
  mapNodeLabel: "Track {number}: {title}",
  mapTrack: "Track {number}",
  mapConnectsTo: "Connects to",
  mapIdleTitle: "Nothing here works alone",
  mapIdleText: "Point at a technology, or tab to it, to see what it connects to and why. Every line on the map has an explanation behind it.",
  mapIdleHint: "Select a technology to open its track.",
} as const satisfies Messages;
