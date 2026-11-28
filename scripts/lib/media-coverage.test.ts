import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { howItWorks, lessonMedia } from "../media-coverage.ts";

describe("media coverage", () => {
  const body = [
    "## The idea in one sentence", "x",
    "## How it works", "![](media:git/a.svg)", "```diagram steps=git/flow", "```", "```bash", "## not a heading inside code", "```",
    "## Try it yourself", "![](media:git/b.svg)",
  ].join("\n");
  it("reads only the How it works section, ignoring ## inside code fences", () => {
    assert.match(howItWorks(body), /media:git\/a\.svg/);
    assert.doesNotMatch(howItWorks(body), /media:git\/b\.svg/);
  });
  it("counts figures, step-throughs and animated step-throughs", () => {
    assert.deepEqual(lessonMedia("git", "l", body, new Set(["git/flow"])), { track: "git", lesson: "l", figures: 2, stepThroughs: ["git/flow"], animated: ["git/flow"] });
    assert.deepEqual(lessonMedia("git", "l", body, new Set()).animated, []);
  });
});
