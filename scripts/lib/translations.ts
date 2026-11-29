/**
 * Translated lessons (REMAINING_WORK.md §10, docs/translations.md).
 *
 *   content/translations/<language>/lessons/<track>/<lesson>.md   the lesson in that language
 *   content/translations/<language>/media/<track>/<name>.yaml      a figure's words in that language
 *
 * The same validation rules as the English lessons apply, and a translation must keep everything that is not prose
 * exactly as in English: every code block (so run blocks and their expected output are the ones the tests
 * execute), every piece of inline code, every link target, every figure, step-through and simulation, the heading
 * levels and the tables' shapes. The self-check keeps its question and option ids and order, so grading is
 * unchanged. Headings keep the English ids, so links to #sections work in every language.
 *
 * When the English lesson changes (a higher content_version), a translation that still matches its structure is
 * published marked out of date; one that no longer matches is left out with a warning, and learners get the English
 * lesson. A figure translation whose English words changed (source_hash) is ignored: its English words are shown.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { Marked, type Token, type Tokens } from "marked";
import {
  FigureTranslationSchema,
  LessonTranslationMetaSchema,
  TRANSLATION_LANGUAGES,
  type CompiledLesson,
  type CompiledLessonTranslation,
  type FigureTranslation,
  type Simulation,
  type TranslationLanguage,
} from "../../shared/content-schema.ts";
import { splitFrontMatter } from "./front-matter.ts";
import { renderMarkdown } from "./markdown.ts";
import { mediaResolver, type FigureText, type MediaLibrary } from "./media.ts";
import { HINDI_LABELS, type RenderLabels } from "./render-labels.ts";
import { parseYaml } from "./yaml.ts";

const LABELS: Record<TranslationLanguage, RenderLabels> = { hi: HINDI_LABELS };
const SCRIPT: Record<TranslationLanguage, RegExp> = { hi: /[ऀ-ॿ]/ };

/** The English words of a figure that a translation translates, and their hash. */
export function figureSource(lib: MediaLibrary, key: string): { title?: string; alt: string; caption: string; steps?: string[] } | undefined {
  const diagram = lib.diagrams.get(key);
  if (diagram) return { title: diagram.def.title, alt: diagram.figure.meta.alt, caption: diagram.figure.meta.caption, steps: diagram.def.steps.map((s) => s.caption) };
  const figure = lib.figures.get(key);
  return figure ? { alt: figure.meta.alt, caption: figure.meta.caption } : undefined;
}

export function sourceHash(source: object): string {
  return createHash("sha256").update(JSON.stringify(source)).digest("hex").slice(0, 12);
}

/** What a translation must keep exactly as in English. */
export interface Structure {
  code: string[];
  inlineCode: string[];
  links: string[];
  images: string[];
  headings: number[];
  tables: string[];
}

export function structureOf(markdown: string): Structure {
  const s: Structure = { code: [], inlineCode: [], links: [], images: [], headings: [], tables: [] };
  const marked = new Marked({ gfm: true });
  const tokens = marked.lexer(markdown);
  marked.walkTokens(tokens, (t: Token) => {
    if (t.type === "code") s.code.push(`${(t as Tokens.Code).lang ?? ""}\n${(t as Tokens.Code).text}`);
    else if (t.type === "codespan") s.inlineCode.push((t as Tokens.Codespan).text);
    else if (t.type === "link") s.links.push((t as Tokens.Link).href);
    else if (t.type === "image") s.images.push((t as Tokens.Image).href);
    else if (t.type === "heading") s.headings.push((t as Tokens.Heading).depth);
    else if (t.type === "table") s.tables.push(`${(t as Tokens.Table).header.length}x${(t as Tokens.Table).rows.length}`);
  });
  s.inlineCode.sort();
  s.links.sort();
  return s;
}

