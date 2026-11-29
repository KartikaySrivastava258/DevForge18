import type { Messages } from "../types.ts";

/** The relationship graph of the 18 tools and the integration guides. */
export const graph = {
  title: "How the tools connect",
  loading: "Loading the relationship graph",
  lede: "Each line joins two tools that are used together. {withGuide} of the {total} connections have an integration guide with lessons that practise both tools — the solid lines.",
  highlightPath: "Highlight a learning path",
  showOne: "Show one tool's connections",
  allTools: "All tools",
  diagramLabel: "Diagram of how the tools connect",
  diagramDescription: "{nodes} tools arranged in a circle with {edges} lines between related tools. The same information is in the list below the picture.",
  pair: "{a} and {b}",
  allConnections: "All connections",
  colTools: "Tools",
  colWhy: "Why they are used together",
  colGuide: "Integration guide",
  notYet: "Not yet",

  loadingIntegration: "Loading the integration",
  integrationMeta: "{from} → {to} · reviewed {date}",
  flowLabel: "What passes between them:",
  steps: "How it fits together",
  pitfalls: "Common mistakes",
  practise: "Practise it",
  kindLesson: "Lesson: {title}",
  kindLab: "Lab: {title}",
  kindProject: "Mini-project: {title}",
} as const satisfies Messages;
