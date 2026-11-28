/**
 * Media coverage per track (REMAINING_WORK.md §4.2): for every lesson's "How it works" section, does it have a
 * figure, a step-through (a process the learner can follow step by step) and an animation (a step-through
 * whose figure moves elements with data-move)?
 *
 *   npm run media:coverage            # table per track, then the lessons still missing something
 *   npm run media:coverage -- --json  # the same as JSON
 *
 * Exit code 0 always: this is a report. The content build enforces the rules once they are met everywhere.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { splitFrontMatter } from "./lib/front-matter.ts";
import { loadMedia } from "./lib/media.ts";

const root = join(import.meta.dirname, "..");
const content = join(root, "content");

export interface LessonMedia {
  track: string;
  lesson: string;
  figures: number;
  stepThroughs: string[];
  animated: string[];
}

/** The "## How it works" section of a lesson body, up to the next "## " heading outside code fences. */
export function howItWorks(body: string): string {
  const lines = body.split("\n");
  let inFence = false;
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence) continue;
    if (/^## /.test(line)) {
      if (start >= 0) return lines.slice(start, i).join("\n");
      if (/^## How it works\b/.test(line)) start = i + 1;
    }
  }
  return start >= 0 ? lines.slice(start).join("\n") : "";
}

export function lessonMedia(track: string, lesson: string, body: string, animatedFigures: Set<string>): LessonMedia {
  const section = howItWorks(body);
  const stepThroughs = [...section.matchAll(/^```diagram\s+steps=(\S+)/gm)].map((m) => m[1] as string);
  return {
    track,
    lesson,
    figures: [...section.matchAll(/!\[[^\]]*\]\(media:[^)]+\)/g)].length + stepThroughs.length,
    stepThroughs,
    animated: stepThroughs.filter((ref) => animatedFigures.has(ref)),
  };
}

if (import.meta.main) {
  const tracks = readdirSync(join(content, "lessons")).sort();
  const errors: string[] = [];
  const media = loadMedia(content, new Set(tracks), errors);
  const animatedFigures = new Set([...media.diagrams.values()].filter((d) => d.figure.svg.moves > 0).map((d) => d.key));
  const rows: LessonMedia[] = [];
  for (const track of tracks) {
    for (const file of readdirSync(join(content, "lessons", track)).filter((f) => f.endsWith(".md")).sort()) {
      const split = splitFrontMatter(readFileSync(join(content, "lessons", track, file), "utf8"));
      rows.push(lessonMedia(track, file.replace(/\.md$/, ""), split?.body ?? "", animatedFigures));
    }
  }
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(rows, null, 2));
    process.exit(0);
  }
  const head = ["track", "lessons", "with figure", "with step-through", "with animation"];
  const table = tracks.map((t) => {
    const r = rows.filter((x) => x.track === t);
    return [t, r.length, r.filter((x) => x.figures > 0).length, r.filter((x) => x.stepThroughs.length > 0).length, r.filter((x) => x.animated.length > 0).length];
  });
  table.push(["TOTAL", rows.length, rows.filter((x) => x.figures > 0).length, rows.filter((x) => x.stepThroughs.length > 0).length, rows.filter((x) => x.animated.length > 0).length]);
  console.log(`# Media coverage of "How it works" sections (${new Date().toISOString().slice(0, 10)})\n`);
  console.log(`| ${head.join(" | ")} |\n|${head.map((_, i) => (i ? "---:" : "---")).join("|")}|`);
  for (const r of table) console.log(`| ${r.join(" | ")} |`);
  const noSteps = rows.filter((r) => !r.stepThroughs.length);
  console.log(`\nLessons whose "How it works" has no step-through (${noSteps.length}):`);
  for (const r of noSteps) console.log(`- ${r.track}/${r.lesson}`);
  if (errors.length) console.log(`\n(${errors.length} media validation errors; run npm run content:build)`);
}
