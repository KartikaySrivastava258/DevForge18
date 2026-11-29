/**
 * Layout checks that axe does not make:
 * - at phone width (390 px), in English and in Hindi, no page scrolls sideways: wide figures, diagrams and tables
 *   scroll inside their own container instead (v1.1.1: the capstone architecture figure, the teacher's cohort page
 *   and the admin table were wider than a phone);
 * - text in a figure fits the box drawn around it, at every step, in both themes and both languages (v1.1.1: the
 *   PostgreSQL migrations figure needed a longer file name; a Kubernetes label ran past its box).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type { Page } from "playwright";
import { startHarness, type Harness } from "./harness.ts";

const PASSWORD = "correct horse battery staple 42";

interface PhonePage {
  name: string;
  path: string;
  ready: string;
  role?: "student" | "faculty" | "admin";
  /** Creates the data the page shows and returns the path to open instead of `path`. */
  setup?: (page: Page) => Promise<string>;
}

let accounts = 0;
async function signIn(h: Harness, page: Page, role: "student" | "faculty" | "admin"): Promise<void> {
  accounts += 1;
  const email = `layout-${role}-${accounts}@example.com`;
  const headers = { "X-DevForge-CSRF": "1", Origin: h.url };
  if (role === "student") {
    const res = await page.context().request.post("/api/auth/register", { headers, data: { email, displayName: "Layout Learner", password: PASSWORD } });
    assert.equal(res.status(), 201, await res.text());
    return;
  }
  await h.createUser({ email, name: `Layout ${role}`, password: PASSWORD, role });
  const res = await page.context().request.post("/api/auth/login", { headers, data: { email, password: PASSWORD } });
  assert.equal(res.status(), 200, await res.text());
}

/** The signed-in teacher's cohort with an assignment: the page with the item picker of long content titles. */
function teachersCohort(h: Harness) {
  return async (page: Page): Promise<string> => {
    const headers = { "X-DevForge-CSRF": "1", Origin: h.url };
    const created = await (await page.context().request.post("/api/cohorts", { headers, data: { name: "Layout cohort", description: "Phone-width check" } })).json();
    const id = (created.cohort as { id: string }).id;
    const assigned = await page.context().request.post(`/api/cohorts/${id}/assignments`, {
      headers,
      data: { kind: "project", itemId: "docker-notes-api", dueAt: "2030-01-15T12:00:00Z", instructions: "Submit a link to your repository." },
    });
    assert.equal(assigned.status(), 201);
    return `/cohorts/${id}`;
  };
}

