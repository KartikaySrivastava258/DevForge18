import { BookmarkButton } from "../components/BookmarkButton.tsx";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { LevelTag } from "../components/Tags.tsx";
import { useAuth } from "../lib/auth.tsx";
import { formatDate, hours } from "../lib/format.ts";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { MyQuizResult, PathResponse, PathsResponse, TracksResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

export function PathsPage() {
  const { t, contentLang } = useI18n();
  useTitle(t("paths.title"));
  const paths = useApi<PathsResponse>("/api/paths", { cache: true });
  const tracks = useApi<TracksResponse>("/api/tracks", { cache: true });
  const name = (slug: string) => tracks.data?.tracks.find((tr) => tr.slug === slug)?.shortTitle ?? slug;

  return (
    <div className="page">
      <h1>{t("paths.title")}</h1>
      <p className="lede">{t("paths.lede")}</p>
      {paths.error ? <ErrorState error={paths.error} onRetry={paths.reload} /> : null}
      {paths.loading ? <Loading label={t("paths.loading")} /> : null}
      {paths.data?.paths.map((p) => (
        <article className="path-row" key={p.slug}>
          <span className="path-row__n">{p.number}</span>
          <div>
            <h3>
              <Link to={`/paths/${p.slug}`} lang={contentLang}>
                {p.title}
              </Link>
            </h3>
            <p lang={contentLang}>{p.outcome}</p>
            <ol className="route" aria-label={t("paths.routeLabel")}>
              {p.modules.map((m) => (
                <li key={m.track} lang={contentLang}>
                  {name(m.track)}
                </li>
              ))}
            </ol>
            <p className="small faint" style={{ marginTop: "var(--space-2)", marginBottom: 0 }}>
              {t("paths.totalHours", { hours: hours(p.estimatedHours) })}
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function PathPage({ slug }: { slug: string }) {
  const { t, rich, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<PathResponse>(`/api/paths/${encodeURIComponent(slug)}`, { cache: true });
  const { user } = useAuth();
  const myQuizzes = useApi<{ quizzes: MyQuizResult[] }>(user ? "/api/me/quizzes" : null);
  const quizResult = (track: string) => myQuizzes.data?.quizzes.find((q) => q.track === track);
  useTitle(data?.path.title);
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("paths.loadingPath")} /></div>;
  const { path, modules, estimatedHours } = data;

  return (
    <div className="page">
      <Crumbs items={[{ label: t("paths.title"), to: "/paths" }, { label: path.title }]} />
      <div className="track-head">
        <div>
          <h1 lang={contentLang}>{path.title}</h1>
          <p className="lede" lang={contentLang}>
            {path.outcome}
          </p>
        </div>
        <BookmarkButton type="path" id={path.slug} />
      </div>
      <dl className="facts">
        <div>
          <dt>{t("paths.whoFor")}</dt>
          <dd lang={contentLang}>{path.target_learner}</dd>
        </div>
        <div>
          <dt>{t("paths.tracks")}</dt>
          <dd>{modules.length}</dd>
        </div>
        <div>
          <dt>{t("paths.estimatedTime")}</dt>
          <dd>{hours(estimatedHours)}</dd>
        </div>
      </dl>
      <div className="split" style={{ alignItems: "start" }}>
        <section aria-labelledby="route-h">
          <h2 id="route-h">{t("paths.route")}</h2>
          <ol className="steps">
            {modules.map(({ track: mt, focus }) =>
              mt ? (
                <li key={mt.slug}>
                  <h3>
                    <Link to={`/tracks/${mt.slug}`} lang={contentLang}>
                      {mt.shortTitle}
                    </Link>
                  </h3>
                  <p className="muted" style={{ marginBottom: "var(--space-2)" }} lang={contentLang}>
                    {focus}
                  </p>
                  <div className="tags">
                    <LevelTag level={mt.entryLevel} />
                    <span className="tag">{hours(mt.estimatedHours)}</span>
                    <span className="tag">
                      {mt.lessonCount ? t("paths.lessonCount", { count: mt.lessonCount }) : t("paths.outlineOnly")}
                    </span>
                  </div>
                  {mt.hasQuiz ? (
                    quizResult(mt.slug)?.passed ? (
                      <p className="small">
                        {rich("paths.skippedByQuiz", {
                          tag: (text) => <span className="tag tag--ok">{text}</span>,
                          score: Math.round((quizResult(mt.slug)?.bestScore ?? 0) * 100),
                          review: (text) => <Link to={`/tracks/${mt.slug}`}>{text}</Link>,
                        })}
                      </p>
                    ) : (
                      <p className="small">
                        {rich("paths.takeQuiz", {
                          track: mt.shortTitle,
                          quiz: (text) => <Link to={`/tracks/${mt.slug}/quiz`}>{text}</Link>,
                        })}
                      </p>
                    )
                  ) : null}
                </li>
              ) : null,
            )}
          </ol>
        </section>
        <section aria-labelledby="before-h">
          <h2 id="before-h">{t("paths.beforeStart")}</h2>
          <ul lang={contentLang}>
            {path.prerequisites.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <h2>{t("paths.alreadyKnow")}</h2>
          <p className="muted" lang={contentLang}>
            {path.alternate_route}
          </p>
          <h2>{t("paths.capstone")}</h2>
          <p>
            {data.capstone ? (
              <Link to={`/capstones/${data.capstone.id}`} lang={contentLang}>
                {path.capstone.title}
              </Link>
            ) : (
              <span lang={contentLang}>{path.capstone.title}</span>
            )}{" "}
            {path.capstone.status === "planned" ? <span className="tag">{t("paths.planned")}</span> : null}
          </p>
          {data.capstone ? (
            <p className="muted small" lang={contentLang}>
              {data.capstone.summary}
            </p>
          ) : null}
          <p className="small faint">{t("paths.lastReviewed", { date: formatDate(path.last_reviewed) })}</p>
        </section>
      </div>
    </div>
  );
}
