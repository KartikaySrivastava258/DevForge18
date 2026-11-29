import type { Messages } from "../types.ts";

/** The glossary page (/glossary). The terms and definitions themselves are content and stay in English. */
export const glossary = {
  title: "Glossary",
  lead: "Short definitions of terms used in the lessons. Each one restates the lesson it comes from, so follow the link to see the term in context. In lessons, the first use of a term is a button that shows its definition.",
  loading: "Loading the glossary",
  filter: "Filter terms",
  count: "{count} terms",
  countFiltered: "{shown} of {total} terms",
  alsoWritten: "Also written: {aliases}.",
  fromLesson: "From the lesson “{title}”",
} as const satisfies Messages;
