/**
 * Figures and step-through diagrams for lessons (REMAINING_WORK.md §4.2, ADR 0007).
 *
 *   content/media/<track>/<name>.svg         the drawing (strict SVG subset, see svg.ts)
 *   content/media/<track>/<name>.yaml        sidecar: alt text, caption, credit, licence
 *   content/media/<track>/<name>.steps.yaml  optional step-through over one of the figures
 *
 * Lessons reference them as ![](media:<track>/<name>.svg) and
 * ```diagram steps=<track>/<name>``` (an empty fence). Both render to static
 * HTML at build time; the lesson page adds Previous/Next/Play controls to
 * step-throughs (web/src/components/StepDiagram.tsx).
 */
import { ENGLISH_LABELS, type RenderLabels } from "./render-labels.ts";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { MediaMetaSchema, StepDiagramSchema, type MediaMeta, type Simulation, type StepDiagram } from "../../shared/content-schema.ts";
import { escapeHtml, type MediaResolver } from "./markdown.ts";
import { sanitizeSvg, type SvgResult } from "./svg.ts";
import { parseYaml } from "./yaml.ts";

interface Figure {
  key: string;
  meta: MediaMeta;
  svg: SvgResult;
}

interface Diagram {
  key: string;
  def: StepDiagram;
  figure: Figure;
}

export interface MediaLibrary {
  figures: Map<string, Figure>;
  diagrams: Map<string, Diagram>;
}

const domId = (key: string) => key.replace(/[^a-z0-9]+/g, "-");

/** Load and validate everything under content/media. Problems are pushed to `errors`. */
/** Media folders that belong to no single track: capstone and reference-architecture diagrams. */
export const SHARED_MEDIA_FOLDERS = new Set(["capstones", "architecture"]);

export function loadMedia(root: string, trackSlugs: Set<string>, errors: string[]): MediaLibrary {
  const lib: MediaLibrary = { figures: new Map(), diagrams: new Map() };
  const mediaDir = join(root, "media");
  if (!existsSync(mediaDir)) return lib;
  const stepFiles: [string, string][] = [];

  for (const track of readdirSync(mediaDir).sort()) {
    const dir = join(mediaDir, track);
    if (track.startsWith(".") || !statSync(dir).isDirectory()) continue;
    if (!trackSlugs.has(track) && !SHARED_MEDIA_FOLDERS.has(track)) errors.push(`media/${track}: no track with this slug`);
    const files = readdirSync(dir).filter((f) => !f.startsWith(".")).sort();
    for (const file of files) {
      const rel = relative(root, join(dir, file));
      if (file.endsWith(".steps.yaml")) {
        stepFiles.push([track, file]);
        continue;
      }
      if (file.endsWith(".yaml")) {
        if (!files.includes(file.replace(/\.yaml$/, ".svg"))) errors.push(`${rel}: sidecar without a matching .svg`);
        continue;
      }
      if (!file.endsWith(".svg")) {
        errors.push(`${rel}: only .svg figures (with a .yaml sidecar) are supported`);
        continue;
      }
      const name = file.replace(/\.svg$/, "");
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) errors.push(`${rel}: file name must be kebab-case`);
      const sidecar = join(dir, `${name}.yaml`);
      if (!existsSync(sidecar)) {
        errors.push(`${rel}: missing sidecar ${name}.yaml (alt text, caption, credit, licence)`);
        continue;
      }
      let raw: unknown;
      try {
        raw = parseYaml(readFileSync(sidecar, "utf8"), sidecar);
      } catch (err) {
        errors.push(`${relative(root, sidecar)}: invalid YAML — ${(err as Error).message.split("\n")[0]}`);
        continue;
      }
      const meta = MediaMetaSchema.safeParse(raw);
      if (!meta.success) {
        errors.push(...meta.error.issues.map((i) => `${relative(root, sidecar)}: ${i.path.join(".") || "(root)"} — ${i.message}`));
        continue;
      }
      const key = `${track}/${name}`;
      try {
        lib.figures.set(key, { key, meta: meta.data, svg: sanitizeSvg(readFileSync(join(dir, file), "utf8"), domId(key)) });
      } catch (err) {
        errors.push(`${rel}: ${(err as Error).message}`);
      }
    }
  }

  for (const [track, file] of stepFiles) {
    const path = join(mediaDir, track, file);
    const rel = relative(root, path);
    let raw: unknown;
    try {
      raw = parseYaml(readFileSync(path, "utf8"), path);
    } catch (err) {
      errors.push(`${rel}: invalid YAML — ${(err as Error).message.split("\n")[0]}`);
      continue;
    }
    const parsed = StepDiagramSchema.safeParse(raw);
    if (!parsed.success) {
      errors.push(...parsed.error.issues.map((i) => `${rel}: ${i.path.join(".") || "(root)"} — ${i.message}`));
      continue;
    }
    const def = parsed.data;
    const figure = lib.figures.get(`${track}/${def.figure.replace(/\.svg$/, "")}`);
    if (!figure) {
      errors.push(`${rel}: figure "${def.figure}" not found in media/${track} (or it is invalid)`);
      continue;
    }
    const n = def.steps.length;
    const { stepValues, untilValues } = figure.svg;
    for (const v of stepValues) if (v > n) errors.push(`${rel}: ${def.figure} uses data-step="${v}" but there are only ${n} steps`);
    for (const v of untilValues) if (v >= n) errors.push(`${rel}: ${def.figure} uses data-until="${v}", so the element would never be hidden (last step is ${n})`);
    // Every step after the first must change the picture, otherwise it is only text.
    for (let k = 2; k <= n; k++) {
      if (!stepValues.includes(k) && !untilValues.includes(k - 1)) errors.push(`${rel}: step ${k} changes nothing in ${def.figure} (add data-step="${k}" or data-until="${k - 1}" to an element)`);
    }
    const key = `${track}/${file.replace(/\.steps\.yaml$/, "")}`;
    lib.diagrams.set(key, { key, def, figure });
  }
  return lib;
}

