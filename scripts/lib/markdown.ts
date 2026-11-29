/**
 * Build-time Markdown → HTML rendering for lessons.
 *
 * Security model: lesson Markdown is authored in this repository and reviewed
 * through pull requests, but we still treat it defensively:
 *   - raw HTML in Markdown is escaped (rendered as visible text), never passed through;
 *   - links are restricted to https:, http:, mailto:, relative paths and #anchors;
 *   - images are restricted to https: and relative paths;
 *   - media: figures and ```diagram step-throughs are resolved by the content
 *     loader (scripts/lib/media.ts), whose SVGs pass a strict allowlist;
 *   - code is highlighted with highlight.js, which escapes its input.
 * Because the output is produced at build time, no Markdown parser ships to the browser.
 */
import { Marked, type Token, type Tokens } from "marked";
import { ENGLISH_LABELS, type RenderLabels } from "./render-labels.ts";
import type { GlossaryMatcher } from "./glossary.ts";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import groovy from "highlight.js/lib/languages/groovy";
import ini from "highlight.js/lib/languages/ini";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import nginx from "highlight.js/lib/languages/nginx";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import yaml from "highlight.js/lib/languages/yaml";

const LANGUAGES = { bash, dockerfile, groovy, ini, javascript, json, nginx, plaintext, python, sql, typescript, yaml } as const;
for (const [name, def] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, def);
const ALIASES: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  console: "bash",
  powershell: "plaintext",
  ps1: "plaintext",
  text: "plaintext",
  txt: "plaintext",
  js: "javascript",
  ts: "typescript",
  yml: "yaml",
  toml: "ini",
  hcl: "plaintext",
  py: "python",
  docker: "dockerfile",
  jenkinsfile: "groovy",
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/<[^>]*>/g, "")
      .replace(/&[a-z0-9#]+;/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section"
  );
}

export function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed.startsWith("#") || trimmed.startsWith("/")) return !trimmed.startsWith("//");
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return /^(https?|mailto):/i.test(trimmed);
  return true; // relative path such as ../other-lesson
}

export interface RenderResult {
  html: string;
  toc: { id: string; text: string }[];
  wordCount: number;
  /** Problems with media references; the content loader turns them into build errors. */
  problems: string[];
  /** Number of figures and step-throughs rendered. */
  figures: number;
  /** Glossary entries marked in the prose (first occurrence each). */
  terms: string[];
}

/** Turns media references into HTML; it throws an Error explaining any bad reference. */
export interface MediaResolver {
  figure(ref: string, alt: string, caption: string | null): string;
  stepDiagram(ref: string): string;
  /** An embedded simulation: ```simulation <id> [scenario=<scenario-id>] */
  simulation(id: string, scenario: string | null): string;
}

const isMediaImage = (t: Token) => t.type === "image" && (t as Tokens.Image).href.startsWith("media:");

export interface RenderOptions {
  media?: MediaResolver;
  glossary?: GlossaryMatcher;
  /** Interface words written into the HTML; English unless a translation is rendered. */
  labels?: RenderLabels;
  /**
   * Heading ids to use in order instead of ids made from the heading text. A translation keeps the English
   * lesson's ids, so links to #how-it-works and the like work in every language.
   */
  headingIds?: string[];
}

