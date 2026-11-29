/**
 * The rules for translated lessons (scripts/lib/translations.ts): everything that is not prose stays exactly as in
 * English, review status is honest, and out-of-date translations are handled without blocking English edits.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { loadContent } from "./content-loader.ts";
import { loadMedia } from "./media.ts";
import { splitFrontMatter } from "./front-matter.ts";
import { compareStructure, figureSource, loadLessonTranslations, sourceHash, structureOf } from "./translations.ts";

const content = join(import.meta.dirname, "..", "..", "content");
const LESSON = "docker-images-vs-containers";
const englishFile = join(content, "lessons", "docker", `${LESSON}.md`);
const hindiFile = join(content, "translations", "hi", "lessons", "docker", `${LESSON}.md`);
const figureFile = join(content, "translations", "hi", "media", "docker", "image-and-containers.yaml");

const loaded = loadContent(content);
const media = loadMedia(content, new Set(loaded.bundle.tracks.map((t) => t.slug)), []);
const simulations = new Map(loaded.bundle.simulations.map((s) => [s.id, s]));
const bodies = new Map([[LESSON, splitFrontMatter(readFileSync(englishFile, "utf8"))?.body ?? ""]]);

/** Build the translations in a temporary content root holding the given files. */
function build(files: Record<string, string>, lessons = loaded.bundle.lessons) {
  const root = mkdtempSync(join(tmpdir(), "df-translations-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const errors: string[] = [];
    const warnings: string[] = [];
    const out = loadLessonTranslations({ root, lessons, bodies, media, simulations }, errors, warnings);
    return { out, errors, warnings };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const hindi = readFileSync(hindiFile, "utf8");
const figure = readFileSync(figureFile, "utf8");
const LESSON_PATH = `translations/hi/lessons/docker/${LESSON}.md`;
const FIGURE_PATH = "translations/hi/media/docker/image-and-containers.yaml";

describe("translated lessons", () => {
  test("the real Hindi lesson builds with English heading ids, Hindi labels and its figure translated", () => {
    assert.deepEqual(loaded.errors, []);
    const t = loaded.bundle.lesson_translations?.find((x) => x.lesson === LESSON && x.language === "hi");
    assert.ok(t);
    const english = loaded.bundle.lessons.find((l) => l.id === LESSON);
    assert.deepEqual(
      t.toc.map((x) => x.id),
      english?.toc.map((x) => x.id),
    );
    assert.equal(t.stale, false);
    assert.deepEqual(t.untranslated_figures, []);
    assert.match(t.html, /सभी 3 चरण टेक्स्ट के रूप में/);
    assert.match(t.html, /<li>इमेज लेयरों का एक read-only ढेर है/);
    assert.match(t.html, /<code lang="en">docker rm<\/code>/);
  });

  test("structure comparison finds every kind of change", () => {
    const en = structureOf("# T\n\nRun `git status` and see [docs](https://x.example).\n\n```bash run\necho hi\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![alt](media:git/x.svg)\n");
    assert.deepEqual(compareStructure(en, en), []);
    const same = structureOf("# शीर्षक\n\n[दस्तावेज़](https://x.example) देखें और `git status` चलाएँ।\n\n```bash run\necho hi\n```\n\n| क | ख |\n|---|---|\n| 1 | 2 |\n\n![चित्र](media:git/x.svg)\n");
    assert.deepEqual(compareStructure(en, same), [], "word order and link text may change");
    const changed = (md: string) => compareStructure(en, structureOf(md)).join(" | ");
    assert.match(changed("# T\n\n`git status` [d](https://x.example)\n\n```bash run\necho नमस्ते\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![a](media:git/x.svg)\n"), /code blocks differ/);
    assert.match(changed("# T\n\n`गिट स्टेटस` [d](https://x.example)\n\n```bash run\necho hi\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![a](media:git/x.svg)\n"), /inline code spans differ/);
    assert.match(changed("# T\n\n`git status` [d](https://y.example)\n\n```bash run\necho hi\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![a](media:git/x.svg)\n"), /link targets differ/);
    assert.match(changed("## T\n\n`git status` [d](https://x.example)\n\n```bash run\necho hi\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![a](media:git/x.svg)\n"), /heading levels differ/);
    assert.match(changed("# T\n\n`git status` [d](https://x.example)\n\n```bash run\necho hi\n```\n\n| a | b |\n|---|---|\n\n![a](media:git/x.svg)\n"), /tables differ/);
    assert.match(changed("# T\n\n`git status` [d](https://x.example)\n\n```bash run\necho hi\n```\n\n| a | b |\n|---|---|\n| 1 | 2 |\n"), /figures differ/);
  });

  test("a change to a command, an output or the self-check ids fails the build", () => {
    const edits: [string, string, RegExp][] = [
      ["docker run --name web1 -d -p 8081:80", "docker run --name web1 -d -p 9081:80", /code blocks differ/],
      ["hello from web1\n404", "web1 से hello\n404", /code blocks differ/],
      ["`docker exec`", "docker exec", /inline code spans differ/],
      ["  - id: latest-tag\n", "  - id: latest\n", /self_check must keep/],
      ["title: इमेज और कंटेनर", "title: Images vs Containers", /title .* is not in hi/],
      ["## आम गलतियाँ", "### आम गलतियाँ", /heading levels differ/],
    ];
    for (const [from, to, problem] of edits) {
      assert.ok(hindi.includes(from), from);
      const { out, errors } = build({ [LESSON_PATH]: hindi.replace(from, to), [FIGURE_PATH]: figure });
      assert.equal(out.length, 0, from);
      assert.ok(errors.some((e) => problem.test(e)), `${from}: ${errors.join("\n")}`);
    }
  });

  test("review status is honest: reviewed needs a reviewer and a date, a draft has neither", () => {
    const reviewed = build({ [LESSON_PATH]: hindi.replace("status: machine-draft", "status: reviewed"), [FIGURE_PATH]: figure });
    assert.ok(reviewed.errors.some((e) => e.includes("reviewed_by")));
    const ok = build({ [LESSON_PATH]: hindi.replace("status: machine-draft", "status: reviewed\nreviewed_by: A Reviewer\nreviewed_on: 2026-11-29"), [FIGURE_PATH]: figure });
    assert.deepEqual(ok.errors, []);
    assert.equal(ok.out[0]?.reviewed_by, "A Reviewer");
    const draft = build({ [LESSON_PATH]: hindi.replace("status: machine-draft", "status: machine-draft\nreviewed_by: Someone"), [FIGURE_PATH]: figure });
    assert.ok(draft.errors.length > 0);
  });

  test("an out-of-date translation is shown marked stale while it matches, and left out when it no longer does", () => {
    const lessons = loaded.bundle.lessons.map((l) => (l.id === LESSON ? { ...l, content_version: l.content_version + 1 } : l));
    const stale = build({ [LESSON_PATH]: hindi, [FIGURE_PATH]: figure }, lessons);
    assert.deepEqual(stale.errors, []);
    assert.equal(stale.out[0]?.stale, true);
    assert.ok(stale.warnings.some((w) => w.includes("marked out of date")));
    const broken = build({ [LESSON_PATH]: hindi.replace("-p 8082:80", "-p 9082:80"), [FIGURE_PATH]: figure }, lessons);
    assert.deepEqual(broken.errors, [], "never blocks an English edit");
    assert.equal(broken.out.length, 0);
    assert.ok(broken.warnings.some((w) => w.includes("left out")));
    const ahead = build({ [LESSON_PATH]: hindi.replace("translates_version: 3", "translates_version: 9"), [FIGURE_PATH]: figure });
    assert.ok(ahead.errors.some((e) => e.includes("newer than the English lesson")));
  });

  test("a figure translation whose English words changed is ignored, and its English words are marked English", () => {
    const source = figureSource(media, "docker/image-and-containers");
    assert.ok(source);
    assert.ok(figure.includes(`source_hash: '${sourceHash(source)}'`), "the real figure translation is current");
    const { out, warnings, errors } = build({ [LESSON_PATH]: hindi, [FIGURE_PATH]: figure.replace(/source_hash: '\w+'/, "source_hash: '000000000000'") });
    assert.deepEqual(errors, []);
    assert.ok(warnings.some((w) => w.includes("English words changed")));
    assert.match(out[0]?.html ?? "", /<li lang="en">An image is a read-only stack/);
    const wrongSteps = build({ [LESSON_PATH]: hindi, [FIGURE_PATH]: figure.replace(/\n {2}- '[^\n]*'\n$/, "\n") });
    assert.ok(wrongSteps.errors.some((e) => e.includes("exactly 3 steps")), wrongSteps.errors.join("\n"));
  });

  test("files must sit at their lesson's path, in a known language", () => {
    assert.ok(build({ [`translations/hi/lessons/git-github/${LESSON}.md`]: hindi }).errors.some((e) => e.includes("must be translations/hi/lessons/docker")));
    assert.ok(build({ [`translations/fr/lessons/docker/${LESSON}.md`]: hindi }).errors.some((e) => e.includes("unknown language")));
    assert.ok(build({ [`translations/hi/lessons/docker/no-such-lesson.md`]: hindi.replace(`lesson: ${LESSON}`, "lesson: no-such-lesson") }).errors.some((e) => e.includes("no English lesson")));
  });
});