function svgElement(figure: Figure, titleId: string, title: string, lang = ""): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeHtml(figure.svg.viewBox)}" class="figure__svg" role="img" aria-labelledby="${titleId}"${lang}>` +
    `<title id="${titleId}">${escapeHtml(title)}</title>${figure.svg.inner}</svg>`
  );
}

function scrollBox(svg: string, labels: RenderLabels): string {
  // Figures keep a minimum width so their text stays readable; on narrow screens the
  // figure (not the page) scrolls sideways, so the scroll area must be keyboard-focusable.
  return `<div class="figure__scroll" tabindex="0" role="group" aria-label="${escapeHtml(labels.figureScroll)}">${svg}</div>`;
}

function credit(meta: MediaMeta, labels: RenderLabels): string {
  if (meta.licence === "project-content") return "";
  return ` <span class="figure__credit">${escapeHtml(labels.credit)} <a href="${escapeHtml(meta.source_url ?? "")}" rel="noopener noreferrer" target="_blank">${escapeHtml(meta.credit)}<span class="sr-only">${escapeHtml(labels.opensInNewTab)}</span></a>, ${escapeHtml(meta.licence)}.</span>`;
}

/** A figure's words in another language (content/translations/<lang>/media/…; scripts/lib/translations.ts). */
export interface FigureText {
  title?: string;
  alt: string;
  caption: string;
  steps?: string[];
}

export interface ResolverOptions {
  labels?: RenderLabels;
  /** Translated words for a figure, or undefined to show its English words (marked lang="en"). */
  figureText?: (key: string) => FigureText | undefined;
}

/**
 * A resolver for one lesson. It records which media were used (so unused
 * files can be reported) and refuses to put the same figure on a page twice,
 * which would duplicate its element ids.
 */
