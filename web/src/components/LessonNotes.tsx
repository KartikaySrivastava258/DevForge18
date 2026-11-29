import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { formatDateTime, useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";

const MAX = 10_000;

/**
 * The learner's private note for one lesson (v1.1). Saved on request (Save, or Ctrl/Cmd+Enter), never sent
 * anywhere else: only the learner's own /api/me/notes endpoints read it. Saving an empty note deletes it.
 */
/** Kept as data, so messages are shown in the language chosen when they are shown. */
type NoteStatus = { kind: "saved"; at: string } | { kind: "deleted" } | null;
type NoteError = { kind: "load" | "save" } | { kind: "server"; message: string };

export function LessonNotes({ lessonId }: { lessonId: string }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { t, rich } = useI18n();
  const [text, setText] = useState("");
  const [saved, setSaved] = useState<{ body: string; updatedAt: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<NoteStatus>(null);
  const [error, setError] = useState<NoteError | null>(null);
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
        if (!ctrl.signal.aborted) setError(err instanceof ApiError ? { kind: "server", message: err.message } : { kind: "load" });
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
      setStatus(r.note ? { kind: "saved", at: r.note.updatedAt } : { kind: "deleted" });
    } catch (err) {
      setError(err instanceof ApiError ? { kind: "server", message: err.message } : { kind: "save" });
    } finally {
      setBusy(false);
    }
  };

  const statusText = !status
    ? ""
    : status.kind === "saved"
      ? t("components.noteSavedAt", { time: formatDateTime(status.at, { hour: "2-digit", minute: "2-digit" }) })
      : t("components.noteDeleted");
  const errorText = !error
    ? null
    : error.kind === "server"
      ? error.message
      : t(error.kind === "load" ? "components.noteLoadFailed" : "components.noteSaveFailed");
  const count = { length: text.length, max: MAX };

  return (
    <section className="section notes" aria-labelledby="notes-h">
      <h2 id="notes-h">{t("components.notesTitle")}</h2>
      {!user ? (
        <p className="muted">
          {rich("components.notesSignIn", { link: (chunks) => <Link to={`/login?next=${encodeURIComponent(pathname)}`}>{chunks}</Link> })}
        </p>
      ) : (
        <form onSubmit={save} noValidate>
          <div className="field">
            <label htmlFor="lesson-note">{t("components.noteLabel")}</label>
            <p id="lesson-note-help" className="muted notes__help">
              {t("components.noteHelp")}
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
                setStatus(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void save();
              }}
            />
            <p id="lesson-note-count" className="muted notes__count">
              {saved && !dirty
                ? t("components.noteCountSaved", { ...count, date: formatDate(saved.updatedAt) })
                : dirty
                  ? t("components.noteCountUnsaved", count)
                  : t("components.noteCount", count)}
            </p>
          </div>
          {error ? (
            <p className="notice notice--danger" role="alert">
              {errorText}
            </p>
          ) : null}
          <button type="submit" className="btn btn--primary" disabled={busy || !loaded || !dirty}>
            {busy ? t("components.noteSaving") : text.trim() || !saved ? t("components.noteSave") : t("components.noteDelete")}
          </button>
          <p className="sr-only" aria-live="polite">
            {statusText}
          </p>
          {statusText ? (
            <p className="muted notes__status" aria-hidden="true">
              {statusText}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
