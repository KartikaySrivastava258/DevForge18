/** Printable cheat sheets (v1.1): reached from the lesson, accessible in both themes, print-ready, private note. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { startHarness, type Harness } from "./harness.ts";

const LESSON = "/tracks/git-github/lessons/git-first-commits";
const SHEET = `${LESSON}/cheat-sheet`;
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
let h: Harness;
before(async () => {
  h = await startHarness();
});
after(() => h.close());

describe("cheat sheets", () => {
  it("open from the lesson and show the idea, objectives, commands, mistakes and terms", async () => {
    const { page, problems } = await h.newPage();
    await page.goto(LESSON);
    await page.getByRole("link", { name: "Cheat sheet" }).click();
    await page.getByRole("heading", { level: 2, name: "Commands from the lesson" }).waitFor();
    assert.equal(new URL(page.url()).pathname, SHEET);
    assert.match(await page.title(), /^Cheat sheet: /);
    for (const h2 of ["The idea", "You should be able to", "Commands from the lesson", "Common mistakes", "Terms"]) {
      assert.ok(await page.getByRole("heading", { level: 2, name: h2, exact: true }).isVisible(), h2);
    }
    const commands = await page.locator(".cheat-sheet__commands code").first().innerText();
    assert.match(commands, /^git init$/m);
    assert.doesNotMatch(commands, /^(mkdir|cd) /m, "setup lines are left out");
    assert.deepEqual(problems, []);
  });

  for (const scheme of ["dark", "light"] as const) {
    it(`pass the accessibility audit (${scheme})`, async () => {
      const { page, problems } = await h.newPage({ colorScheme: scheme });
      await page.goto(SHEET);
      await page.locator(".cheat-sheet__commands").first().waitFor();
      const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      assert.deepEqual(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), []);
      assert.deepEqual(problems, []);
    });
  }

  it("print without the site's navigation, buttons or footer", async () => {
    const { page, problems } = await h.newPage({ colorScheme: "light" });
    await page.goto(SHEET);
    await page.locator(".cheat-sheet__commands").first().waitFor();
    await page.emulateMedia({ media: "print" });
    for (const sel of [".site-header", ".site-footer", ".cheat-sheet__actions", ".crumbs"]) assert.equal(await page.locator(sel).first().isVisible(), false, sel);
    assert.ok(await page.locator("h1").isVisible());
    const pdf = await page.pdf({ format: "A4" });
    assert.ok(pdf.byteLength > 1000, "renders to PDF");
    assert.deepEqual(problems, []);
  });

  it("add the learner's private note only when asked", async () => {
    const { page, problems } = await h.newPage();
    const headers = { "X-DevForge-CSRF": "1", Origin: h.url };
    assert.equal((await page.context().request.post("/api/auth/register", { headers, data: { email: "sheet@example.com", displayName: "Sheet Reader", password: "correct horse battery staple 42" } })).status(), 201);
    assert.equal((await page.context().request.put("/api/me/notes/git-first-commits", { headers, data: { body: "Stage, then commit." } })).status(), 200);
    await page.goto(SHEET);
    await page.locator(".cheat-sheet__commands").first().waitFor();
    assert.equal(await page.getByText("Stage, then commit.").count(), 0, "not shown unless asked");
    await page.getByLabel(/Include my note/).check();
    await page.getByText("Stage, then commit.").waitFor();
    assert.deepEqual(problems, []);
  });
});
