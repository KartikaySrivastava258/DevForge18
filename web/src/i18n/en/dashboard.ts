import type { Messages } from "../types.ts";

/** My progress: the signed-in learner's dashboard. */
export const dashboard = {
  title: "My progress",
  signedInAs: "Signed in as {name}. A lesson counts as complete only after you pass its self-check.",
  statCompleted: "lessons completed",
  statInProgress: "in progress",
  statPublished: "published so far",
  recentActivity: "Recent activity",
  nothingYet: "Nothing yet. Open a lesson to start, for example {lesson}.",
  completedOn: "Completed {date}",
  inProgress: "In progress",
  tracksWithLessons: "Tracks with lessons",
  trackProgress: "{track} progress",
  tracksAppear: "Tracks appear here once their first lesson is published.",
  savedForLater: "Saved for later",
  savedEmpty: "Use “Save” on any track, lesson or path to keep it here.",
  noLongerAvailable: "{id} (no longer available)",
  typeTrack: "track",
  typeLesson: "lesson",
  typePath: "path",
  myNotes: "My notes",
  notesEmpty: "Notes you write under a lesson appear here. Only you can see them.",
} as const satisfies Messages;
