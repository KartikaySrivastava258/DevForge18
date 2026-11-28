/**
 * Lesson videos (REMAINING_WORK.md §4.8), on a copy of the built content with one video added to one lesson
 * (no real lesson has a video until a person has watched one). YouTube is never contacted: requests to the video
 * host are answered by a stub, and the test proves none is made before the learner presses Play.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { startHarness, type Harness } from "./harness.ts";

const LESSON = { track: "docker", id: "docker-images-vs-containers" };
const VIDEO = {
  youtube_id: "abcdefghijk",
  title: "Test fixture video",
  creator: "Fixture creator",
  url: "https://www.youtube.com/watch?v=abcdefghijk",
  duration: "4:05",
  captions: "human",
  watched_by: "Fixture reviewer",
  watched_on: "2026-11-28",
  summary: "A fixture summary that is long enough to satisfy the schema and stands in for a real description of the video.",
};

let h: Harness;
let dir: string;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), "devforge-videos-"));
  const bundle = JSON.parse(readFileSync(join(import.meta.dirname, "..", "build", "content.json"), "utf8")) as { lessons: { id: string; videos?: unknown[] }[] };
  const lesson = bundle.lessons.find((l) => l.id === LESSON.id);
  assert.ok(lesson, "fixture lesson exists");
  lesson.videos = [VIDEO];
  writeFileSync(join(dir, "content.json"), JSON.stringify(bundle));
  h = await startHarness({ contentPath: join(dir, "content.json") });
});
after(async () => {
  await h.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("lesson videos", () => {
  it("load nothing from YouTube until the learner presses Play, then embed only youtube-nocookie.com", async () => {
    const { page, problems } = await h.newPage();
    const requested: string[] = [];
    const thirdParty = (): string[] => [...requested];
    page.on("request", (r) => {
      if (!r.url().startsWith(h.url)) requested.push(r.url());
    });
    await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>player stub</title>" }));
    const res = await page.goto(`/tracks/${LESSON.track}/lessons/${LESSON.id}`);
    assert.match(res?.headers()["content-security-policy"] ?? "", /; frame-src https:\/\/www\.youtube-nocookie\.com$/, "the CSP allows exactly the video origin");
    const section = page.getByRole("region", { name: "Video" });
    await section.waitFor();
    await section.getByText(/What the video shows:/).waitFor();
    assert.match(await section.innerText(), /Fixture creator · 4:05 · captions written by people · watched in full by a reviewer on/);
    assert.ok(!(await section.innerText()).includes("Fixture reviewer"), "the reviewer's name is not published");
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(thirdParty(), [], "no third-party request before Play");

    const axe = await new AxeBuilder({ page }).include(".videos").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    assert.deepEqual(axe.violations.map((v) => v.id), [], "the video section before Play");

    await section.getByRole("button", { name: /Play video: Test fixture video/ }).click();
    const frame = section.locator("iframe");
    await frame.waitFor();
    assert.equal(await frame.getAttribute("src"), "https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1");
    assert.equal(await frame.getAttribute("title"), "Video: Test fixture video");
    assert.match(await frame.getAttribute("sandbox") ?? "", /allow-scripts/);
    await page.waitForLoadState("networkidle");
    const afterPlay = thirdParty();
    assert.ok(afterPlay.length > 0 && afterPlay.every((u) => u.startsWith("https://www.youtube-nocookie.com/embed/")), `only the player is requested: ${afterPlay.join(", ")}`);
    const after = await new AxeBuilder({ page }).include(".videos").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    assert.deepEqual(after.violations.map((v) => v.id), [], "the video section after Play");
    assert.deepEqual(problems, [], `browser problems:\n${problems.join("\n")}`);
  });
});
