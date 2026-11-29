import type { Messages } from "../types.ts";

/** Capstone projects: the list and one capstone. Rubric and section labels shared with mini-projects are in `project`. */
export const capstone = {
  pageTitle: "Capstone projects",
  loadingList: "Loading capstones",
  lede: "Larger team projects that combine several tracks into one working system, milestone by milestone.",
  projectTitle: "Project {letter} — {title}",
  listMeta: "{level} · about {hours} hours · {count} tracks",
  loading: "Loading capstone",
  crumb: "Project {letter}",
  meta: "Capstone · {level} · about {hours} hours · reviewed {date}",
  tracks: "Tracks: {tracks}",
  tracksAndPaths: "Tracks: {tracks} · the capstone of {paths}",
  architecture: "Target architecture",
  milestones: "Milestones",
  deliverables: "Deliverables",
  doneWhen: "Done when",
  buildsOn: "Builds on",
} as const satisfies Messages;