export function renderMarkdown(source: string, options: RenderOptions = {}): RenderResult {
  const labels = options.labels ?? ENGLISH_LABELS;
  let headingIndex = 0;
  // In a translation, code stays as written (commands, names, output): mark it English for screen readers.
  const codeLang = labels.lang === "en" ? "" : ' lang="en"';
  const toc: { id: string; text: string }[] = [];
  // Glossary terms are marked in prose only: never inside headings (they are navigation targets), links (a
  // button inside a link is invalid and confusing) or bold text (where a lesson defines the term itself).
  // Code is a separate token, so it is never touched.
  let noTerms = 0;
  const inline = (render: () => string): string => {
    noTerms++;
    try {
      return render();
    } finally {
      noTerms--;
    }
  };
  const usedIds = new Map<string, number>();
  const problems: string[] = [];
  let figures = 0;
  const media = (render: (m: MediaResolver) => string, what: string): string => {
    if (!options.media) {
      problems.push(`${what}: media references are resolved only when lessons are built by the content loader`);
      return "";
    }
    try {
      const html = render(options.media);
      figures++;
      return html;
    } catch (err) {
      problems.push((err as Error).message);
      return "";
    }
  };

  const marked = new Marked({ gfm: true, async: false });
  marked.use({
    renderer: {
      html({ text }: Tokens.HTML | Tokens.Tag): string {
        return escapeHtml(text);
      },
      heading({ tokens, depth }: Tokens.Heading): string {
        const inner = inline(() => this.parser.parseInline(tokens));
        const plain = inner.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
        const given = options.headingIds?.[headingIndex++];
        const base = given ?? slugifyHeading(plain);
        const seen = given ? 0 : (usedIds.get(base) ?? 0);
        usedIds.set(base, seen + 1);
        const id = seen === 0 ? base : `${base}-${seen}`;
        if (depth === 2) toc.push({ id, text: plain });
        return `<h${depth} id="${id}"><a class="heading-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${depth}>\n`;
      },
      paragraph({ tokens }: Tokens.Paragraph): string {
        // A figure is a block: render it without the surrounding <p>, which cannot contain <figure>.
        const content = tokens.filter((t) => !(t.type === "text" && t.raw.trim() === ""));
        if (content.length === 1 && content[0] && isMediaImage(content[0])) return this.parser.parseInline(content);
        if (content.some(isMediaImage)) problems.push("a media: figure must be on a line of its own");
        return `<p>${this.parser.parseInline(tokens)}</p>\n`;
      },
      code({ text, lang }: Tokens.Code): string {
        const words = (lang ?? "").trim().toLowerCase().split(/\s+/);
        if (words[0] === "simulation") {
          const [, id, opt] = (lang ?? "").trim().split(/\s+/);
          const scenario = opt ? /^scenario=([a-z0-9-]+)$/.exec(opt)?.[1] : null;
          if (!id || !/^[a-z0-9-]+$/.test(id) || scenario === undefined || words.length > 3) {
            problems.push(`a simulation fence must be written \`\`\`simulation <id> [scenario=<scenario-id>], found "${lang}"`);
            return "";
          }
          if (text.trim()) problems.push(`the simulation fence for ${id} must be empty`);
          return media((m) => m.simulation(id, scenario), `simulation ${id}`);
        }
        if (words[0] === "diagram") {
          const ref = /^steps=([a-z0-9-]+\/[a-z0-9-]+)$/.exec(words[1] ?? "")?.[1];
          if (!ref || words.length !== 2) {
            problems.push(`a diagram fence must be written \`\`\`diagram steps=<track>/<name>, found "${lang}"`);
            return "";
          }
          if (text.trim()) problems.push(`the diagram fence for ${ref} must be empty; steps live in content/media/${ref}.steps.yaml`);
          return media((m) => m.stepDiagram(ref), `diagram steps=${ref}`);
        }
        const requested = words[0] ?? "";
        const isOutput = words.includes("output");
        const language = isOutput ? "plaintext" : (ALIASES[requested] ?? (requested in LANGUAGES ? requested : "plaintext"));
        const label = isOutput ? labels.expectedOutput : requested || "text";
        const highlighted = hljs.highlight(text, { language, ignoreIllegals: true }).value;
        return (
          `<div class="code-block${isOutput ? " code-block--output" : ""}" data-lang="${escapeHtml(isOutput ? "output" : label)}">` +
          `<div class="code-block__bar"><span class="code-block__lang">${escapeHtml(label)}</span>` +
          `<button type="button" class="code-block__copy" data-copy>${escapeHtml(labels.copy)}</button></div>` +
          // tabindex="0": long lines scroll sideways (always on phones), and keyboard users can only scroll a
          // region that can take focus (WCAG 2.1.1; axe: scrollable-region-focusable).
          `<pre tabindex="0"${codeLang}><code class="hljs language-${language}">${highlighted}</code></pre></div>\n`
        );
      },
      codespan({ text }: Tokens.Codespan): string {
        return `<code${codeLang}>${escapeHtml(text)}</code>`;
      },
      // Bold text is where a lesson introduces a term, so the explanation is already there; mark a later use.
      strong({ tokens }: Tokens.Strong): string {
        return `<strong>${inline(() => this.parser.parseInline(tokens))}</strong>`;
      },
      text(token: Tokens.Text | Tokens.Escape): string {
        if ("tokens" in token && token.tokens) return this.parser.parseInline(token.tokens);
        const escaped = "escaped" in token && token.escaped ? token.text : escapeHtml(token.text);
        return options.glossary && noTerms === 0 && token.type === "text" ? options.glossary.mark(escaped) : escaped;
      },
      link({ href, title, tokens }: Tokens.Link): string {
        const inner = inline(() => this.parser.parseInline(tokens));
        if (!isSafeHref(href)) return `<span>${inner}</span>`;
        const external = /^https?:/i.test(href);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        const rel = external ? ` rel="noopener noreferrer" target="_blank"` : "";
        return `<a href="${escapeHtml(href)}"${titleAttr}${rel}>${inner}${external ? `<span class="sr-only">${escapeHtml(labels.opensInNewTab)}</span>` : ""}</a>`;
      },
      image({ href, title, text }: Tokens.Image): string {
        if (href.startsWith("media:")) return media((m) => m.figure(href.slice("media:".length), text, title ?? null), href);
        const ok = /^https:\/\//i.test(href) || (!/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith("//"));
        if (!ok) return escapeHtml(text);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
        return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${titleAttr} loading="lazy">`;
      },
    },
  });

  const html = marked.parse(source) as string;
  const wordCount = source
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return { html, toc, wordCount, problems, figures, terms: options.glossary?.used() ?? [] };
}

/** Split a Markdown file into YAML front matter and body (re-exported; it lives in front-matter.ts). */
export { splitFrontMatter } from "./front-matter.ts";
