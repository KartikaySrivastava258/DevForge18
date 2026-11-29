import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Client, startTestServer } from "./helpers.ts";

/** The Hindi lesson in content/translations/hi (docs/translations.md). */
const LESSON = "docker-images-vs-containers";
const DEVANAGARI = /[ऀ-ॿ]/;

describe("translated lessons API (v1.1)", () => {
  let server: Awaited<ReturnType<typeof startTestServer>>;
  let c: Client;
  before(async () => {
    server = await startTestServer();
    c = new Client(server.url);
  });
  after(() => server.close());

  it("lists the languages a lesson can be read in", async () => {
    const res = await c.get(`/api/lessons/${LESSON}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.lesson.translations, [{ language: "hi", status: "machine-draft", stale: false }]);
    assert.ok(!DEVANAGARI.test(res.json.lesson.html), "the English lesson is unchanged");
  });

  it("serves the translation with the English heading ids and no answers", async () => {
    const english = (await c.get(`/api/lessons/${LESSON}`)).json.lesson;
    const res = await c.get(`/api/lessons/${LESSON}/translations/hi`);
    assert.equal(res.status, 200);
    const t = res.json.translation;
    assert.equal(t.language, "hi");
    assert.equal(t.status, "machine-draft");
    assert.equal(t.reviewedBy, null);
    assert.ok(DEVANAGARI.test(t.title) && DEVANAGARI.test(t.html));
    assert.deepEqual(
      t.toc.map((x: { id: string }) => x.id),
      english.toc.map((x: { id: string }) => x.id),
    );
    assert.deepEqual(
      t.selfCheck.map((q: { id: string; options: { id: string }[] }) => [q.id, q.options.map((o) => o.id)]),
      english.selfCheck.map((q: { id: string; options: { id: string }[] }) => [q.id, q.options.map((o) => o.id)]),
    );
    assert.ok(!/"answer"|explanation/.test(JSON.stringify(t.selfCheck)), "answers and explanations stay on the server");
    assert.match(t.html, /<pre tabindex="0" lang="en">/, "code is marked English");
    assert.match(t.html, /data-copy>कॉपी करें</, "the build's labels are Hindi");
  });

  it("answers 404 for a language or lesson without a translation", async () => {
    assert.equal((await c.get(`/api/lessons/${LESSON}/translations/fr`)).status, 404);
    assert.equal((await c.get(`/api/lessons/airflow-dags-and-tasks/translations/hi`)).status, 404, "a lesson not translated yet");
    assert.equal((await c.get(`/api/lessons/no-such-lesson/translations/hi`)).status, 404);
  });

  it("grades the same answers in every language and explains in the one asked for", async () => {
    const answers = { "shared-writes": "b", "stop-vs-remove": "a", "rebuild-running": "b", "latest-tag": "b" };
    const en = await c.post(`/api/lessons/${LESSON}/check`, { answers });
    const hi = await c.post(`/api/lessons/${LESSON}/check`, { answers, language: "hi" });
    assert.equal(en.status, 200);
    assert.equal(hi.status, 200);
    assert.equal(hi.json.score, en.json.score);
    assert.equal(hi.json.passed, true);
    assert.ok(!DEVANAGARI.test(en.json.results[0].explanation));
    assert.ok(DEVANAGARI.test(hi.json.results[0].explanation));
    const wrong = await c.post(`/api/lessons/${LESSON}/check`, { answers: { ...answers, "shared-writes": "a" }, language: "hi" });
    assert.equal(wrong.json.results[0].explanation, undefined, "a wrong answer still reveals nothing");
    assert.equal((await c.post(`/api/lessons/${LESSON}/check`, { answers, language: "xx" })).status, 400);
  });

  it("marks translated lessons in track listings, leaving others unchanged", async () => {
    const res = await c.get(`/api/tracks/docker`);
    assert.equal(res.status, 200);
    const lessons = res.json.track?.lessons ?? res.json.lessons;
    const translated = lessons.find((l: { id: string }) => l.id === LESSON);
    assert.equal(translated.translations[0].language, "hi");
    assert.ok(DEVANAGARI.test(translated.translations[0].title));
    // A track whose lessons are not translated yet answers exactly as before.
    const airflow = await c.get(`/api/tracks/airflow`);
    const untranslated = airflow.json.track?.lessons ?? airflow.json.lessons;
    assert.ok(untranslated.length > 0);
    for (const l of untranslated) assert.equal("translations" in l, false);
  });
});
