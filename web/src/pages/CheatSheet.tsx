import { useEffect, useState } from "react";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading, NotFoundState } from "../components/States.tsx";
import { LevelTag } from "../components/Tags.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { Link } from "../lib/router.tsx";
import type { CheatSheet } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

const KIND_LABEL: Record<CheatSheet["commands"][number]["kind"], string> = { bash: "Shell", sql: "SQL", redis: "Redis" };

/**
 * A lesson's cheat sheet (v1.1), generated from the lesson at build time: the idea, the objectives, the commands
 * it runs, its common mistakes and its glossary terms. Printable on one or two pages; signed-in learners can add
 * their private note, which is fetched only into their own browser and never stored with the sheet.
 */
export function CheatSheetPage({ trackSlug, lessonId }: { trackSlug: string; lessonId: string }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<{ cheatSheet: CheatSheet }>(`/api/lessons/${lessonId}/cheat-sheet`);
  const sheet = data?.cheatSheet;
  useTitle(sheet ? `Cheat sheet: ${sheet.title}` : "Cheat sheet");
  const [withNote, setWithNote] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!withNote || !user) return;
    api<{ note: { body: string } | null }>(`/api/me/notes/${lessonId}`)
      .then((r) => setNote(r.note?.body ?? ""))
      .catch((err) => setNoteError(err instanceof ApiError ? err.message : "Could not load your note."));
  }, [withNote, user, lessonId]);

  if (error instanceof ApiError && error.status === 404) return <NotFoundState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !sheet) return <Loading label="Loading the cheat sheet" />;
  if (sheet.track !== trackSlug) return <NotFoundState />;
  const lessonUrl = `/tracks/${sheet.track}/lessons/${sheet.id}`;

  return (
    <div className="page page--narrow cheat-sheet">
      <div className="no-print">
        <Crumbs items={[{ label: "Tracks", to: "/tracks" }, { label: sheet.trackTitle, to: `/tracks/${sheet.track}` }, { label: sheet.title, to: lessonUrl }, { label: "Cheat sheet" }]} />
      </div>
      <header className="cheat-sheet__head">
        <p className="cheat-sheet__kicker">
          DevForge 18 · {sheet.trackTitle} · cheat sheet
        </p>
        <h1>{sheet.title}</h1>
        <p className="muted">
          <LevelTag level={sheet.level} /> Generated from the lesson (version {sheet.contentVersion}, reviewed {formatDate(sheet.lastReviewed)}). Full lesson:{" "}
          <Link to={lessonUrl}>{`${location.origin}${lessonUrl}`}</Link>
        </p>
      </header>

      <div className="cheat-sheet__actions no-print">
        <button type="button" className="btn btn--primary" onClick={() => window.print()}>
          Print or save as PDF
        </button>
        {user ? (
          <label className="check-label">
            <input type="checkbox" checked={withNote} onChange={(e) => setWithNote(e.target.checked)} /> Include my note (private: shown and printed only here)
          </label>
        ) : null}
      </div>

      <section aria-labelledby="cs-idea-h">
        <h2 id="cs-idea-h">The idea</h2>
        <div className="article cheat-sheet__prose" dangerouslySetInnerHTML={{ __html: sheet.ideaHtml }} />
      </section>

      <section aria-labelledby="cs-goals-h">
        <h2 id="cs-goals-h">You should be able to</h2>
        <ul>
          {sheet.learningObjectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="cs-cmd-h">
        <h2 id="cs-cmd-h">Commands from the lesson</h2>
        {sheet.commands.length === 0 ? (
          <p className="muted">This lesson has no commands to run{sheet.verification === "docs-checked" ? " (it is checked against the official documentation)" : ""}.</p>
        ) : (
          <>
            {sheet.commands.map((g, i) => (
              <figure key={i} className="cheat-sheet__commands">
                <figcaption>{KIND_LABEL[g.kind]}</figcaption>
                <pre tabIndex={0}>
                  <code>{g.lines.join("\n")}</code>
                </pre>
              </figure>
            ))}
            <p className="muted small">
              In the order the lesson runs them{sheet.omittedCommands ? `; ${sheet.omittedCommands} setup and helper lines are left out (see the lesson)` : ""}.
            </p>
          </>
        )}
      </section>

      {sheet.mistakesHtml ? (
        <section aria-labelledby="cs-mistakes-h">
          <h2 id="cs-mistakes-h">Common mistakes</h2>
          <div className="article cheat-sheet__prose" dangerouslySetInnerHTML={{ __html: sheet.mistakesHtml }} />
        </section>
      ) : null}

      {sheet.glossary.length ? (
        <section aria-labelledby="cs-terms-h">
          <h2 id="cs-terms-h">Terms</h2>
          <dl className="cheat-sheet__terms">
            {sheet.glossary.map((t) => (
              <div key={t.id}>
                <dt>{t.term}</dt>
                <dd>{t.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {withNote ? (
        <section aria-labelledby="cs-note-h">
          <h2 id="cs-note-h">My note</h2>
          {noteError ? (
            <p className="notice notice--danger" role="alert">
              {noteError}
            </p>
          ) : note === null ? (
            <p className="muted">Loading your note…</p>
          ) : note ? (
            <p className="cheat-sheet__note">{note}</p>
          ) : (
            <p className="muted">
              You have no note on this lesson yet. <Link to={`${lessonUrl}#notes-h`}>Write one in the lesson.</Link>
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
