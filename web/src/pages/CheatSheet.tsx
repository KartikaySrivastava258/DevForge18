import { useEffect, useState } from "react";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading, NotFoundState } from "../components/States.tsx";
import { LevelTag } from "../components/Tags.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { CheatSheet } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";


/**
 * A lesson's cheat sheet (v1.1), generated from the lesson at build time: the idea, the objectives, the commands
 * it runs, its common mistakes and its glossary terms. Printable on one or two pages; signed-in learners can add
 * their private note, which is fetched only into their own browser and never stored with the sheet.
 */
export function CheatSheetPage({ trackSlug, lessonId }: { trackSlug: string; lessonId: string }) {
  const { t, rich, contentLang } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<{ cheatSheet: CheatSheet }>(`/api/lessons/${lessonId}/cheat-sheet`);
  const sheet = data?.cheatSheet;
  useTitle(sheet ? t("cheatSheet.titleWith", { title: sheet.title }) : t("cheatSheet.title"));
  const [withNote, setWithNote] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  useEffect(() => {
    if (!withNote || !user) return;
    api<{ note: { body: string } | null }>(`/api/me/notes/${lessonId}`)
      .then((r) => setNote(r.note?.body ?? ""))
      .catch((err) => setNoteError(err instanceof ApiError ? err.message : t("cheatSheet.noteFailed")));
  }, [withNote, user, lessonId, t]);

  if (error instanceof ApiError && error.status === 404) return <NotFoundState />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !sheet) return <Loading label={t("cheatSheet.loading")} />;
  if (sheet.track !== trackSlug) return <NotFoundState />;
  const lessonUrl = `/tracks/${sheet.track}/lessons/${sheet.id}`;
  // SQL and Redis are names and stay as they are; only "Shell" is a word.
  const kindLabel = (kind: CheatSheet["commands"][number]["kind"]): string => (kind === "bash" ? t("cheatSheet.kindShell") : kind === "sql" ? "SQL" : "Redis");

  return (
    <div className="page page--narrow cheat-sheet">
      <div className="no-print">
        <Crumbs
          items={[
            { label: t("common.navTracks"), to: "/tracks" },
            { label: sheet.trackTitle, to: `/tracks/${sheet.track}` },
            { label: sheet.title, to: lessonUrl },
            { label: t("cheatSheet.title") },
          ]}
        />
      </div>
      <header className="cheat-sheet__head">
        <p className="cheat-sheet__kicker">
          {rich("cheatSheet.kicker", { track: <span lang={contentLang}>{sheet.trackTitle}</span> })}
        </p>
        <h1 lang={contentLang}>{sheet.title}</h1>
        <p className="muted">
          <LevelTag level={sheet.level} />{" "}
          {rich("cheatSheet.generated", {
            version: sheet.contentVersion,
            date: formatDate(sheet.lastReviewed),
            link: <Link to={lessonUrl}>{`${location.origin}${lessonUrl}`}</Link>, // i18n-ignore: a URL
          })}
        </p>
      </header>

      <div className="cheat-sheet__actions no-print">
        <button type="button" className="btn btn--primary" onClick={() => window.print()}>
          {t("cheatSheet.print")}
        </button>
        {user ? (
          <label className="check-label">
            <input type="checkbox" checked={withNote} onChange={(e) => setWithNote(e.target.checked)} /> {t("cheatSheet.includeNote")}
          </label>
        ) : null}
      </div>

      <section aria-labelledby="cs-idea-h">
        <h2 id="cs-idea-h">{t("cheatSheet.idea")}</h2>
        <div className="article cheat-sheet__prose" lang={contentLang} dangerouslySetInnerHTML={{ __html: sheet.ideaHtml }} />
      </section>

      <section aria-labelledby="cs-goals-h">
        <h2 id="cs-goals-h">{t("cheatSheet.objectives")}</h2>
        <ul lang={contentLang}>
          {sheet.learningObjectives.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="cs-cmd-h">
        <h2 id="cs-cmd-h">{t("cheatSheet.commands")}</h2>
        {sheet.commands.length === 0 ? (
          <p className="muted">{sheet.verification === "docs-checked" ? t("cheatSheet.noCommandsDocs") : t("cheatSheet.noCommands")}</p>
        ) : (
          <>
            {sheet.commands.map((g, i) => (
              <figure key={i} className="cheat-sheet__commands">
                <figcaption>{kindLabel(g.kind)}</figcaption>
                <pre tabIndex={0}>
                  <code>{g.lines.join("\n")}</code>
                </pre>
              </figure>
            ))}
            <p className="muted small">
              {sheet.omittedCommands ? t("cheatSheet.orderOmitted", { count: sheet.omittedCommands }) : t("cheatSheet.order")}
            </p>
          </>
        )}
      </section>

      {sheet.mistakesHtml ? (
        <section aria-labelledby="cs-mistakes-h">
          <h2 id="cs-mistakes-h">{t("cheatSheet.mistakes")}</h2>
          <div className="article cheat-sheet__prose" lang={contentLang} dangerouslySetInnerHTML={{ __html: sheet.mistakesHtml }} />
        </section>
      ) : null}

      {sheet.glossary.length ? (
        <section aria-labelledby="cs-terms-h">
          <h2 id="cs-terms-h">{t("cheatSheet.terms")}</h2>
          <dl className="cheat-sheet__terms" lang={contentLang}>
            {sheet.glossary.map((term) => (
              <div key={term.id}>
                <dt>{term.term}</dt>
                <dd>{term.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {withNote ? (
        <section aria-labelledby="cs-note-h">
          <h2 id="cs-note-h">{t("cheatSheet.myNote")}</h2>
          {noteError ? (
            <p className="notice notice--danger" role="alert">
              {noteError}
            </p>
          ) : note === null ? (
            <p className="muted">{t("cheatSheet.loadingNote")}</p>
          ) : note ? (
            <p className="cheat-sheet__note">{note}</p>
          ) : (
            <p className="muted">
              {rich("cheatSheet.noNote", { write: (text) => <Link to={`${lessonUrl}#notes-h`}>{text}</Link> })}
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
