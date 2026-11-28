import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CompiledGlossaryEntry } from "../../shared/content-schema.ts";
import { checkGlossarySources, glossaryMatcher, plainText } from "./glossary.ts";
import { renderMarkdown } from "./markdown.ts";

const entry = (over: Partial<CompiledGlossaryEntry>): CompiledGlossaryEntry => ({
  id: "git-commit",
  term: "commit",
  aliases: ["commits"],
  definition: "A snapshot of the staged files, with a message, an author and a parent.",
  source: { lesson: "git-first-commits", quote: "A commit is a snapshot of the staged files" },
  track: "git-github",
  ...over,
});

describe("glossary sources", () => {
  const lessons = new Map([
    ["git-first-commits", { track: "git-github", body: "A **commit** is a\nsnapshot of the `staged` files." }],
    ["kafka-offsets", { track: "kafka", body: "The consumer commits its offset." }],
  ]);
  it("accept a quote that appears word for word (ignoring emphasis, code marks and line breaks)", () => {
    const errors: string[] = [];
    checkGlossarySources([entry({ source: { lesson: "git-first-commits", quote: "A commit is a snapshot of the staged files" } })], lessons, errors);
    assert.deepEqual(errors, []);
    assert.equal(plainText("a **b**\n`c`"), "a b c");
  });
  it("reject a definition whose quote is not in the lesson, a missing lesson, or a lesson of another track", () => {
    const errors: string[] = [];
    checkGlossarySources(
      [
        entry({ id: "a", source: { lesson: "git-first-commits", quote: "A commit is a backup of the whole disk" } }),
        entry({ id: "b", source: { lesson: "no-such-lesson", quote: "A commit is a snapshot of the staged files" } }),
        entry({ id: "c", source: { lesson: "kafka-offsets", quote: "The consumer commits its offset." } }),
      ],
      lessons,
      errors,
    );
    assert.equal(errors.length, 3);
    assert.match(errors[0] ?? "", /does not appear word for word/);
    assert.match(errors[1] ?? "", /does not exist/);
    assert.match(errors[2] ?? "", /is in track kafka/);
  });
});

describe("glossary terms in lessons", () => {
  const render = (md: string, track = "git-github", entries = [entry({})]) => renderMarkdown(md, { glossary: glossaryMatcher(entries, track) });
  it("mark only the first occurrence, as a button with the entry id", () => {
    const { html, terms } = render("Make a commit. Then another commit.");
    assert.deepEqual(terms, ["git-commit"]);
    assert.equal((html.match(/class="term"/g) ?? []).length, 1);
    assert.match(html, /Make a <span class="term-wrap"><button type="button" class="term" data-term="git-commit" aria-expanded="false">commit<\/button><\/span>\. Then another commit\./);
  });
  it("match aliases and whole words only, case-insensitively", () => {
    assert.match(render("Two Commits later.").html, />Commits<\/button>/);
    assert.deepEqual(render("A commitment, a recommit, a commit-graph.").terms, []);
  });
  it("never mark headings, links, bold text or code", () => {
    const { terms } = render("## Your first commit\n\nSee [the commit docs](https://git-scm.com/).\n\nA **commit** is defined here. Run `git commit`.\n\n```bash\ngit commit\n```");
    assert.deepEqual(terms, []);
  });
  it("mark a term only in lessons of its own track (or also_in)", () => {
    assert.deepEqual(render("The consumer made a commit.", "kafka").terms, []);
    assert.deepEqual(render("A commit in CI.", "github-actions", [entry({ also_in: ["github-actions"] })]).terms, ["git-commit"]);
  });
  it("prefer the longest term (consumer group before consumer)", () => {
    const entries = [
      entry({ id: "k-consumer", term: "consumer", aliases: [], track: "kafka" }),
      entry({ id: "k-group", term: "consumer group", aliases: [], track: "kafka" }),
    ];
    assert.match(render("Each consumer group reads.", "kafka", entries).html, /data-term="k-group" aria-expanded="false">consumer group</);
  });
});
