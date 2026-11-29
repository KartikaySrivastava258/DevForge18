import type { Messages } from "../types.ts";

/** The track catalogue (/tracks) and its filters. */
export const tracks = {
  title: "Technology tracks",
  lede: "Eighteen tracks, grouped by the job they do in a system. Each one starts with a plain explanation and builds towards production practice.",
  linkGraph: "See how the tools connect",
  linkArchitectures: "Reference architectures",
  linkCapstones: "Capstone projects that combine them",
  filterGroup: "Filter tracks",
  filterLabel: "Filter tracks by name or purpose",
  filterPlaceholder: "Filter by name or purpose",
  levelLabel: "Starting level",
  anyLevel: "Any starting level",
  startsBeginner: "Starts at beginner",
  startsIntermediate: "Starts at intermediate",
  categoryLabel: "Category",
  allCategories: "All categories",
  loading: "Loading tracks",
  showing: "Showing {shown} of {total} tracks",
  noMatch: "No tracks match these filters",
  clearFilters: "Clear filters",
  lessonCount: { one: "{count} lesson", other: "{count} lessons" },
} as const satisfies Messages;
