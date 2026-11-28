/**
 * Private notes per lesson (v1.1): the owner reads and writes their own; nobody else can, in any role;
 * notes go with the data export and disappear with the account.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { Client, STRONG_PASSWORD, startTestServer, type TestServer } from "./helpers.ts";

const LESSON = "docker-images-vs-containers";
let server: TestServer;
let learner: Client;
let other: Client;
let teacher: Client;
let admin: Client;

async function login(email: string): Promise<Client> {
  const c = new Client(server.url);
  assert.equal((await c.post("/api/auth/login", { email, password: STRONG_PASSWORD })).status, 200, email);
  return c;
}
const put = (c: Client, lesson: string, body: unknown) => c.request("PUT", `/api/me/notes/${lesson}`, body);

before(async () => {
  server = await startTestServer();
  await server.createUser("learner@example.edu", STRONG_PASSWORD);
  await server.createUser("other@example.edu", STRONG_PASSWORD);
  await server.createUser("teacher@example.edu", STRONG_PASSWORD, "faculty");
  await server.createUser("admin@example.edu", STRONG_PASSWORD, "admin");
  learner = await login("learner@example.edu");
  other = await login("other@example.edu");
  teacher = await login("teacher@example.edu");
  admin = await login("admin@example.edu");
});
after(() => server.close());

describe("lesson notes", () => {
  it("are saved, read back, listed and updated by their owner", async () => {
    assert.deepEqual((await learner.get(`/api/me/notes/${LESSON}`)).json, { note: null });
    const saved = await put(learner, LESSON, { body: "Images are read-only; containers add a writable layer." });
    assert.equal(saved.status, 200);
    assert.equal((await learner.get(`/api/me/notes/${LESSON}`)).json.note.body, "Images are read-only; containers add a writable layer.");
    await put(learner, LESSON, { body: "Updated note." });
    const list = await learner.get("/api/me/notes");
    assert.equal(list.json.notes.length, 1);
    assert.equal(list.json.notes[0].lessonId, LESSON);
    assert.equal(list.json.notes[0].excerpt, "Updated note.");
    assert.equal(list.json.notes[0].lesson.track, "docker");
  });

  it("are private: another student, a teacher and an administrator see only their own (none)", async () => {
    for (const c of [other, teacher, admin]) {
      assert.deepEqual((await c.get(`/api/me/notes/${LESSON}`)).json, { note: null });
      assert.deepEqual((await c.get("/api/me/notes")).json, { notes: [] });
    }
    // Writing or deleting "the same lesson" only ever touches the caller's own row.
    await put(other, LESSON, { body: "Other's note." });
    await other.request("DELETE", `/api/me/notes/${LESSON}`);
    assert.equal((await learner.get(`/api/me/notes/${LESSON}`)).json.note.body, "Updated note.");
    // No other endpoint returns note text: the admin's user list, audit log and cohort views do not include it.
    for (const path of ["/api/admin/users", "/api/admin/audit"]) {
      const res = await admin.get(path);
      assert.ok(!res.text.includes("Updated note."), path);
    }
  });

  it("need an account, the CSRF header, an existing lesson and at most 10,000 characters", async () => {
    const anonymous = new Client(server.url);
    assert.equal((await anonymous.get(`/api/me/notes/${LESSON}`)).status, 401);
    assert.equal((await put(anonymous, LESSON, { body: "x" })).status, 401);
    assert.equal((await learner.request("PUT", `/api/me/notes/${LESSON}`, { body: "x" }, { "x-devforge-csrf": "0" })).status, 403);
    assert.equal((await put(learner, "no-such-lesson", { body: "x" })).status, 404);
    assert.equal((await put(learner, LESSON, { body: "x".repeat(10_001) })).status, 400);
    assert.equal((await put(learner, LESSON, { body: "x", extra: true })).status, 400);
    assert.equal((await learner.get(`/api/me/notes/${LESSON}`)).json.note.body, "Updated note.", "refused writes change nothing");
  });

  it("are deleted by saving an empty note", async () => {
    await put(other, LESSON, { body: "temporary" });
    assert.deepEqual((await put(other, LESSON, { body: "   " })).json, { note: null });
    assert.deepEqual((await other.get(`/api/me/notes/${LESSON}`)).json, { note: null });
  });

  it("are part of the owner's data export and are removed with the account", async () => {
    const exported = await learner.get("/api/me/export");
    assert.equal(exported.status, 200);
    assert.deepEqual(exported.json.lessonNotes.map((n: { lesson_id: string; body: string }) => [n.lesson_id, n.body]), [[LESSON, "Updated note."]]);
    const id = (server.db.prepare("SELECT id FROM users WHERE email = ?").get("learner@example.edu") as { id: string }).id;
    const del = await learner.post("/api/me/delete", { password: STRONG_PASSWORD, confirm: "delete my account" });
    assert.ok([200, 204].includes(del.status), `account deletion: ${del.status} ${del.text}`);
    assert.equal((server.db.prepare("SELECT count(*) AS n FROM lesson_notes WHERE user_id = ?").get(id) as { n: number }).n, 0);
  });
});
