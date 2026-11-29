import { useEffect } from "react";
import { CourseworkPanels } from "./Coursework.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { useI18n, type MessageKey } from "../lib/i18n.tsx";
import { Link, navigate } from "../lib/router.tsx";
import type { Bookmark, ProgressResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

const BOOKMARK_TYPE: Record<Bookmark["type"], MessageKey> = { track: "dashboard.typeTrack", lesson: "dashboard.typeLesson", path: "dashboard.typePath" };

export function DashboardPage() {
  const { t, rich, contentLang } = useI18n();
  useTitle(t("dashboard.title"));
  const { user } = useAuth();
  useEffect(() => {
    if (user === null) navigate("/login?next=%2Fdashboard", { replace: true });
  }, [user]);
  const progress = useApi<ProgressResponse>(user ? "/api/me/progress" : null);
  const bookmarks = useApi<{ bookmarks: Bookmark[] }>(user ? "/api/me/bookmarks" : null);
  const notes = useApi<{ notes: { lessonId: string; lesson: { title: string; track: string } | null; excerpt: string; updatedAt: string }[] }>(user ? "/api/me/notes" : null);

  if (!user) return <div className="page"><Loading /></div>;
  if (progress.error) return <div className="page"><ErrorState error={progress.error} onRetry={progress.reload} /></div>;
  const p = progress.data;
  const started = p?.tracks.filter((tr) => tr.total > 0) ?? [];

  return (
    <div className="page">
      <h1>{t("dashboard.title")}</h1>
      <p className="lede">{t("dashboard.signedInAs", { name: user.displayName })}</p>
      {!p ? (
        <Loading />
      ) : (
        <>
          <div className="stat-row">
            <div className="stat">
              <b>{p.totals.lessonsCompleted}</b>
              <span>{t("dashboard.statCompleted")}</span>
            </div>
            <div className="stat">
              <b>{p.totals.lessonsInProgress}</b>
              <span>{t("dashboard.statInProgress")}</span>
            </div>
            <div className="stat">
              <b>{p.totals.lessonsAvailable}</b>
              <span>{t("dashboard.statPublished")}</span>
            </div>
          </div>

          <div className="split" style={{ alignItems: "start" }}>
            <section aria-labelledby="recent-h">
              <h2 id="recent-h">{t("dashboard.recentActivity")}</h2>
              {p.recent.length === 0 ? (
                <p className="muted">
                  {rich("dashboard.nothingYet", {
                    lesson: (
                      <Link to="/tracks/docker/lessons/docker-images-vs-containers" lang={contentLang}>
                        Images vs Containers{/* i18n-ignore: a lesson title (English content) */}
                      </Link>
                    ),
                  })}
                </p>
              ) : (
                <ul className="link-list">
                  {p.recent.map((r) => (
                    <li key={r.lessonId}>
                      <Link to={`/tracks/${r.track}/lessons/${r.lessonId}`} lang={contentLang}>{r.title}</Link>
                      <span className={`tag${r.status === "completed" ? " tag--done" : ""}`}>
                        {r.status === "completed" ? t("dashboard.completedOn", { date: formatDate(r.completedAt ?? r.updatedAt) }) : t("dashboard.inProgress")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="tracks-h">
              <h2 id="tracks-h">{t("dashboard.tracksWithLessons")}</h2>
              <ul className="progress-list">
                {started.map((tr) => (
                  <li key={tr.slug}>
                    <Link to={`/tracks/${tr.slug}`} lang={contentLang}>{tr.shortTitle}</Link>
                    <div className="bar" role="progressbar" aria-label={t("dashboard.trackProgress", { track: tr.shortTitle })} aria-valuemin={0} aria-valuemax={tr.total} aria-valuenow={tr.completed}>
                      <span style={{ width: `${tr.total ? (tr.completed / tr.total) * 100 : 0}%` }} />
                    </div>
                    <span>
                      {tr.completed}/{tr.total}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="small faint">{t("dashboard.tracksAppear")}</p>
            </section>
          </div>

          <CourseworkPanels />

          <section className="section" aria-labelledby="saved-h">
            <h2 id="saved-h">{t("dashboard.savedForLater")}</h2>
            {bookmarks.data && bookmarks.data.bookmarks.length === 0 ? (
              <p className="muted">{t("dashboard.savedEmpty")}</p>
            ) : (
              <ul className="link-list">
                {bookmarks.data?.bookmarks.map((b) => (
                  <li key={`${b.type}:${b.id}`}>
                    {b.available && b.url ? <Link to={b.url} lang={contentLang}>{b.title}</Link> : <span className="muted">{t("dashboard.noLongerAvailable", { id: b.id })}</span>}
                    <span className="small faint">{b.type in BOOKMARK_TYPE ? t(BOOKMARK_TYPE[b.type]) : b.type}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section" aria-labelledby="notes-list-h">
            <h2 id="notes-list-h">{t("dashboard.myNotes")}</h2>
            {notes.data && notes.data.notes.length === 0 ? (
              <p className="muted">{t("dashboard.notesEmpty")}</p>
            ) : (
              <ul className="link-list">
                {notes.data?.notes.map((n) => (
                  <li key={n.lessonId}>
                    {n.lesson ? <Link to={`/tracks/${n.lesson.track}/lessons/${n.lessonId}`} lang={contentLang}>{n.lesson.title}</Link> : <span className="muted">{t("dashboard.noLongerAvailable", { id: n.lessonId })}</span>}
                    <span className="small faint">{n.excerpt}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
