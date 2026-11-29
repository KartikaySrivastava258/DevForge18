/**
 * Translation helpers (docs/translations.md).
 *
 *   npm run translations -- status [hi]        per track: lessons, translated, out of date; figures translated
 *   npm run translations -- figure <track>/<name>   the English words of a figure and the source_hash to record
 *
 * Exit code 0 always for status: it is a report. The content build enforces the rules.
 */
import { join } from "node:path";
import { loadContent } from "./lib/content-loader.ts";
import { loadMedia } from "./lib/media.ts";
import { figureSource, sourceHash } from "./lib/translations.ts";
import { readdirSync } from "node:fs";

const root = join(import.meta.dirname, "..", "content");
const [command = "status", arg] = process.argv.slice(2);

if (command === "figure") {
  if (!arg || !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(arg)) {
    console.error("Usage: npm run translations -- figure <track>/<name>");
    process.exit(2);
  }
  const tracks = new Set(readdirSync(join(root, "lessons")));
  const errors: string[] = [];
  const source = figureSource(loadMedia(root, tracks, errors), arg);
  if (!source) {
    console.error(`No figure or step-through ${arg}`);
    process.exit(1);
  }
  console.log(`# English words of ${arg}; start content/translations/<language>/media/${arg}.yaml with:\n`);
  console.log(`figure: ${arg}\nsource_hash: '${sourceHash(source)}'\n`);
  console.log(JSON.stringify(source, null, 2));
} else if (command === "status") {
  const language = arg ?? "hi";
  const { bundle, errors } = loadContent(root);
  if (!bundle) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  const translations = (bundle.lesson_translations ?? []).filter((t) => t.language === language);
  const tracks = [...new Set(bundle.lessons.map((l) => l.track))].sort();
  console.log(`# Lessons in ${language} (${new Date().toISOString().slice(0, 10)})\n`);
  console.log("| track | lessons | translated | out of date | reviewed | figures in English |\n|---|---:|---:|---:|---:|---:|");
  const total = [0, 0, 0, 0, 0];
  for (const track of tracks) {
    const t = translations.filter((x) => x.track === track);
    const row = [bundle.lessons.filter((l) => l.track === track).length, t.length, t.filter((x) => x.stale).length, t.filter((x) => x.status === "reviewed").length, t.reduce((n, x) => n + x.untranslated_figures.length, 0)];
    row.forEach((v, i) => (total[i] = (total[i] ?? 0) + v));
    console.log(`| ${track} | ${row.join(" | ")} |`);
  }
  console.log(`| TOTAL | ${total.join(" | ")} |`);
} else {
  console.error(`Unknown command "${command}" (status, figure)`);
  process.exit(2);
}