export function mediaResolver(lib: MediaLibrary, used: Set<string>, simulations: Map<string, Simulation> = new Map(), options: ResolverOptions = {}): MediaResolver {
  const labels = options.labels ?? ENGLISH_LABELS;
  const translated = labels.lang !== "en";
  /** In a translation, English words that have no translation yet are marked as English. */
  const enLang = translated ? ' lang="en"' : "";
  const onPage = new Set<string>();
  const once = (figure: Figure) => {
    if (onPage.has(figure.key)) throw new Error(`figure ${figure.key} appears twice in this lesson (directly or through a step-through)`);
    onPage.add(figure.key);
  };
  return {
    figure(ref, alt, caption) {
      const m = /^([a-z0-9-]+)\/([a-z0-9-]+)\.svg$/.exec(ref);
      if (!m) throw new Error(`media reference "${ref}" must look like media:<track>/<name>.svg`);
      const figure = lib.figures.get(`${m[1]}/${m[2]}`);
      if (!figure) throw new Error(`unknown figure media:${ref} (expected content/media/${ref} with a .yaml sidecar)`);
      if (figure.svg.untilValues.length) throw new Error(`media:${ref} hides elements with data-until, so it only makes sense as a step-through; use a \`\`\`diagram steps= fence`);
      once(figure);
      used.add(`figure:${figure.key}`);
      const id = domId(figure.key);
      // A translated lesson writes its own alt text and caption in the Markdown; otherwise the figure's own words.
      const text = translated ? options.figureText?.(figure.key) : undefined;
      const altText = alt || text?.alt || figure.meta.alt;
      const captionText = caption || text?.caption || figure.meta.caption;
      const altLang = translated && !alt && !text ? enLang : "";
      const captionLang = translated && !caption && !text ? enLang : "";
      return (
        `<figure class="figure" id="figure-${id}">${scrollBox(svgElement(figure, `${id}-title`, altText, altLang), labels)}` +
        `<figcaption${captionLang}>${escapeHtml(captionText)}${credit(figure.meta, labels)}</figcaption></figure>\n`
      );
    },
    simulation(id, scenario) {
      const sim = simulations.get(id);
      if (!sim) throw new Error(`unknown simulation "${id}" (expected content/simulations/<track>/${id}.yaml)`);
      if (scenario && !sim.scenarios.some((s) => s.id === scenario)) throw new Error(`simulation ${id} has no scenario "${scenario}"`);
      if (onPage.has(`simulation:${id}`)) throw new Error(`simulation ${id} appears twice in this lesson`);
      onPage.add(`simulation:${id}`);
      used.add(`simulation:${id}`);
      const href = `/tracks/${sim.track}/simulations/${sim.id}${scenario ? `?scenario=${scenario}` : ""}`;
      // The lesson page replaces the link with the interactive simulation, loaded on demand.
      return (
        `<div class="sim-embed" data-simulation="${escapeHtml(sim.id)}"${scenario ? ` data-scenario="${escapeHtml(scenario)}"` : ""}>` +
        `<p class="sim-embed__fallback"><a href="${escapeHtml(href)}">${escapeHtml(labels.openSimulation)} ${translated ? `<span lang="en">${escapeHtml(sim.title)}</span>` : escapeHtml(sim.title)}</a></p></div>\n`
      );
    },
    stepDiagram(ref) {
      const diagram = lib.diagrams.get(ref);
      if (!diagram) throw new Error(`unknown step-through "${ref}" (expected content/media/${ref}.steps.yaml)`);
      once(diagram.figure);
      used.add(`diagram:${diagram.key}`);
      used.add(`figure:${diagram.figure.key}`);
      const id = domId(diagram.figure.key);
      const { def } = diagram;
      const text = translated ? options.figureText?.(diagram.key) : undefined;
      const lang = translated && !text ? enLang : "";
      const title = text?.title ?? def.title;
      const captions = text?.steps ?? def.steps.map((s) => s.caption);
      const steps = captions.map((c) => `<li${lang}>${escapeHtml(c)}</li>`).join("");
      return (
        `<figure class="figure step-diagram" id="steps-${domId(diagram.key)}" data-step-diagram data-steps="${def.steps.length}">` +
        scrollBox(svgElement(diagram.figure, `${id}-title`, `${title}. ${text?.alt ?? diagram.figure.meta.alt}`, lang), labels) +
        `<div class="step-diagram__controls" data-controls></div>` +
        `<figcaption><strong class="figure__title"${lang}>${escapeHtml(title)}</strong>${credit(diagram.figure.meta, labels)}` +
        `<details class="step-diagram__all"><summary>${escapeHtml(labels.allSteps(def.steps.length))}</summary><ol>${steps}</ol></details></figcaption></figure>\n`
      );
    },
  };
}
