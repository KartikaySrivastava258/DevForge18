/**
 * File names a figure shows must be the ones its lesson uses. A figure drawn before a lesson's commands were
 * finalised can keep an old name (the PostgreSQL migrations figure showed 002_add_category_column.sql while the
 * lesson creates 002_add_category_to_products.sql). This finds file names in a figure's SVG text, alt text,
 * caption, title and step captions that do not appear anywhere in the lesson's Markdown.
 */
import type { MediaLibrary } from "./media.ts";

const FILE_NAME = /\b[\w.-]*[A-Za-z0-9_]\.(?:sql|py|ya?ml|json|txt|sh|tf|tfvars|js|mjs|ts|conf|toml|cfg|ini|dump|env|go|csv|html|log|pem|crt|key|lock|xml|properties|groovy|md)\b/g;

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** Every figure or step-through a lesson body shows, by key. */
export function figuresIn(body: string): string[] {
  const keys = [...body.matchAll(/^```diagram\s+steps=(\S+)/gm)].map((m) => m[1] as string);
  for (const m of body.matchAll(/!\[[^\]]*\]\(media:([a-z0-9-]+\/[a-z0-9-]+)\.svg/g)) keys.push(m[1] as string);
  return keys;
}

/** The words of a figure: SVG text, alt text, caption and, for a step-through, its title and captions. */
export function figureWords(lib: MediaLibrary, key: string): string {
  const diagram = lib.diagrams.get(key);
  const figure = diagram?.figure ?? lib.figures.get(key);
  if (!figure) return "";
  const svgText = [...figure.svg.inner.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((m) => decode((m[1] ?? "").replace(/<[^>]*>/g, "")));
  return [...svgText, figure.meta.alt, figure.meta.caption, diagram?.def.title ?? "", ...(diagram?.def.steps.map((s) => s.caption) ?? [])].join("\n");
}

/** File names shown by the lesson's figures that the lesson itself never mentions. */
export function unknownFileNames(lib: MediaLibrary, body: string): { figure: string; name: string }[] {
  const out: { figure: string; name: string }[] = [];
  for (const key of figuresIn(body)) {
    const words = figureWords(lib, key);
    for (const m of words.matchAll(FILE_NAME)) {
      const name = m[0];
      // A request path (/index.html) or a product name (Node.js) is not a file the lesson creates.
      if (words[(m.index ?? 0) - 1] === "/" || /^[A-Z][a-z]+\.js$/.test(name)) continue;
      if (!body.includes(name) && !out.some((x) => x.figure === key && x.name === name)) out.push({ figure: key, name });
    }
  }
  return out;
}