/** How far the page scrolls sideways, and the widest elements responsible. */
async function overflow(page: Page): Promise<{ by: number; culprits: string[] }> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const by = document.documentElement.scrollWidth - width;
    const culprits: string[] = [];
    if (by > 0) {
      for (const el of document.querySelectorAll<HTMLElement>("body *")) {
        const r = el.getBoundingClientRect();
        if (r.right > width + 1 && el.closest("[data-scroll-ok], .figure__scroll, .table-scroll, .map-scroll, pre") === null) {
          culprits.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? `.${el.className.split(" ").join(".")}` : ""} (right ${Math.round(r.right)})`);
        }
      }
    }
    return { by, culprits: culprits.slice(0, 5) };
  });
}

describe("layout at phone width (390 px)", () => {
  let h: Harness;
  before(async () => {
    h = await startHarness();
  });
  after(() => h.close());

  const pages = (): PhonePage[] => [
    { name: "home", path: "/", ready: "main h1" },
    { name: "tracks", path: "/tracks", ready: ".track-row" },
    { name: "track", path: "/tracks/kubernetes", ready: "main h1" },
    { name: "lesson", path: "/tracks/postgresql/lessons/postgresql-backups-restores-migrations", ready: "article h2" },
    { name: "lab", path: "/tracks/docker/labs/docker-layer-cache-experiments", ready: "main h1" },
    { name: "simulation", path: "/tracks/kubernetes/simulations/kubernetes-reconciliation", ready: "main h1" },
    { name: "quiz", path: "/tracks/docker/quiz", ready: "main h1" },
    { name: "project", path: "/tracks/docker/projects/docker-notes-api", ready: "main h1" },
    { name: "cheat sheet", path: "/tracks/docker/lessons/docker-images-vs-containers/cheat-sheet", ready: "main h1" },
    { name: "capstones", path: "/capstones", ready: "main h1" },
    { name: "capstone with its architecture figure", path: "/capstones/capstone-a", ready: "main h1" },
    { name: "relationship graph", path: "/graph", ready: "main h1" },
    { name: "architecture studio", path: "/architecture", ready: "main h1" },
    { name: "reference architecture", path: "/architecture/web-app-with-cache", ready: "main h1" },
    { name: "learning paths", path: "/paths", ready: "main h1" },
    { name: "glossary", path: "/glossary", ready: "main h1" },
    { name: "search", path: "/search?q=cache", ready: "main h1" },
    { name: "sign-in", path: "/login", ready: "main h1" },
    { name: "playground (signed in)", path: "/tracks/postman/playground", ready: "#pg-path", role: "student" },
    { name: "dashboard (signed in)", path: "/dashboard", ready: "main h1", role: "student" },
    { name: "teacher's cohort page", path: "/cohorts", ready: ".join-code", role: "faculty", setup: teachersCohort(h) },
    { name: "administration table", path: "/admin", ready: "table", role: "admin" },
    { name: "content editor", path: "/content-editor", ready: "main h1", role: "faculty" },
  ];

  for (const lang of ["en", "hi"] as const) {
    it(`no page scrolls sideways (${lang === "en" ? "English" : "Hindi"})`, async () => {
      const failures: string[] = [];
      for (const p of pages()) {
        const { page, context, problems } = await h.newPage({ mobile: true });
        await context.addInitScript((l) => {
          try {
            localStorage.setItem("df-lang", l);
          } catch {
            // ignore
          }
        }, lang);
        if (p.role) await signIn(h, page, p.role);
        const path = p.setup ? await p.setup(page) : p.path;
        await page.goto(path);
        await page.locator(p.ready).first().waitFor();
        await page.waitForLoadState("networkidle");
        const o = await overflow(page);
        if (o.by > 0) failures.push(`${p.name} (${path}) scrolls sideways by ${o.by}px: ${o.culprits.join(", ")}`);
        assert.deepEqual(problems, [], p.name);
        await context.close();
      }
      assert.deepEqual(failures, []);
    });
  }
});

/** Text elements of the figure's visible state that run past the box drawn in the same group. */
async function textOutsideBoxes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const svg of document.querySelectorAll<SVGSVGElement>("article svg.figure__svg, main .figure svg")) {
      for (const t of svg.querySelectorAll<SVGTextElement>("text")) {
        if (t.getClientRects().length === 0 || getComputedStyle(t).visibility === "hidden") continue;
        const group = t.parentElement;
        if (!group) continue;
        const b = t.getBBox();
        const cx = b.x + b.width / 2;
        const cy = b.y + b.height / 2;
        // The box this label sits in: a rect in the same group that contains the label's centre.
        const box = [...group.children]
          .filter((c): c is SVGRectElement => c instanceof SVGRectElement)
          .map((r) => r.getBBox())
          .filter((r) => cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height)
          .sort((a, z) => a.width * a.height - z.width * z.height)[0];
        if (box && (b.x < box.x - 0.5 || b.x + b.width > box.x + box.width + 0.5)) {
          out.push(`${svg.closest("figure")?.id ?? "figure"}: "${t.textContent}" is ${Math.round(b.width)}px wide in a ${Math.round(box.width)}px box`);
        }
      }
    }
    return out;
  });
}

describe("figure text fits its boxes", () => {
  let h: Harness;
  before(async () => {
    h = await startHarness();
  });
  after(() => h.close());

  it("in every lesson, at every step (English, dark theme)", async () => {
    const bundle = JSON.parse(readFileSync(join(import.meta.dirname, "..", "build", "content.json"), "utf8")) as { lessons: { id: string; track: string }[] };
    const { page, context } = await h.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const failures: string[] = [];
    for (const l of bundle.lessons) {
      await page.goto(`/tracks/${l.track}/lessons/${l.id}`);
      await page.locator("article h2").first().waitFor();
      failures.push(...(await textOutsideBoxes(page)).map((f) => `${l.track}/${l.id} step 1 ${f}`));
      for (const fig of await page.locator(".step-diagram").all()) {
        const steps = Number(await fig.getAttribute("data-steps")) || 1;
        for (let s = 2; s <= steps; s++) {
          await fig.getByRole("button", { name: "Next" }).click();
          failures.push(...(await textOutsideBoxes(page)).map((f) => `${l.track}/${l.id} step ${s} ${f}`));
        }
      }
    }
    await context.close();
    assert.deepEqual([...new Set(failures)], []);
  });

  for (const scheme of ["dark", "light"] as const) {
    for (const lang of ["en", "hi"] as const) {
      it(`the corrected figures, ${scheme} theme, ${lang === "en" ? "English" : "Hindi"}`, async () => {
        const { page, context, problems } = await h.newPage({ colorScheme: scheme });
        await context.addInitScript((l) => localStorage.setItem("df-lang", l), lang);
        await page.emulateMedia({ reducedMotion: "reduce" });
        for (const path of ["/tracks/postgresql/lessons/postgresql-backups-restores-migrations", "/tracks/kubernetes/lessons/kubernetes-probes-requests-and-limits", "/tracks/redis/lessons/redis-cache-aside-with-postgresql"]) {
          await page.goto(path);
          await page.locator("article h2").first().waitFor();
          const failures: string[] = [];
          for (const fig of await page.locator(".step-diagram").all()) {
            const steps = Number(await fig.getAttribute("data-steps")) || 1;
            failures.push(...(await textOutsideBoxes(page)));
            for (let s = 2; s <= steps; s++) {
              await fig.getByRole("button", { name: lang === "en" ? "Next" : /अगला/ }).click();
              failures.push(...(await textOutsideBoxes(page)));
            }
          }
          assert.deepEqual([...new Set(failures)], [], path);
        }
        await page.goto("/tracks/postgresql/lessons/postgresql-backups-restores-migrations");
        await page.locator("article h2").first().waitFor();
        assert.ok(await page.locator("svg text", { hasText: "002_add_category_to_products.sql" }).count(), "the figure names the lesson's file");
        assert.deepEqual(problems, []);
        await context.close();
      });
    }
  }
});
