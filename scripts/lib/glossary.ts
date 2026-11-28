/**
 * The glossary (v1.1): content/glossary/<track>.yaml, one list of GlossaryEntrySchema entries per track.
 *
 * - Grounded: every entry cites a lesson and a quote that must appear word for word in it (ignoring Markdown
 *   emphasis and code marks, and line breaks), so definitions only restate verified lesson text.
 * - Marked in lessons: the first occurrence of a term (or an alias) in a lesson's prose becomes a toggletip
 *   button, only in lessons of the entry's track and of `also_in` (a Kafka "commit" is not a Git commit).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GlossaryEntrySchema, type CompiledGlossaryEntry } from "../../shared/content-schema.ts";
import { parseYaml } from "./yaml.ts";

export function loadGlossary(root: string, trackSlugs: Set<string>, errors: string[]): CompiledGlossaryEntry[] {
  const dir = join(root, "glossary");
  if (!existsSync(dir)) return [];
  const entries: CompiledGlossaryEntry[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort()) {
    const track = file.replace(/\.yaml$/, "");
    const rel = `glossary/${file}`;
    if (!trackSlugs.has(track)) {
      errors.push(`${rel}: no track with this slug`);
      continue;
    }
    let raw: unknown;
    try {
      raw = parseYaml(readFileSync(join(dir, file), "utf8"), rel);
    } catch (err) {
      errors.push(`${rel}: invalid YAML — ${(err as Error).message.split("\n")[0]}`);
      continue;
    }
    if (!Array.isArray(raw)) {
      errors.push(`${rel}: must be a list of terms`);
      continue;
    }
    raw.forEach((item, i) => {
      const parsed = GlossaryEntrySchema.safeParse(item);
      if (!parsed.success) {
        errors.push(...parsed.error.issues.map((issue) => `${rel}[${i}]: ${issue.path.join(".") || "(entry)"} — ${issue.message}`));
        return;
      }
      for (const t of parsed.data.also_in ?? []) if (!trackSlugs.has(t)) errors.push(`${rel}: ${parsed.data.id}: also_in names unknown track "${t}"`);
      entries.push({ ...parsed.data, track });
    });
  }
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.id)) errors.push(`glossary: duplicate id "${e.id}"`);
    ids.add(e.id);
  }
  // Within one track's lessons, a word may belong to one term only.
  const byTrackWord = new Map<string, string>();
  for (const e of entries) {
    for (const track of [e.track, ...(e.also_in ?? [])]) {
      for (const word of [e.term, ...(e.aliases ?? [])].map((w) => w.toLowerCase())) {
        const key = `${track}:${word}`;
        const other = byTrackWord.get(key);
        if (other && other !== e.id) errors.push(`glossary: "${word}" is both ${other} and ${e.id} in track ${track}`);
        byTrackWord.set(key, e.id);
      }
    }
  }
  return entries.sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));
}

/** Text without Markdown emphasis/code marks and with whitespace collapsed, for comparing quotes. */
export function plainText(markdown: string): string {
  return markdown.replace(/[*`_]/g, "").replace(/\s+/g, " ").trim();
}

/** Each entry's source lesson must exist, belong to the entry's track (or also_in), and contain the quote. */
export function checkGlossarySources(entries: CompiledGlossaryEntry[], lessonBodies: Map<string, { track: string; body: string }>, errors: string[]): void {
  const plain = new Map([...lessonBodies].map(([id, l]) => [id, { track: l.track, text: plainText(l.body) }]));
  for (const e of entries) {
    const lesson = plain.get(e.source.lesson);
    if (!lesson) {
      errors.push(`glossary/${e.track}.yaml: ${e.id}: source lesson "${e.source.lesson}" does not exist`);
      continue;
    }
    if (![e.track, ...(e.also_in ?? [])].includes(lesson.track)) errors.push(`glossary/${e.track}.yaml: ${e.id}: source lesson "${e.source.lesson}" is in track ${lesson.track}`);
    if (!lesson.text.includes(plainText(e.source.quote))) {
      errors.push(`glossary/${e.track}.yaml: ${e.id}: the quote does not appear word for word in lesson ${e.source.lesson} — "${e.source.quote.slice(0, 80)}…"`);
    }
  }
}

export interface GlossaryMatcher {
  /** Wraps the first not-yet-marked occurrence of each term in already-escaped HTML text. */
  mark(escapedText: string): string;
  /** Entry ids marked so far. */
  used(): string[];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A matcher for one lesson: only the entries of its track (or naming it in also_in). */
export function glossaryMatcher(entries: CompiledGlossaryEntry[], track: string): GlossaryMatcher {
  const relevant = entries.filter((e) => e.track === track || (e.also_in ?? []).includes(track));
  const words = relevant
    .flatMap((e) => [e.term, ...(e.aliases ?? [])].map((w) => ({ word: w, id: e.id })))
    .sort((a, b) => b.word.length - a.word.length); // longest first: "consumer group" before "consumer"
  const pattern = words.length ? new RegExp(`(?<![\\w-])(${words.map((w) => escapeRegExp(w.word)).join("|")})(?![\\w-])`, "gi") : null;
  const idOf = new Map(words.map((w) => [w.word.toLowerCase(), w.id]));
  const marked = new Set<string>();
  return {
    mark(escapedText) {
      if (!pattern || marked.size === relevant.length) return escapedText;
      return escapedText.replace(pattern, (match) => {
        const id = idOf.get(match.toLowerCase());
        if (!id || marked.has(id)) return match;
        marked.add(id);
        // The wrapper anchors the definition popup, which the lesson page inserts after the button.
        return `<span class="term-wrap"><button type="button" class="term" data-term="${id}" aria-expanded="false">${match}</button></span>`;
      });
    },
    used: () => [...marked],
  };
}