/** Differences between an English lesson and its translation, as readable problems (empty when they match). */
export function compareStructure(english: Structure, translated: Structure): string[] {
  const problems: string[] = [];
  const firstDifference = (a: string[], b: string[]) => {
    const i = a.findIndex((x, n) => x !== b[n]);
    return i === -1 ? a.length : i;
  };
  if (english.code.join("\u0000") !== translated.code.join("\u0000")) {
    const i = firstDifference(english.code, translated.code);
    problems.push(
      `code blocks differ from English (English has ${english.code.length}, the translation ${translated.code.length}; the first difference is block ${i + 1}: ${JSON.stringify((english.code[i] ?? "(none)").slice(0, 60))}) — code, run blocks and output must be copied unchanged`,
    );
  }
  const multiset = (what: string, a: string[], b: string[]) => {
    const count = (xs: string[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());
    const ca = count(a);
    const cb = count(b);
    const missing = [...ca].filter(([x, n]) => (cb.get(x) ?? 0) < n).map(([x]) => x);
    const extra = [...cb].filter(([x, n]) => (ca.get(x) ?? 0) < n).map(([x]) => x);
    if (missing.length || extra.length) {
      problems.push(`${what} differ from English${missing.length ? `; missing: ${missing.slice(0, 5).map((x) => JSON.stringify(x)).join(", ")}` : ""}${extra.length ? `; not in English: ${extra.slice(0, 5).map((x) => JSON.stringify(x)).join(", ")}` : ""}`);
    }
  };
  multiset("inline code spans", english.inlineCode, translated.inlineCode);
  multiset("link targets", english.links, translated.links);
  if (english.images.join() !== translated.images.join()) problems.push(`figures differ from English (expected ${english.images.join(", ") || "none"}, in this order)`);
  if (english.headings.join() !== translated.headings.join()) problems.push(`heading levels differ from English (English: ${english.headings.join(" ")}; translation: ${translated.headings.join(" ")})`);
  if (english.tables.join() !== translated.tables.join()) problems.push(`tables differ from English in number or shape (columns x rows: ${english.tables.join(", ") || "none"})`);
  return problems;
}

function mediaImages(markdown: string): { href: string; alt: string; caption: string | null }[] {
  const out: { href: string; alt: string; caption: string | null }[] = [];
  const marked = new Marked({ gfm: true });
  marked.walkTokens(marked.lexer(markdown), (t: Token) => {
    if (t.type === "image" && (t as Tokens.Image).href.startsWith("media:")) out.push({ href: (t as Tokens.Image).href, alt: (t as Tokens.Image).text, caption: (t as Tokens.Image).title ?? null });
  });
  return out;
}

function walk(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
    });
}

export interface TranslationInput {
  root: string;
  lessons: CompiledLesson[];
  /** English lesson bodies by lesson id. */
  bodies: Map<string, string>;
  media: MediaLibrary;
  simulations: Map<string, Simulation>;
}

