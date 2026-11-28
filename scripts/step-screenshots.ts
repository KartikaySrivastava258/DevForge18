/**
 * Screenshots of every step of every step-through in the given lessons, in the dark and light themes, for checking
 * a figure by eye (overlaps, text running out of boxes, a step that changes nothing visible).
 *
 *   npm run build && node --disable-warning=ExperimentalWarning scripts/step-screenshots.ts nginx/nginx-reverse-proxy-and-load-balancing [...]
 *
 * Writes build/step-shots/<track>/<lesson>/<figure index>-<step>-<theme>.png and prints the paths. Uses the e2e
 * harness (in-memory database, a free port, headless Chromium). Reduced motion is on, so each shot shows the
 * step's final state.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { startHarness } from "../e2e/harness.ts";

const lessons = process.argv.slice(2);
if (!lessons.length || lessons.some((l) => !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(l))) {
  console.error("Usage: scripts/step-screenshots.ts <track>/<lesson-id> [...]");
  process.exit(2);
}
const out = join(import.meta.dirname, "..", "build", "step-shots");
const h = await startHarness();
let failed = false;
try {
  for (const ref of lessons) {
    const [track, lesson] = ref.split("/") as [string, string];
    for (const theme of ["dark", "light"] as const) {
      const { page, context, problems } = await h.newPage({ colorScheme: theme });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`/tracks/${track}/lessons/${lesson}`);
      await page.locator("main h1").first().waitFor();
      const figures = page.locator(".step-diagram");
      const count = await figures.count();
      if (!count) console.log(`${ref}: no step-through`);
      for (let f = 0; f < count; f++) {
        const fig = figures.nth(f);
        await fig.locator(".step-diagram__caption").waitFor();
        const total = Number(await fig.getAttribute("data-steps")) || 1;
        const dir = join(out, track, lesson);
        mkdirSync(dir, { recursive: true });
        for (let s = 1; s <= total; s++) {
          if (s > 1) await fig.getByRole("button", { name: "Next" }).click();
          const path = join(dir, `${f + 1}-${s}-${theme}.png`);
          await fig.screenshot({ path });
          console.log(path);
        }
      }
      if (problems.length) {
        failed = true;
        console.error(`${ref} (${theme}): ${problems.join("; ")}`);
      }
      await context.close();
    }
  }
} finally {
  await h.close();
}
process.exit(failed ? 1 : 0);
