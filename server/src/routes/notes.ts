/**
 * Private notes per lesson (v1.1). Every query is scoped to the signed-in user (ctx.user.id); there is no
 * endpoint that reads another person's notes, for any role. Saving an empty note deletes it.
 */
import { z } from "zod/v4";
import { noContent, ok, readJson } from "../http/context.ts";
import { notFound } from "../http/errors.ts";
import type { Router } from "../http/router.ts";
import type { AppDeps } from "./deps.ts";

export const MAX_NOTE_LENGTH = 10_000;
const NoteBody = z.object({ body: z.string().max(MAX_NOTE_LENGTH, `Notes are limited to ${MAX_NOTE_LENGTH.toLocaleString("en")} characters.`) }).strict();

interface NoteRow {
  lesson_id: string;
  body: string;
  created_at: string;
  updated_at: string;
}

export function registerNoteRoutes(router: Router, { db, content }: AppDeps): void {
  router.get(
    "/api/me/notes",
    (ctx) => {
      const rows = db.prepare("SELECT lesson_id, body, created_at, updated_at FROM lesson_notes WHERE user_id = ? ORDER BY updated_at DESC").all(ctx.user?.id ?? "") as unknown as NoteRow[];
      const notes = rows.map((r) => {
        const lesson = content.getLesson(r.lesson_id);
        return {
          lessonId: r.lesson_id,
          lesson: lesson ? { title: lesson.title, track: lesson.track } : null,
          excerpt: r.body.length > 160 ? `${r.body.slice(0, 157).trimEnd()}…` : r.body,
          updatedAt: r.updated_at,
        };
      });
      return ok({ notes });
    },
    { auth: "user" },
  );

  router.get(
    "/api/me/notes/:lessonId",
    (ctx) => {
      if (!content.getLesson(ctx.params.lessonId ?? "")) throw notFound("Lesson");
      const row = db.prepare("SELECT lesson_id, body, created_at, updated_at FROM lesson_notes WHERE user_id = ? AND lesson_id = ?").get(ctx.user?.id ?? "", ctx.params.lessonId ?? "") as unknown as NoteRow | undefined;
      return ok({ note: row ? { body: row.body, updatedAt: row.updated_at } : null });
    },
    { auth: "user" },
  );

  router.put(
    "/api/me/notes/:lessonId",
    async (ctx) => {
      const lesson = content.getLesson(ctx.params.lessonId ?? "");
      if (!lesson) throw notFound("Lesson");
      const { body } = await readJson(ctx, NoteBody);
      const userId = ctx.user?.id ?? "";
      if (!body.trim()) {
        db.prepare("DELETE FROM lesson_notes WHERE user_id = ? AND lesson_id = ?").run(userId, lesson.id);
        return ok({ note: null });
      }
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO lesson_notes (user_id, lesson_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id, lesson_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
      ).run(userId, lesson.id, body, now, now);
      return ok({ note: { body, updatedAt: now } });
    },
    { auth: "user" },
  );

  router.delete(
    "/api/me/notes/:lessonId",
    (ctx) => {
      db.prepare("DELETE FROM lesson_notes WHERE user_id = ? AND lesson_id = ?").run(ctx.user?.id ?? "", ctx.params.lessonId ?? "");
      return noContent();
    },
    { auth: "user" },
  );
}
