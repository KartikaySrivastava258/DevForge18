/** Private notes per lesson (v1.1) in the browser: signed out, save, reload, dashboard, delete, accessibility. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { startHarness, type Harness } from "./harness.ts";

const LESSON = "/tracks/docker/lessons/docker-images-vs-containers";
let h: Harness;
before(async () => {
  h = await startHarness();
});
after(() => h.close());

describe("lesson notes", () => {
  it("ask signed-out learners to sign in", async () => {
    const { page, problems } = await h.newPage();
    await page.goto(LESSON);
    const section = page.getByRole("region", { name: "My notes" });
    await section.waitFor();
    assert.equal(await section.getByRole("link", { name: "Sign in" }).getAttribute("href"), `/login?next=${encodeURIComponent(LESSON)}`);
    assert.equal(await section.locator("textarea").count(), 0);
    assert.deepEqual(problems, []);
  });

  it("are saved, survive a reload, appear on the dashboard and can be deleted", async () => {
    const { page, problems } = await h.newPage();
    const reg = await page.context().request.post("/api/auth/register", {
      headers: { "X-DevForge-CSRF": "1", Origin: h.url },
      data: { email: "notes@example.com", displayName: "Note Taker", password: "correct horse battery staple 42" },
    });
    assert.equal(reg.status(), 201);
    await page.goto(LESSON);
    const box = page.getByLabel("Your note on this lesson");
    await box.waitFor();
    await page.waitForFunction(() => !(document.getElementById("lesson-note") as HTMLTextAreaElement | null)?.disabled);
    const save = page.getByRole("button", { name: "Save note" });
    assert.ok(await save.isDisabled(), "nothing to save yet");
    await box.fill("Image = template, container = running copy.");
    assert.match(await page.locator("#lesson-note-count").innerText(), /not saved yet/);
    await box.press("Control+Enter");
    await page.locator("main .sr-only[aria-live=polite]", { hasText: /^Note saved at/ }).waitFor();
    assert.match(await page.locator("#lesson-note-count").innerText(), /saved/);

    const axe = await new AxeBuilder({ page }).include(".notes").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    assert.deepEqual(axe.violations.map((v) => v.id), []);

    await page.reload();
    await page.waitForFunction(() => (document.getElementById("lesson-note") as HTMLTextAreaElement | null)?.value === "Image = template, container = running copy.");

    await page.goto("/dashboard");
    const list = page.getByRole("region", { name: "My notes" });
    await list.getByRole("link", { name: "Images vs containers", exact: false }).waitFor();
    assert.match(await list.innerText(), /Image = template, container = running copy\./);

    await page.goto(LESSON);
    await page.waitForFunction(() => (document.getElementById("lesson-note") as HTMLTextAreaElement | null)?.value.length);
    await box.fill("");
    await page.getByRole("button", { name: "Delete note" }).click();
    await page.locator("main .sr-only[aria-live=polite]", { hasText: "Note deleted." }).waitFor();
    assert.deepEqual(problems, []);
  });
});
