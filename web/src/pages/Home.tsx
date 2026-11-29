import { HeaderSearch } from "../components/Layout.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { SystemMap } from "../components/SystemMap.tsx";
import { useAuth } from "../lib/auth.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { PathsResponse, ProgressResponse, TracksResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

function ContinueLearning() {
  const { rich, contentLang } = useI18n();
  const { user } = useAuth();
  const progress = useApi<ProgressResponse>(user ? "/api/me/progress" : null);
  const recent = progress.data?.recent.filter((r) => r.status === "in_progress") ?? [];
  if (!user || recent.length === 0) return null;
  const item = recent[0];
  if (!item) return null;
  return (
    <div className="notice">
      <p>
        {rich("home.continueLearning", {
          strong: (text) => <strong>{text}</strong>,
          lesson: (
            <Link to={`/tracks/${item.track}/lessons/${item.lessonId}`} lang={contentLang}>
              {item.title}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}

export function HomePage() {
  const { t, contentLang } = useI18n();
  useTitle(undefined);
  const tracks = useApi<TracksResponse>("/api/tracks", { cache: true });
  const paths = useApi<PathsResponse>("/api/paths", { cache: true });
  const lessonCount = tracks.data?.tracks.reduce((n, tr) => n + tr.lessonCount, 0);

  return (
    <div className="page">
      <section className="hero" aria-labelledby="hero-title">
        <div>
          <h1 id="hero-title">
            <span>{t("home.heroLine1")}</span>
            <span>{t("home.heroLine2")}</span>
            <span>{t("home.heroLine3")}</span>
          </h1>
          <HeaderSearch large />
        </div>
        <div className="hero__side">
          <p>{t("home.heroIntro")}</p>
          <div className="hero__facts">
            <div>
              <b>18</b>
              {t("home.factTracks")}
            </div>
            <div>
              <b>{paths.data?.paths.length ?? 8}</b>
              {t("home.factPaths")}
            </div>
            <div>
              <b>{lessonCount ?? "–"}</b>
              {t("home.factLessons", { count: lessonCount ?? 0 })}
            </div>
          </div>
          <p className="small faint" style={{ marginTop: "var(--space-4)" }}>
            {t("home.phasesNote")}
          </p>
        </div>
      </section>

      <ContinueLearning />

      <section className="section" aria-labelledby="map-title">
        <div className="section__head">
          <h2 id="map-title">{t("home.mapTitle")}</h2>
          <Link to="/tracks">{t("home.browseCatalogue")}</Link>
        </div>
        {tracks.error ? (
          <ErrorState error={tracks.error} onRetry={tracks.reload} />
        ) : tracks.data ? (
          <SystemMap tracks={tracks.data.tracks} />
        ) : (
          <Loading label={t("home.loadingMap")} />
        )}
      </section>

      <section className="section" aria-labelledby="paths-title">
        <div className="section__head">
          <h2 id="paths-title">{t("home.pathsTitle")}</h2>
          <Link to="/paths">{t("home.allPaths")}</Link>
        </div>
        {paths.error ? <ErrorState error={paths.error} onRetry={paths.reload} /> : null}
        {paths.data ? (
          <div className="split">
            {paths.data.paths.map((p) => (
              <div key={p.slug}>
                <h3 style={{ fontSize: "var(--step-0)", marginBottom: "var(--space-1)" }}>
                  <Link to={`/paths/${p.slug}`} lang={contentLang}>
                    {p.title}
                  </Link>
                </h3>
                <p className="small muted" style={{ marginBottom: 0 }}>
                  {t("home.pathSummary", { tracks: p.modules.length, min: p.estimatedHours.min, max: p.estimatedHours.max })}
                </p>
              </div>
            ))}
          </div>
        ) : paths.loading ? (
          <Loading />
        ) : null}
      </section>
    </div>
  );
}
