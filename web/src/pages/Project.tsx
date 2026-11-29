import { SubmissionPanel } from "./Coursework.tsx";
import { TableScroll } from "../components/TableScroll.tsx";
import { useState } from "react";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { ProjectFile, PublicProject, TrackResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

/** Levels as they read inside a sentence ("Mini-project · beginner · …"). */
const LEVEL_IN_TEXT = { beginner: "project.levelBeginner", intermediate: "project.levelIntermediate", advanced: "project.levelAdvanced" } as const;

function Files({ files, label }: { files: ProjectFile[]; label: string }) {
  return (
    <div className="project__files" aria-label={label}>
      {files.map((f) => (
        <details key={f.path}>
          <summary>
            <code>{f.path}</code>
          </summary>
          {/* Scrolls (max-height, long lines), so it must take keyboard focus to be scrollable without a mouse. */}
          <pre tabIndex={0}>
            <code>{f.content}</code>
          </pre>
        </details>
      ))}
    </div>
  );
}

export function ProjectPage({ trackSlug, projectId }: { trackSlug: string; projectId: string }) {
  const { data, error, loading, reload } = useApi<{ project: PublicProject }>(`/api/projects/${encodeURIComponent(projectId)}`);
  const track = useApi<TrackResponse>(`/api/tracks/${trackSlug}`, { cache: true });
  const { user } = useAuth();
  const [hintsShown, setHintsShown] = useState(0);
  const [solution, setSolution] = useState<ProjectFile[] | null>(null);
  // An API message, or null for the generic failure; kept as data so it shows in the language chosen when shown.
  const [solutionError, setSolutionError] = useState<{ message: string | null } | null>(null);
  const { t, rich, contentLang } = useI18n();
  useTitle(data?.project.title);

  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("project.loading")} /></div>;
  const p = data.project;
  const canSeeSolution = user?.role === "faculty" || user?.role === "admin";

  const loadSolution = async () => {
    setSolutionError(null);
    try {
      const r = await api<{ solution: { files: ProjectFile[] } }>(`/api/projects/${encodeURIComponent(p.id)}/solution`);
      setSolution(r.solution.files);
    } catch (err) {
      setSolutionError({ message: err instanceof ApiError ? err.message : null });
    }
  };

  return (
    <div className="page page--narrow project">
      <Crumbs items={[{ to: "/tracks", label: t("common.navTracks") }, { to: `/tracks/${trackSlug}`, label: track.data?.summary.shortTitle ?? trackSlug }, { label: t("project.crumb") }]} />
      <h1 lang={contentLang}>{p.title}</h1>
      <p className="muted">
        {t("project.meta", { level: t(LEVEL_IN_TEXT[p.level]), hours: p.estimatedHours, date: p.lastReviewed })}
      </p>
      {p.prerequisites.length ? (
        <p>
          {rich("project.beforeYouStart", {
            lessons: p.prerequisites.map((l, n) => (
              <span key={l.id}>
                {n ? ", " : ""}
                <Link to={`/tracks/${l.track}/lessons/${l.id}`} lang={contentLang}>{l.title}</Link>
              </span>
            )),
          })}
        </p>
      ) : null}
      <div className="article" lang={contentLang} dangerouslySetInnerHTML={{ __html: p.html }} />

      <h2 id="stories">{t("project.userStories")}</h2>
      <ul lang={contentLang}>
        {p.userStories.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>

      <h2 id="acceptance">{t("project.acceptance")}</h2>
      <p className="muted">{t("project.acceptanceIntro")}</p>
      <ul className="project__criteria" lang={contentLang}>
        {p.acceptanceCriteria.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>

      <h2 id="rubric">{t("project.rubric")}</h2>
      <div className="table-wrap">
        <TableScroll>
        <table>
          <thead>
            <tr>
              <th scope="col">{t("project.colCriterion")}</th>
              <th scope="col">{t("project.colExcellent")}</th>
              <th scope="col">{t("project.colGood")}</th>
              <th scope="col">{t("project.colNeedsWork")}</th>
            </tr>
          </thead>
          <tbody lang={contentLang}>
            {p.rubric.map((r) => (
              <tr key={r.criterion}>
                <th scope="row">{r.criterion}</th>
                <td>{r.excellent}</td>
                <td>{r.good}</td>
                <td>{r.needs_work}</td>
              </tr>
            ))}
          </tbody>
        </table></TableScroll>
      </div>

      <h2 id="starter">{t("project.starter")}</h2>
      <p className="muted">{rich("project.starterIntro", { path: <code>{`content/projects/${p.track}/${p.id}/starter`}</code> })}</p>{/* i18n-ignore: a folder path */}
      <Files files={p.starterFiles} label={t("project.starter")} />

      {p.checkScript ? (
        <>
          <h2 id="check">{t("project.checkHeading")}</h2>
          <p className="muted">
            {rich("project.checkIntro", { file: <code>check.sh</code>, command: <code>bash check.sh path/to/your/project</code> })}{/* i18n-ignore: a file name and a command */}
          </p>
          <Files files={[{ path: "check.sh", content: p.checkScript }]} label={t("project.checkScript")} />
        </>
      ) : null}

      <h2 id="hints">{t("project.hints")}</h2>
      <p className="muted">{t("project.hintsIntro")}</p>
      <ol aria-live="polite" lang={contentLang}>
        {p.hints.slice(0, hintsShown).map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ol>
      {hintsShown < p.hints.length ? (
        <button type="button" className="btn" onClick={() => setHintsShown((n) => n + 1)}>
          {t("project.showHint", { n: hintsShown + 1, total: p.hints.length })}
        </button>
      ) : (
        <p className="muted">{t("project.lastHint")}</p>
      )}

      <h2 id="stretch">{t("project.stretchGoals")}</h2>
      <ul lang={contentLang}>
        {p.stretchGoals.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>

      <SubmissionPanel kind="project" itemId={p.id} />

      {canSeeSolution ? (
        <section aria-labelledby="solution">
          <h2 id="solution">{t("project.solutionHeading")}</h2>
          <p className="muted">{t("project.solutionIntro")}</p>
          {solution ? (
            <Files files={solution} label={t("project.solution")} />
          ) : (
            <button type="button" className="btn" onClick={loadSolution}>
              {t("project.showSolution")}
            </button>
          )}
          {solutionError ? <p className="field__error">{solutionError.message ?? t("project.solutionFailed")}</p> : null}
        </section>
      ) : null}
    </div>
  );
}
