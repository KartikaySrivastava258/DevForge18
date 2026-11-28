/** Glossary toggletips in lessons and the glossary page (v1.1), with the real content and build. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { startHarness, type Harness } from "./harness.ts";

const LESSON = "/tracks/docker/lessons/docker-volumes-and-bind-mounts";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
let h: Harness;
before(async () => {
  h = await startHarness();
});
after(() => h.close());

describe("glossary terms in lessons", () => {
  it("open with the keyboard, are announced, keep their links in the Tab order, and close with Escape", async () => {
    const { page, problems } = await h.newPage();
    await page.goto(LESSON);
    const term = page.locator('button.term[data-term="docker-volume"]');
    await term.waitFor();
    assert.equal(await term.getAttribute("aria-expanded"), "false");
    await term.focus();
    await page.keyboard.press("Enter");
    const tip = page.locator("#term-tip-docker-volume");
    await tip.waitFor();
    assert.equal(await term.getAttribute("aria-expanded"), "true");
    assert.equal(await term.getAttribute("aria-controls"), "term-tip-docker-volume");
    assert.match(await tip.innerText(), /Storage managed by Docker/);
    assert.match(await page.locator("main [aria-live=polite].sr-only").innerText(), /^volume: Storage managed by Docker/, "announced");
    await page.keyboard.press("Tab");
    assert.match(await page.evaluate(() => document.activeElement?.textContent ?? ""), /^From: /, "the definition's links follow the term");
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "detached" });
    assert.ok(await term.evaluate((el) => el === document.activeElement), "Escape returns focus to the term");
    assert.equal(await term.getAttribute("aria-expanded"), "false");
    assert.deepEqual(problems, []);
  });

  it("open on hover, stay while the pointer is on the definition, and close when it leaves", async () => {
    const { page, problems } = await h.newPage();
    await page.goto(LESSON);
    const term = page.locator('button.term[data-term="docker-volume"]');
    await term.hover();
    const tip = page.locator("#term-tip-docker-volume");
    await tip.waitFor();
    await tip.hover();
    await page.waitForTimeout(800);
    assert.ok(await tip.isVisible(), "hoverable: moving onto the definition keeps it open");
    await page.mouse.move(5, 5);
    await tip.waitFor({ state: "detached", timeout: 3000 });
    assert.deepEqual(problems, []);
  });

  for (const scheme of ["dark", "light"] as const) {
    it(`pass the accessibility audit with a definition open (${scheme})`, async () => {
      const { page, problems } = await h.newPage({ colorScheme: scheme });
      await page.goto(LESSON);
      await page.locator('button.term[data-term="docker-volume"]').click();
      await page.locator("#term-tip-docker-volume").waitFor();
      const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      assert.deepEqual(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), []);
      assert.deepEqual(problems, []);
    });
  }
});

describe("glossary page", () => {
  it("lists every term with its source lesson, filters with an announced count, and passes the audit", async () => {
    const { page, problems } = await h.newPage();
    await page.goto("/glossary");
    await page.locator("dl.glossary dt").first().waitFor();
    const total = await page.locator("dl.glossary dt").count();
    assert.ok(total >= 3);
    assert.equal(await page.locator("#glossary-count").innerText(), `${total} terms`);
    await page.getByLabel("Filter terms").fill("storage managed");
    assert.equal(await page.locator("dl.glossary dt").count(), 1);
    assert.equal(await page.locator("#glossary-count").innerText(), `1 of ${total} terms`);
    assert.match(await page.locator("#docker-volume").innerText(), /From the lesson “Keeping data with volumes and bind mounts”/);
    const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    assert.deepEqual(axe.violations.map((v) => v.id), []);
    assert.deepEqual(problems, []);
  });
});
