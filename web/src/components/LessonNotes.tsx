import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { Link, useLocation } from "../lib/router.tsx";

const MAX = 10_000;

/**
 * The learner's private note for one lesson (v1.1). Saved on request (Save, or Ctrl/Cmd+Enter), never sent
 * anywhere else: only the learner's own /api/me/notes endpoints read it. Saving an empty note deletes it.
 */
export function LessonNotes({ lessonId }: { lessonId: string }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<{ body: string; updatedAt: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    const ctrl = new AbortController();
    api<{ note: { body: string; updatedAt: string } | null }>(`/api/me/notes/${lessonId}`, { signal: ctrl.signal })
      .then((r) => {
        setSaved(r.note);
        setText(r.note?.body ?? "");
        setLoaded(true);
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) setError(err instanceof ApiError ? err.message : "Could not load your note.");
      });
    return () => ctrl.abort();
  }, [lessonId, user]);

  const dirty = text !== (saved?.body ?? "");

  // Leaving with unsaved changes asks first (browsers show their own wording).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ note: { body: string; updatedAt: string } | null }>(`/api/me/notes/${lessonId}`, { method: "PUT", body: { body: text } });
      setSaved(r.note);
      if (!r.note) setText("");
      setStatus(r.note ? `Note saved at ${new Date(r.note.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.` : "Note deleted.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save your note. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section notes" aria-labelledby="notes-h">
      <h2 id="notes-h">My notes</h2>
      {!user ? (
        <p className="muted">
          <Link to={`/login?next=${encodeURIComponent(pathname)}`}>Sign in</Link> to keep private notes on this lesson.
        </p>
      ) : (
        <form onSubmit={save} noValidate>
          <div className="field">
            <label htmlFor="lesson-note">Your note on this lesson</label>
            <p id="lesson-note-help" className="muted notes__help">
              Private: only you can see it, not your teachers or administrators. Included in your data export.
            </p>
            <textarea
              id="lesson-note"
              rows={6}
              maxLength={MAX}
              value={text}
              disabled={!loaded}
              aria-describedby="lesson-note-help lesson-note-count"
              onChange={(e) => {
                setText(e.target.value);
                setStatus("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
              }}
            />
            <p id="lesson-note-count" className="muted notes__count">
              {text.length.toLocaleString("en")} / {MAX.toLocaleString("en")} characters
              {saved && !dirty ? ` · saved ${formatDate(saved.updatedAt)}` : dirty ? " · not saved yet" : ""}
            </p>
          </div>
          {error ? (
            <p className="notice notice--danger" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn btn--primary" disabled={busy || !loaded || !dirty}>
            {busy ? "Saving…" : text.trim() || !saved ? "Save note" : "Delete note"}
          </button>
          <p className="sr-only" aria-live="polite">
            {status}
          </p>
          {status ? (
            <p className="muted notes__status" aria-hidden="true">
              {status}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
