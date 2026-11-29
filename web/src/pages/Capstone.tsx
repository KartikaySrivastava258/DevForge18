import { SubmissionPanel } from "./Coursework.tsx";
import { TableScroll } from "../components/TableScroll.tsx";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { CapstoneReuse, CapstoneSummary, PublicCapstone } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

const KIND = { lesson: "graph.kindLesson", lab: "graph.kindLab", project: "graph.kindProject" } as const;
/** Levels as they read inside a sentence ("Capstone · advanced · …"). */
const LEVEL_IN_TEXT = { beginner: "project.levelBeginner", intermediate: "project.levelIntermediate", advanced: "project.levelAdvanced" } as const;

function reuseLink(r: CapstoneReuse): string {
  return `/tracks/${r.track}/${r.kind === "project" ? "projects" : r.kind === "lab" ? "labs" : "lessons"}/${r.id}`;
}

export function CapstonesPage() {
  const { data, error, loading, reload } = useApi<{ capstones: CapstoneSummary[] }>("/api/capstones");
  const { t, rich, contentLang } = useI18n();
  useTitle(t("capstone.pageTitle"));
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("capstone.loadingList")} /></div>;
  return (
    <div className="page page--narrow">
      <Crumbs items={[{ label: t("common.navCapstones") }]} />
      <h1>{t("capstone.pageTitle")}</h1>
      <p className="lede">{t("capstone.lede")}</p>
      <ul className="capstone-list">
        {data.capstones.map((c) => (
          <li key={c.id}>
            <h2>
              <Link to={`/capstones/${c.id}`}>
                {rich("capstone.projectTitle", { letter: c.letter, title: <span lang={contentLang}>{c.title}</span> })}
              </Link>
            </h2>
            <p lang={contentLang}>{c.summary}</p>
            <p className="muted small">
              {t("capstone.listMeta", { level: t(LEVEL_IN_TEXT[c.level]), hours: c.estimatedHours, count: c.tracks.length })}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CapstonePage({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<{ capstone: PublicCapstone }>(`/api/capstones/${encodeURIComponent(id)}`);
  const { t, rich, contentLang } = useI18n();
  useTitle(data ? t("capstone.projectTitle", { letter: data.capstone.letter, title: data.capstone.title }) : undefined);
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("capstone.loading")} /></div>;
  const c = data.capstone;
  return (
    <div className="page page--narrow capstone">
      <Crumbs items={[{ to: "/capstones", label: t("common.navCapstones") }, { label: t("capstone.crumb", { letter: c.letter }) }]} />
      <h1>{rich("capstone.projectTitle", { letter: c.letter, title: <span lang={contentLang}>{c.title}</span> })}</h1>
      <p className="lede" lang={contentLang}>{c.summary}</p>
      <p className="muted">
        {t("capstone.meta", { level: t(LEVEL_IN_TEXT[c.level]), hours: c.estimatedHours, date: c.lastReviewed })}
      </p>
      <p>
        {rich(c.paths.length ? "capstone.tracksAndPaths" : "capstone.tracks", {
          tracks: c.tracks.map((slug, n) => (
            <span key={slug}>
              {n ? ", " : ""}
              <Link to={`/tracks/${slug}`}>{slug}</Link>
            </span>
          )),
          paths: c.paths.map((slug, n) => (
            <span key={slug}>
              {n ? ", " : ""}
              <Link to={`/paths/${slug}`}>{slug}</Link>
            </span>
          )),
        })}
      </p>

      <h2 id="architecture-figure">{t("capstone.architecture")}</h2>
      <div className="capstone__architecture" lang={contentLang} dangerouslySetInnerHTML={{ __html: c.architectureHtml }} />
      <div className="article" lang={contentLang} dangerouslySetInnerHTML={{ __html: c.html }} />

      <h2 id="stories">{t("project.userStories")}</h2>
      <ul lang={contentLang}>
        {c.userStories.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>

      <h2 id="milestones">{t("capstone.milestones")}</h2>
      <ol className="capstone__milestones">
        {c.milestones.map((m) => (
          <li key={m.id} id={`milestone-${m.id}`}>
            <h3 lang={contentLang}>{m.title}</h3>
            <p lang={contentLang}>{m.goal}</p>
            <h4>{t("capstone.deliverables")}</h4>
            <ul lang={contentLang}>
              {m.deliverables.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            <h4>{t("capstone.doneWhen")}</h4>
            <ul className="project__criteria" lang={contentLang}>
              {m.acceptance.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
            {m.reuses.length ? (
              <>
                <h4>{t("capstone.buildsOn")}</h4>
                <ul>
                  {m.reuses.map((r) => (
                    <li key={`${r.kind}-${r.id}`}>
                      {rich(KIND[r.kind], { title: <Link to={reuseLink(r)} lang={contentLang}>{r.title}</Link> })}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </li>
        ))}
      </ol>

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
            {c.rubric.map((r) => (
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

      <h2 id="stretch">{t("project.stretchGoals")}</h2>
      <ul lang={contentLang}>
        {c.stretchGoals.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <SubmissionPanel kind="capstone" itemId={c.id} />
    </div>
  );
}