export function loadLessonTranslations(input: TranslationInput, errors: string[], warnings: string[]): CompiledLessonTranslation[] {
  const { root, lessons, bodies, media, simulations } = input;
  const dir = join(root, "translations");
  const out: CompiledLessonTranslation[] = [];
  if (!existsSync(dir)) return out;
  for (const language of readdirSync(dir).sort()) {
    if (!(TRANSLATION_LANGUAGES as readonly string[]).includes(language)) {
      errors.push(`translations/${language}: unknown language (expected one of ${TRANSLATION_LANGUAGES.join(", ")})`);
      continue;
    }
    const lang = language as TranslationLanguage;
    const script = SCRIPT[lang];

    // ---- Figures ----
    const figures = new Map<string, FigureText>();
    const staleFigures = new Set<string>();
    for (const file of walk(join(dir, lang, "media"), ".yaml")) {
      const rel = relative(root, file);
      let raw: unknown;
      try {
        raw = parseYaml(readFileSync(file, "utf8"), file);
      } catch (err) {
        errors.push(`${rel}: ${(err as Error).message.split("\n")[0]}`);
        continue;
      }
      const parsed = FigureTranslationSchema.safeParse(raw);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) errors.push(`${rel}: ${issue.path.join(".") || "(root)"}: ${issue.message}`);
        continue;
      }
      const t: FigureTranslation = parsed.data;
      const expectedKey = relative(join(dir, lang, "media"), file).replace(/\.yaml$/, "");
      if (t.figure !== expectedKey) errors.push(`${rel}: figure must be "${expectedKey}" (its path)`);
      if (t.language !== lang) errors.push(`${rel}: language must be "${lang}" (its folder)`);
      const source = figureSource(media, t.figure);
      if (!source) {
        errors.push(`${rel}: no figure or step-through ${t.figure} in content/media`);
        continue;
      }
      if (Boolean(source.steps) !== Boolean(t.steps) || (source.steps && t.steps?.length !== source.steps.length)) {
        errors.push(`${rel}: needs ${source.steps ? `exactly ${source.steps.length} steps, like content/media/${t.figure}.steps.yaml` : "no steps (the figure is not a step-through)"}`);
        continue;
      }
      if (Boolean(source.title) !== Boolean(t.title)) errors.push(`${rel}: ${source.title ? "needs the step-through's title" : "has a title, but the figure is not a step-through"}`);
      for (const text of [t.title, t.alt, t.caption, ...(t.steps ?? [])]) if (text !== undefined && !script.test(text)) errors.push(`${rel}: "${text.slice(0, 40)}" is not in ${lang}`);
      if (t.source_hash !== sourceHash(source)) {
        warnings.push(`${rel}: the English words changed since this translation (source_hash ${t.source_hash}, now ${sourceHash(source)}); the English words are shown until it is updated`);
        staleFigures.add(t.figure);
        continue;
      }
      figures.set(t.figure, { ...(t.title ? { title: t.title } : {}), alt: t.alt, caption: t.caption, ...(t.steps ? { steps: t.steps } : {}) });
    }

    // ---- Lessons ----
    const byId = new Map(lessons.map((l) => [l.id, l]));
    for (const file of walk(join(dir, lang, "lessons"), ".md")) {
      const rel = relative(root, file);
      const split = splitFrontMatter(readFileSync(file, "utf8"));
      if (!split) {
        errors.push(`${rel}: missing YAML front matter (--- ... ---)`);
        continue;
      }
      let raw: unknown;
      try {
        raw = parseYaml(split.frontMatter, file);
      } catch (err) {
        errors.push(`${rel}: invalid front matter — ${(err as Error).message.split("\n")[0]}`);
        continue;
      }
      const parsed = LessonTranslationMetaSchema.safeParse(raw);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) errors.push(`${rel}: ${issue.path.join(".") || "(root)"}: ${issue.message}`);
        continue;
      }
      const meta = parsed.data;
      const english = byId.get(meta.lesson);
      if (`${meta.lesson}.md` !== basename(file)) errors.push(`${rel}: lesson must match the file name`);
      if (meta.language !== lang) errors.push(`${rel}: language must be "${lang}" (its folder)`);
      if (!english) {
        errors.push(`${rel}: no English lesson "${meta.lesson}"`);
        continue;
      }
      if (meta.track !== english.track || relative(join(dir, lang, "lessons"), file) !== `${english.track}/${english.id}.md`) {
        errors.push(`${rel}: must be translations/${lang}/lessons/${english.track}/${english.id}.md with track "${english.track}"`);
        continue;
      }
      if (meta.translates_version > english.content_version) {
        errors.push(`${rel}: translates_version ${meta.translates_version} is newer than the English lesson (content_version ${english.content_version})`);
        continue;
      }
      const stale = meta.translates_version < english.content_version;
      const problems: string[] = [];
      const englishBody = bodies.get(english.id) ?? "";
      problems.push(...compareStructure(structureOf(englishBody), structureOf(split.body)));
      if (meta.learning_objectives.length !== english.learning_objectives.length) problems.push(`needs ${english.learning_objectives.length} learning objectives, like the English lesson`);
      const checks = english.self_check.map((q) => `${q.id}:${q.options.map((o) => o.id).join("")}`).join(" ");
      const got = meta.self_check.map((q) => `${q.id}:${q.options.map((o) => o.id).join("")}`).join(" ");
      if (checks !== got) problems.push(`self_check must keep the English question ids and option ids in order (${checks})`);
      // Options may be pure names or commands ("git rebase"); prompts, explanations and objectives must be translated.
      for (const q of meta.self_check) for (const text of [q.prompt, q.explanation]) if (!script.test(text)) problems.push(`self_check ${q.id}: "${text.slice(0, 40)}" is not in ${lang}`);
      for (const o of meta.learning_objectives) if (!script.test(o)) problems.push(`learning objective "${o.slice(0, 40)}" is not in ${lang}`);
      if (!script.test(meta.title)) problems.push(`title "${meta.title}" is not in ${lang}`);
      // A figure written ![](media:…) with no alt text takes its words from the figure's translation file; words
      // written inline must be in the target script.
      for (const img of mediaImages(split.body)) {
        if ((img.alt && !script.test(img.alt)) || (img.caption && !script.test(img.caption))) problems.push(`figure ${img.href}: its alt text and caption must be in ${lang}`);
      }
      const englishWords = englishBody.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
      const scriptChars = (split.body.replace(/```[\s\S]*?```/g, " ").match(new RegExp(script.source, "g")) ?? []).length;
      if (scriptChars < englishWords) problems.push(`the body is mostly not in ${lang}`);

      if (problems.length) {
        if (stale) {
          warnings.push(`${rel}: left out — the English lesson changed (content_version ${english.content_version}, translated from ${meta.translates_version}) and the translation no longer matches it: ${problems[0]}`);
        } else {
          for (const p of problems) errors.push(`${rel}: ${p}`);
        }
        continue;
      }

      const headingIds = [...english.html.matchAll(/<h[1-6] id="([^"]+)"/g)].map((m) => m[1] as string);
      const untranslated = new Set<string>();
      const rendered = renderMarkdown(split.body, {
        labels: LABELS[lang],
        headingIds,
        media: mediaResolver(media, new Set(), simulations, {
          labels: LABELS[lang],
          figureText: (key) => {
            const text = figures.get(key);
            if (!text) untranslated.add(key);
            return text;
          },
        }),
      });
      for (const p of rendered.problems) errors.push(`${rel}: ${p}`);
      // Figures written with ![alt](media:…) carry their translated words in the Markdown itself.
      for (const img of mediaImages(split.body)) if (img.alt) untranslated.delete(img.href.replace(/^media:/, "").replace(/\.svg$/, ""));
      if (stale) warnings.push(`${rel}: translated from content_version ${meta.translates_version}; the English lesson is now ${english.content_version} — shown marked out of date`);
      for (const key of untranslated) if (!staleFigures.has(key)) warnings.push(`${rel}: figure ${key} has no ${lang} translation (content/translations/${lang}/media/${key}.yaml); its English words are shown`);
      out.push({
        lesson: english.id,
        track: english.track,
        language: lang,
        status: meta.status,
        translated_by: meta.translated_by,
        translated_on: meta.translated_on,
        ...(meta.reviewed_by ? { reviewed_by: meta.reviewed_by, reviewed_on: meta.reviewed_on } : {}),
        translates_version: meta.translates_version,
        stale,
        title: meta.title,
        learning_objectives: meta.learning_objectives,
        self_check: meta.self_check,
        html: rendered.html,
        toc: rendered.toc,
        word_count: rendered.wordCount,
        untranslated_figures: [...untranslated].sort(),
      });
    }
  }
  return out;
}
