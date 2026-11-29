import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookmarkButton } from "../components/BookmarkButton.tsx";
import { GlossaryTips } from "../components/GlossaryTips.tsx";
import { LessonNotes } from "../components/LessonNotes.tsx";
import { LessonVideos } from "../components/LessonVideos.tsx";
import { Crumbs } from "../components/Crumbs.tsx";
import { SelfCheck } from "../components/SelfCheck.tsx";
import { StepDiagram } from "../components/StepDiagram.tsx";
import { LazySimulation } from "../simulations/LazySimulation.tsx";
import { ErrorState, Loading, NotFoundState } from "../components/States.tsx";
import { LevelTag } from "../components/Tags.tsx";
import { api } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { useI18n } from "../lib/i18n.tsx";
import { ArticleBody, useArticleClick } from "../lib/article.tsx";
import { Link } from "../lib/router.tsx";
import type { LessonResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";
import { useScrollSpy } from "../lib/useScrollSpy.ts";
import { ResourceItem } from "./Track.tsx";

export function LessonPage({ trackSlug, lessonId }: { trackSlug: string; lessonId: string }) {
  const { t, contentLang } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<LessonResponse>(`/api/lessons/${encodeURIComponent(lessonId)}`, { cache: true });
  const [announce, setAnnounce] = useState("");
  const started = useRef<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [diagrams, setDiagrams] = useState<HTMLElement[]>([]);
  const [simulations, setSimulations] = useState<HTMLElement[]>([]);
  useTitle(data?.lesson.title);
  const tocIds = data?.lesson.toc.map((item) => item.id) ?? [];
  const active = useScrollSpy(tocIds, Boolean(data));

  // Record "in progress" for signed-in learners (for "continue learning"; never counted as completion).
  useEffect(() => {
    if (!user || !data || started.current === data.lesson.id) return;
    started.current = data.lesson.id;
    api(`/api/lessons/${data.lesson.id}/start`, { method: "POST" }).catch(() => undefined);
  }, [user, data]);

  // Step-through diagrams arrive as static HTML; give each one its controls.
  const loadedLessonId = data?.lesson.id;
  useEffect(() => {
    setDiagrams(Array.from(bodyRef.current?.querySelectorAll<HTMLElement>("[data-step-diagram]") ?? []));
    const sims = Array.from(bodyRef.current?.querySelectorAll<HTMLElement>("[data-simulation]") ?? []);
    for (const el of sims) el.dataset.enhanced = "true";
    setSimulations(sims);
  }, [loadedLessonId]);

  const onArticleClick = useArticleClick(setAnnounce);

  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("lesson.loading")} /></div>;
  const { lesson, track } = data;
  if (lesson.track !== trackSlug) return <div className="page"><NotFoundState /></div>;

  return (
    <div className="page">
      <Crumbs
        items={[
          { label: t("common.navTracks"), to: "/tracks" },
          { label: track?.shortTitle ?? lesson.track, to: `/tracks/${lesson.track}` },
          { label: lesson.title },
        ]}
      />
      <div className="doc">
        <nav className="doc__aside" aria-label={t("lesson.contents")}>
          <h2>{t("lesson.inThisLesson")}</h2>
          <ul>
            {lesson.toc.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} aria-current={active === item.id ? "true" : undefined} lang={contentLang}>
                  {item.text}
                </a>
              </li>
            ))}
            <li>
              <a href="#check-title">{t("lesson.checkUnderstanding")}</a>
            </li>
          </ul>
        </nav>

        <div>
          <header style={{ maxWidth: "var(--measure)" }}>
            <h1 lang={contentLang}>{lesson.title}</h1>
            <div className="tags" style={{ marginBottom: "var(--space-5)", alignItems: "center" }}>
              <LevelTag level={lesson.level} />
              <span className="tag">{t("common.minutes", { n: lesson.estimatedMinutes })}</span>
              <span className="small faint">{t("lesson.reviewed", { date: formatDate(lesson.lastReviewed) })}</span>
              <BookmarkButton type="lesson" id={lesson.id} />
              <Link className="btn btn--small btn--ghost" to={`/tracks/${lesson.track}/lessons/${lesson.id}/cheat-sheet`}>
                {t("lesson.cheatSheet")}
              </Link>
            </div>
          </header>

          <p className={`verified verified--${lesson.verification.method}`}>
            <strong>
              {lesson.verification.method === "executed"
                ? t("lesson.verifiedExecuted")
                : lesson.verification.method === "pending"
                  ? t("lesson.verifiedPending")
                  : t("lesson.verifiedDocs")}
            </strong>{" "}
            <span lang={contentLang}>{lesson.verification.details}</span>
          </p>

          <section className="objectives" aria-labelledby="objectives-h">
            <h2 id="objectives-h">{t("lesson.objectives")}</h2>
            <ul lang={contentLang}>
              {lesson.learningObjectives.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          </section>

          <div ref={bodyRef} lang={contentLang}>
            <ArticleBody html={lesson.html} onClick={onArticleClick} />
          </div>
          {diagrams.map((root) => {
            const slot = root.querySelector("[data-controls]");
            return slot ? createPortal(<StepDiagram root={root} />, slot, root.id) : null;
          })}
          {simulations.map((el) =>
            createPortal(<LazySimulation id={el.dataset.simulation ?? ""} scenario={el.dataset.scenario ?? null} headingLevel={3} embedded />, el, `sim-${el.dataset.simulation}`),
          )}
          <GlossaryTips root={bodyRef} terms={lesson.glossary} announce={setAnnounce} />
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>

          <LessonVideos videos={lesson.videos} />

          <SelfCheck lesson={lesson} />

          <LessonNotes lessonId={lesson.id} />

          {lesson.resources.length ? (
            <section className="section" style={{ maxWidth: "var(--measure)" }} aria-labelledby="lesson-res-h">
              <h2 id="lesson-res-h">{t("lesson.resources")}</h2>
              {lesson.resources.map((r) => (
                <ResourceItem key={r.url} r={r} />
              ))}
            </section>
          ) : null}

          <nav className="pager" aria-label={t("lesson.navigation")}>
            {lesson.previous ? (
              <Link to={`/tracks/${lesson.track}/lessons/${lesson.previous.id}`}>
                <small>{t("lesson.previous")}</small>
                <span lang={contentLang}>{lesson.previous.title}</span>
              </Link>
            ) : (
              <Link to={`/tracks/${lesson.track}`}>
                <small>{t("lesson.backToTrack")}</small>
                <span lang={contentLang}>{track?.shortTitle}</span>
              </Link>
            )}
            {lesson.next ? (
              <Link to={`/tracks/${lesson.track}/lessons/${lesson.next.id}`}>
                <small>{t("lesson.next")}</small>
                <span lang={contentLang}>{lesson.next.title}</span>
              </Link>
            ) : (
              <Link to={`/tracks/${lesson.track}#curriculum`}>
                <small>{t("lesson.endOfLessons")}</small>
                {t("lesson.fullCurriculum")}
              </Link>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
