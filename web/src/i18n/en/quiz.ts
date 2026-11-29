import type { Messages } from "../types.ts";

/** A track's quiz (/tracks/:slug/quiz): question controls, grading and results. */
export const quiz = {
  commandOutput: "Command and its output",
  selectAll: "Select all that apply.",
  orderHint: "Put these in order, first at the top, with the buttons.",
  moveUp: "Move \"{item}\" up",
  moveDown: "Move \"{item}\" down",
  choose: "Choose…",
  loading: "Loading quiz",
  crumb: "Quiz",
  meta: "{questions} questions · pass mark {pass}% · reviewed {date}",
  answerAll: "Answer all {total} questions first ({left} left).",
  gradeFailed: "Could not grade the quiz. Try again.",
  correct: "Correct.",
  notQuiteReview: "<strong>Not quite.</strong> Revisit {lesson} and try again.",
  notQuite: "<strong>Not quite.</strong> Revisit the lesson and try again.",
  resultPassed: "{correct} of {total} correct ({score}%) — passed.",
  resultNotPassed: "{correct} of {total} correct ({score}%) — not passed yet.",
  savedPassed: "On learning paths this track now shows as skippable.",
  savedNotPassed: "Your attempt is saved; revisit the lessons linked above and try again.",
  signInToSave: "<signin>Sign in</signin> to save your result.",
  left: "{left} question(s) left.",
  grading: "Grading…",
  gradeAgain: "Grade again",
  grade: "Grade my answers",
} as const satisfies Messages;
