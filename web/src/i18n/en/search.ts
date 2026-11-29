import type { Messages } from "../types.ts";

/** The search page (/search). */
export const search = {
  typeTrack: "Track",
  typePath: "Learning path",
  typeLesson: "Lesson",
  typeTopic: "Curriculum topic",
  title: "Search",
  titleQuery: "Search: {query}",
  intro: "Search tracks, curriculum topics, lessons and learning paths. Abbreviations such as k8s, pg and otel work.",
  loading: "Searching",
  noResults: "No results for “{query}”",
  noResultsHint: "Try a shorter term or a technology name, or <tracks>browse all tracks</tracks>.",
  resultCount: { one: "{count} result for “{query}”", other: "{count} results for “{query}”" },
} as const satisfies Messages;
