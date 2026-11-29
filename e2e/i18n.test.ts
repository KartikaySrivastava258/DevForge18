/**
 * The Hindi interface (docs/translations.md) in a real browser: the language switch, <html lang>, persistence,
 * focus, English content marked lang="en" (WCAG 3.1.2), translated server messages, the axe audit in Hindi, phone
 * width, and translated lessons.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import type { Page } from "playwright";
import { startHarness, type Harness } from "./harness.ts";

const DEVANAGARI = /[ऀ-ॿ]/;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/** Opens a page with Hindi chosen, as a returning learner would have it. */
async function hindiPage(h: Harness, opts: { mobile?: boolean } = {}) {
  const ctx = await h.newPage(opts);
  await ctx.context.addInitScript(() => {
    try {
      localStorage.setItem("df-lang", "hi");
    } catch {
      // ignore
    }
  });
  return ctx;
}

/**
 * Text in the page's own language that is not Hindi: text nodes outside any lang="en" element, code, SVG figures
 * and form values, with two or more English words and no Devanagari. Each one is either interface text the
 * catalogues missed or English content not marked lang="en".
 */
async function englishOutsideLangEn(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.querySelector("#root") ?? document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").replace(/\s+/g, " ").trim();
      const el = n.parentElement;
      if (!text || !el || /[ऀ-ॿ]/.test(text)) continue;
      if (el.closest('[lang="en"], code, pre, kbd, samp, svg, script, style, [aria-hidden="true"]')) continue;
      if (el.closest("[hidden]") || el.getClientRects().length === 0) continue;
      const words = text.match(/[A-Za-z][A-Za-z'’-]+/g) ?? [];
      if (words.length >= 2) out.push(text.slice(0, 80));
    }
    return [...new Set(out)];
  });
}

async function audit(page: Page, name: string): Promise<void> {
  const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  assert.deepEqual(
    result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    [],
    `${name}: axe violations in Hindi`,
  );
}

describe("Hindi interface", () => {
  let h: Harness;
  before(async () => {
    h = await startHarness();
  });
  after(() => h.close());

  it("switches to Hindi and back with one button that keeps focus, and remembers the choice", async () => {
    const { page, context, problems } = await h.newPage();
    await page.goto("/");
    await page.locator("main h1").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    const toHindi = page.getByRole("button", { name: "हिंदी" });
    assert.equal(await toHindi.getAttribute("lang"), "hi", "the language name is marked with its own language");
    await toHindi.click();
    await page.getByRole("navigation", { name: "मुख्य" }).getByRole("link", { name: "ट्रैक" }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "hi");
    const toEnglish = page.getByRole("button", { name: "English" });
    assert.ok(await toEnglish.evaluate((el) => el === document.activeElement), "focus stays on the switch");
    assert.match((await page.locator(".translation-note").textContent()) ?? "", /मशीन से तैयार किया गया मसौदा/);

    // A reload keeps Hindi, and <html lang> is set before the app renders.
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.lang), "hi");
    await page.getByRole("link", { name: "ट्रैक" }).first().waitFor();

    await page.getByRole("button", { name: "English" }).click();
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Tracks" }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    assert.equal(await page.locator(".translation-note").count(), 0);
    assert.deepEqual(problems, []);
    await context.close();
  });

  for (const [name, path, ready] of [
    ["home", "/", ".map-node"],
    ["tracks", "/tracks", ".track-row"],
    ["track", "/tracks/docker", "h1"],
    ["lab", "/tracks/docker/labs/docker-layer-cache-experiments", "h1"],
    ["quiz", "/tracks/git-github/quiz", "h1"],
    ["simulation", "/tracks/kubernetes/simulations/kubernetes-reconciliation", "h1"],
    ["project", "/tracks/docker/projects/docker-notes-api", "h1"],
    ["paths", "/paths", "h1"],
    ["glossary", "/glossary", "h1"],
    ["search", "/search?q=cache", "h1"],
    ["sign-in", "/login", "h1"],
    ["not found", "/no-such-page", "h1"],
  ] as const) {
    it(`${name}: Hindi chrome, English content marked lang="en", and no axe violations`, async () => {
      const { page, context, problems } = await hindiPage(h);
      await page.goto(path);
      await page.locator(ready).first().waitFor();
      await page.waitForLoadState("networkidle");
      assert.ok(DEVANAGARI.test((await page.locator("main").textContent()) ?? ""), "the page speaks Hindi");
      assert.deepEqual(await englishOutsideLangEn(page), [], "English text that is neither translated nor marked lang=\"en\"");
      await audit(page, name);
      assert.deepEqual(problems, []);
      await context.close();
    });
  }

  it("fits a phone screen in Hindi: no sideways scrolling, menu and switch reachable", async () => {
    const { page, context, problems } = await hindiPage(h, { mobile: true });
    for (const path of ["/", "/tracks/docker", "/tracks/docker/lessons/docker-images-vs-containers"]) {
      await page.goto(path);
      await page.locator("main h1").first().waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, `${path} scrolls sideways by ${overflow}px`);
    }
    // On phones the switch is in the menu, so the header keeps room for the account buttons.
    assert.equal(await page.getByRole("button", { name: "English" }).count(), 0, "hidden from everyone until the menu opens");
    await page.getByRole("button", { name: "मेनू खोलें" }).click();
    await page.getByRole("link", { name: "ट्रैक" }).first().waitFor();
    assert.ok(await page.getByRole("navigation", { name: "मुख्य" }).getByRole("button", { name: "English" }).isVisible());
    await audit(page, "lesson at phone width with the menu open");
    assert.deepEqual(problems, []);
    await context.close();
  });

  it("shows the server's error messages in Hindi", async () => {
    const { page, context } = await hindiPage(h);
    await page.goto("/login");
    await page.locator("main h1").waitFor();
    await page.locator('input[type="email"]').fill("nobody@example.com");
    await page.locator('input[type="password"]').fill("not the right password 1");
    await page.locator('main button[type="submit"]').click();
    const alert = page.locator('main [role="alert"]').first();
    await alert.waitFor();
    assert.match((await alert.textContent()) ?? "", DEVANAGARI);
    await context.close();
  });
});
