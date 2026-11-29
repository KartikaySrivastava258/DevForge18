import { BookmarkButton } from "../components/BookmarkButton.tsx";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { LevelTag, ModeTag } from "../components/Tags.tsx";
import { TrackIcon } from "../components/TrackIcon.tsx";
import { formatDate, hours, levelLabel, statusLabel } from "../lib/format.ts";
import { useAuth } from "../lib/auth.tsx";
import { useI18n, type MessageKey } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import type { Alternative, Level, ProgressResponse, Resource, TrackResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";
import { useScrollSpy } from "../lib/useScrollSpy.ts";

const SECTIONS: readonly { id: string; label: MessageKey }[] = [
  { id: "understand", label: "track.navUnderstand" },
  { id: "connections", label: "track.navConnections" },
  { id: "curriculum", label: "track.navCurriculum" },
  { id: "lessons", label: "track.navLessons" },
  { id: "simulations", label: "track.navSimulations" },
  { id: "practice", label: "track.navLabs" },
  { id: "projects", label: "track.navProjects" },
  { id: "quiz", label: "track.navQuiz" },
  { id: "who-uses", label: "track.navWhoUses" },
  { id: "alternatives", label: "track.navAlternatives" },
  { id: "resources", label: "track.navResources" },
  { id: "about", label: "track.navAbout" },
];
const LEVELS: Level[] = ["beginner", "intermediate", "advanced"];

export function ResourceItem({ r }: { r: Resource }) {
  const { t, contentLang } = useI18n();
  return (
    <div className="resource">
      <a className="resource__title" href={r.url} target="_blank" rel="noopener noreferrer">
        <span lang={contentLang}>{r.title}</span>
        <span className="sr-only">{t("common.opensInNewTab")}</span>
      </a>
      <div className="resource__meta">
        <span lang={contentLang}>{r.publisher}</span>
        {r.official ? <span className="tag">{t("track.official")}</span> : <span className="tag">{t("track.community")}</span>}
        <span className="tag">{r.level === "all" ? t("track.allLevels") : levelLabel(r.level)}</span>
        {r.verification.status === "verified" && r.verification.checked_on ? (
          <span className="tag tag--done">{t("track.linkChecked", { date: formatDate(r.verification.checked_on) })}</span>
        ) : r.verification.status === "broken" ? (
          <span className="tag tag--sim">{t("track.linkBroken")}</span>
        ) : (
          <span className="faint">{t("track.linkUnverified")}</span>
        )}
      </div>
      <p lang={contentLang}>{r.why}</p>
    </div>
  );
}

export function TrackPage({ slug }: { slug: string }) {
  const { t, rich, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<TrackResponse>(`/api/tracks/${encodeURIComponent(slug)}`, { cache: true });
  useTitle(data ? `${data.track.short_title}: ${data.track.title}` : undefined);
  const active = useScrollSpy(
    SECTIONS.map((s) => s.id),
    Boolean(data),
  );

  // Completion ticks for a signed-in learner, from the same progress endpoint as the dashboard.
  const { user } = useAuth();
  const progress = useApi<ProgressResponse>(user ? "/api/me/progress" : null);
  const completed = new Set((progress.data?.lessons ?? []).filter((p) => p.status === "completed").map((p) => p.lessonId));

  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("track.loading")} /></div>;
  const { track, summary, lessons, simulations, caseStudies, labs, coveredLabs = [], quiz, projects, prerequisites, related, paths } = data;

  return (
    <div className="page">
      <Crumbs items={[{ label: t("common.navTracks"), to: "/tracks" }, { label: track.short_title }]} />
      <header className="track-head">
        <div>
          <p className="track-head__kicker">
            <TrackIcon slug={track.slug} size={18} />
            {rich("track.kicker", { number: track.number, category: <span lang={contentLang}>{summary.categoryLabel.toLowerCase()}</span> })}
          </p>
          <h1 lang={contentLang}>
            {track.short_title}: {track.title}
          </h1>
          <p className="lede" lang={contentLang}>
            {track.outcome}
          </p>
        </div>
        <BookmarkButton type="track" id={track.slug} />
      </header>

      <dl className="facts">
        <div>
          <dt>{t("track.startsAt")}</dt>
          <dd>{levelLabel(track.entry_level)}</dd>
        </div>
        <div>
          <dt>{t("track.estimatedTime")}</dt>
          <dd>{hours(track.estimated_hours)}</dd>
        </div>
        <div>
          <dt>{t("track.recommendedFirst")}</dt>
          <dd lang={prerequisites.length ? contentLang : undefined}>
            {prerequisites.length ? prerequisites.map((p) => p.shortTitle).join(", ") : t("track.noEarlierTrack")}
          </dd>
        </div>
        <div>
          <dt>{t("track.status")}</dt>
          <dd>{statusLabel(track.content_status)}</dd>
        </div>
      </dl>

      {track.content_status !== "complete" ? (
        <div className="notice notice--warn">
          <p>
            {lessons.length === 0
              ? rich("track.stillWritingNone", { strong: (text) => <strong>{text}</strong> })
              : rich("track.stillWriting", { count: lessons.length, strong: (text) => <strong>{text}</strong> })}
          </p>
        </div>
      ) : null}

      <div className="doc">
        <nav className="doc__aside" aria-label={t("track.onThisPage")}>
          <h2>{t("track.onThisPage")}</h2>
          <ul>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} aria-current={active === s.id ? "true" : undefined}>
                  {t(s.label)}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <section id="understand" className="section" aria-labelledby="understand-h">
            <h2 id="understand-h">{t("track.navUnderstand")}</h2>
            <p className="mental-model" lang={contentLang}>
              {track.mental_model}
            </p>
            <div className="prose">
              <p lang={contentLang}>{track.summary}</p>
            </div>
            <div className="explain" style={{ marginTop: "var(--space-5)" }}>
              <div>
                <h3>{t("track.problemSolves")}</h3>
                <p lang={contentLang}>{track.problem}</p>
              </div>
              <div>
                <h3>{t("track.whatItIsNot")}</h3>
                <p lang={contentLang}>{track.not_this}</p>
              </div>
              <div>
                <h3>{t("track.whereItSits")}</h3>
                <p lang={contentLang}>{track.architecture_position}</p>
              </div>
            </div>
            <h3 style={{ marginTop: "var(--space-6)" }}>{track.products.length > 1 ? t("track.coversMany") : t("track.coversOne")}</h3>
            <ul className="products">
              {track.products.map((p) => (
                <li key={p.name} lang={contentLang}>
                  <b>{p.name}</b>
                  <span className="muted">{p.role}</span>
                </li>
              ))}
            </ul>
          </section>

          <section id="connections" className="section" aria-labelledby="connections-h">
            <h2 id="connections-h">{t("track.navConnections")}</h2>
            {related.length ? (
              <ul className="conn-list">
                {related.map((r) => (
                  <li key={r.track.slug} lang={contentLang}>
                    <Link to={`/tracks/${r.track.slug}`}>{r.track.shortTitle}</Link>
                    <div className="muted">{r.why}</div>
                  </li>
                ))}
              </ul>
            ) : null}
            {paths.length ? (
              <p style={{ marginTop: "var(--space-5)" }}>
                {rich("track.partOf", {
                  paths: paths.map((p, i) => (
                    <span key={p.slug}>
                      {i > 0 ? (i === paths.length - 1 ? t("track.listAnd") : ", ") : ""}
                      <Link to={`/paths/${p.slug}`} lang={contentLang}>
                        {p.title}
                      </Link>
                    </span>
                  )),
                })}
              </p>
            ) : null}
            {track.skills_needed.length ? (
              <>
                <h3>{t("track.skillsHelp")}</h3>
                <ul className="muted" lang={contentLang}>
                  {track.skills_needed.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>

          <section id="curriculum" className="section" aria-labelledby="curriculum-h">
            <h2 id="curriculum-h">{t("track.navCurriculum")}</h2>
            <p className="muted">{t("track.curriculumIntro")}</p>
            <div className="levels">
              {LEVELS.map((lvl) => {
                const topics = track.topics.filter((topic) => topic.level === lvl);
                if (!topics.length) return null;
                return (
                  <div key={lvl}>
                    <h3>
                      <LevelTag level={lvl} />
                    </h3>
                    <ul lang={contentLang}>
                      {topics.map((topic) => (
                        <li key={topic.title}>{topic.title}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <section id="lessons" className="section" aria-labelledby="lessons-h">
            <h2 id="lessons-h">{t("track.navLessons")}</h2>
            {lessons.length ? (
              <>
                {user ? (
                  <p className="muted small" role="status">
                    {progress.data
                      ? t("track.progressCount", { done: lessons.filter((l) => completed.has(l.id)).length, total: lessons.length })
                      : progress.error
                        ? t("track.progressFailed")
                        : t("track.progressLoading")}
                  </p>
                ) : null}
                {LEVELS.map((lvl) => {
                  const group = lessons.map((l, i) => ({ l, n: i + 1 })).filter(({ l }) => l.level === lvl);
                  if (!group.length) return null;
                  return (
                    <div key={lvl} className="lesson-group">
                      <h3 className="lesson-group__h">
                        {levelLabel(lvl)} <span className="faint small">({group.length})</span>
                      </h3>
                      <ol className="lesson-list">
                        {group.map(({ l, n }) => (
                          <li key={l.id}>
                            <Link to={`/tracks/${track.slug}/lessons/${l.id}`}>
                              <span className="lesson-list__n">{n}</span>
                              <span lang={contentLang}>{l.title}</span>
                              <span className="tags">
                                {completed.has(l.id) ? <span className="tag tag--done">{t("track.completed")}</span> : null}
                                <span className="tag">{t("common.minutes", { n: l.estimatedMinutes })}</span>
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })}
              </>
            ) : (
              <p className="muted">{t("track.noLessons")}</p>
            )}
          </section>

          <section id="simulations" className="section" aria-labelledby="simulations-h">
            <h2 id="simulations-h">{t("track.navSimulations")}</h2>
            {simulations.length ? (
              <>
                <p className="muted">{t("track.simulationsIntro")}</p>
                <ul className="plan-list">
                  {simulations.map((s) => (
                    <li key={s.id}>
                      <span lang={contentLang}>
                        <Link to={`/tracks/${track.slug}/simulations/${s.id}`}>{s.title}</Link>
                        <span className="muted small sim-card__concept">{s.concept}</span>
                      </span>
                      <span className="tags">
                        <span className="tag tag--sim">{t("track.simulationTag")}</span>
                        <span className="tag">{t("track.challengeCount", { count: s.challengeCount })}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="muted">{t("track.noSimulations")}</p>
            )}
          </section>

          <section id="practice" className="section" aria-labelledby="practice-h">
            <h2 id="practice-h">{t("track.navLabs")}</h2>
            <p className="muted">{t("track.labsIntro")}</p>
            {coveredLabs.length ? <p className="muted">{t("track.coveredIntro")}</p> : null}
            <ul className="plan-list">
              {track.labs.map((l) => {
                const covered = l.status === "covered" ? coveredLabs.find((c) => c.lab === l.title) : undefined;
                if (covered) {
                  const to = `/tracks/${covered.track}/${covered.kind === "lesson" ? "lessons" : "projects"}/${covered.id}`;
                  const elsewhere = covered.track !== track.slug;
                  const link = (
                    <Link to={to} lang={contentLang}>
                      {covered.title}
                    </Link>
                  );
                  return (
                    <li key={l.title}>
                      <span>
                        <span lang={contentLang}>{l.title}</span>
                        <span className="muted small sim-card__concept">
                          {covered.kind === "lesson"
                            ? rich(elsewhere ? "track.practisedInLessonElsewhere" : "track.practisedInLesson", { link, track: covered.track })
                            : rich(elsewhere ? "track.practisedInProjectElsewhere" : "track.practisedInProject", { link, track: covered.track })}
                        </span>
                      </span>
                      <span className="tags">
                        <LevelTag level={covered.level} />
                        <span className="tag">{covered.kind === "lesson" ? t("track.kindLesson") : t("track.kindProject")}</span>
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={l.title}>
                    {l.lab && labs.some((x) => x.id === l.lab) ? (
                      <Link to={`/tracks/${track.slug}/labs/${l.lab}`} lang={contentLang}>
                        {l.title}
                      </Link>
                    ) : (
                      <span lang={contentLang}>{l.title}</span>
                    )}
                    <span className="tags">
                      <LevelTag level={l.level} />
                      <ModeTag mode={l.mode} />
                      {l.status !== "available" ? <span className="tag">{t("track.planned")}</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section id="projects" className="section" aria-labelledby="projects-h">
            <h2 id="projects-h">{t("track.navProjects")}</h2>
            <ul className="plan-list">
              {track.projects.map((p) => (
                <li key={p.title}>
                  {p.project && projects.some((x) => x.id === p.project) ? (
                    <Link to={`/tracks/${track.slug}/projects/${p.project}`} lang={contentLang}>
                      {p.title}
                    </Link>
                  ) : (
                    <span lang={contentLang}>{p.title}</span>
                  )}
                  <span className="tags">
                    <LevelTag level={p.level} />
                    {p.status === "planned" ? <span className="tag">{t("track.planned")}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section id="quiz" className="section" aria-labelledby="quiz-h">
            <h2 id="quiz-h">{t("track.navQuiz")}</h2>
            {quiz ? (
              <p>
                {rich("track.quizSummary", {
                  quiz: (
                    <Link to={`/tracks/${track.slug}/quiz`} lang={contentLang}>
                      {quiz.title}
                    </Link>
                  ),
                  questions: quiz.questionCount,
                  pass: Math.round(quiz.passMark * 100),
                })}
              </p>
            ) : (
              <p className="muted">{t("track.quizPlanned")}</p>
            )}
          </section>

          <section id="who-uses" className="section" aria-labelledby="who-uses-h">
            <h2 id="who-uses-h">{t("track.whoUsesHeading")}</h2>
            {caseStudies.length ? (
              <>
                <p className="muted">
                  {rich("track.caseStudiesIntro", {
                    confirmed: (text) => <strong>{text}</strong>,
                    inferred: (text) => <strong>{text}</strong>,
                  })}
                </p>
                <div className="case-studies">
                  {caseStudies.map((c) => (
                    <article key={c.id} className="case-study" aria-labelledby={`cs-${c.id}`}>
                      <h3 id={`cs-${c.id}`} lang={contentLang}>
                        {c.organisation}
                      </h3>
                      <p lang={contentLang}>{c.summary}</p>
                      <ul className="case-study__claims">
                        {c.claims.map((cl, i) => {
                          const source = (
                            <a href={cl.source_url} rel="noopener noreferrer" target="_blank" lang={contentLang}>
                              {cl.source_title}
                            </a>
                          );
                          const publisher = <span lang={contentLang}>{cl.publisher}</span>;
                          const checked = formatDate(cl.checked_on);
                          return (
                            <li key={i}>
                              <p className="case-study__claim">
                                <span className={`tag ${cl.kind === "confirmed" ? "tag--done" : ""}`}>
                                  {cl.kind === "confirmed" ? t("track.claimConfirmed") : t("track.claimInferred")}
                                </span>{" "}
                                <span lang={contentLang}>{cl.text}</span>
                              </p>
                              <blockquote className="case-study__quote" lang={contentLang}>
                                <p>“{cl.quote}”</p>
                              </blockquote>
                              <p className="small muted">
                                {cl.published !== "not stated"
                                  ? rich("track.claimSource", { source, publisher, published: formatDate(cl.published), checked })
                                  : rich("track.claimSourceUndated", { source, publisher, checked })}
                                {cl.note ? (
                                  <>
                                    {" "}
                                    <span lang={contentLang}>{cl.note}</span>
                                  </>
                                ) : null}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                      <h4 className="case-study__h">{t("track.takeaways")}</h4>
                      <ul lang={contentLang}>
                        {c.lessons_learned.map((l) => (
                          <li key={l}>{l}</li>
                        ))}
                      </ul>
                      {c.caveat ? <p className="small muted">{rich("track.caveat", { caveat: <span lang={contentLang}>{c.caveat}</span> })}</p> : null}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <p className="muted">{t("track.noCaseStudies")}</p>
            )}
          </section>

          <section id="alternatives" className="section" aria-labelledby="alternatives-h">
            <h2 id="alternatives-h">{t("track.alternativesHeading")}</h2>
            {track.alternatives?.length ? (
              <>
                <p className="muted">
                  {track.alternatives_checked_on
                    ? t("track.alternativesIntroChecked", { date: formatDate(track.alternatives_checked_on) })
                    : t("track.alternativesIntro")}
                </p>
                <AlternativeList items={track.alternatives} />
                {track.complements ? (
                  <>
                    <h3 className="h-small" lang={contentLang}>
                      {track.complements.title}
                    </h3>
                    <p className="muted" lang={contentLang}>
                      {track.complements.intro}
                    </p>
                    <AlternativeList items={track.complements.items} headingLevel={4} />
                  </>
                ) : null}
              </>
            ) : (
              <p className="muted">{t("track.alternativesPending")}</p>
            )}
          </section>

          <section id="resources" className="section" aria-labelledby="resources-h">
            <h2 id="resources-h">{t("track.navResources")}</h2>
            <p className="muted">{t("track.resourcesIntro")}</p>
            {track.resources.map((r) => (
              <ResourceItem key={r.url} r={r} />
            ))}
          </section>

          <section id="about" className="section" aria-labelledby="about-h">
            <h2 id="about-h">{t("track.navAbout")}</h2>
            <p className="muted small">
              {t("track.aboutText", { version: track.content_version, date: formatDate(track.last_reviewed), owner: track.owner })}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

/** One card per alternative (or complementary tool): when to choose it, when to look elsewhere, its licence. */
function AlternativeList({ items, headingLevel = 3 }: { items: Alternative[]; headingLevel?: 3 | 4 }) {
  const { t, contentLang } = useI18n();
  const Heading = headingLevel === 4 ? "h4" : "h3";
  return (
    <ul className="alternatives">
      {items.map((a) => (
        <li key={a.name} className="alternative">
          <Heading className="alternative__name" lang={contentLang}>
            {a.url ? (
              <a href={a.url} rel="noopener noreferrer" target="_blank">
                {a.name}
              </a>
            ) : (
              a.name
            )}{" "}
            <span className="tag">{a.category}</span>
          </Heading>
          <dl className="alternative__facts">
            <dt>{t("track.chooseWhen")}</dt>
            <dd lang={contentLang}>{a.choose_when}</dd>
            <dt>{t("track.lookElsewhere")}</dt>
            <dd lang={contentLang}>{a.avoid_when}</dd>
            <dt>{t("track.licence")}</dt>
            <dd lang={contentLang}>
              {a.licence_source ? (
                <a href={a.licence_source} rel="noopener noreferrer" target="_blank">
                  {a.licence}
                </a>
              ) : (
                a.licence
              )}
              {a.note ? <span className="muted"> — {a.note}</span> : null}
            </dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}
