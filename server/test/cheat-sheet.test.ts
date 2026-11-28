import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Client, startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
before(async () => {
  server = await startTestServer();
});
after(() => server.close());

describe("GET /api/lessons/:id/cheat-sheet", () => {
  it("returns the sheet generated from the lesson, without self-check answers", async () => {
    const res = await new Client(server.url).get("/api/lessons/docker-images-vs-containers/cheat-sheet");
    assert.equal(res.status, 200);
    const s = res.json.cheatSheet;
    assert.equal(s.track, "docker");
    assert.match(s.ideaHtml, /read-only package/);
    assert.ok(s.commands.length > 0 && s.commands.every((g: { lines: string[] }) => g.lines.every((l) => !/^(cd|mkdir) /.test(l))));
    assert.ok(s.commands.flatMap((g: { lines: string[] }) => g.lines).some((l: string) => l.startsWith("docker ")));
    assert.ok(s.glossary.some((t: { id: string }) => t.id === "docker-container"));
    assert.ok(!/"answer"|explanation/.test(res.text), "no self-check answers or explanations");
  });
  it("is 404 for an unknown lesson", async () => {
    assert.equal((await new Client(server.url).get("/api/lessons/no-such-lesson/cheat-sheet")).status, 404);
  });
});
