import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading, NotFoundState } from "../components/States.tsx";
import { StepDiagram } from "../components/StepDiagram.tsx";
import { LevelTag } from "../components/Tags.tsx";
import { api, ApiError } from "../lib/api.ts";
import { ArticleBody, useArticleClick } from "../lib/article.tsx";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { LabCompleteResponse, LabMode, LabProgress, LabResponse, PublicLab } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";
import { useScrollSpy } from "../lib/useScrollSpy.ts";
import { LazySimulation } from "../simulations/LazySimulation.tsx";
import { ResourceItem } from "./Track.tsx";

/** Message keys for each lab mode, translated at render time. */
export const LAB_MODE_LABEL = {
  local: "lab.modeLocal",
  simulation: "lab.modeSimulation",
  "read-through": "lab.modeReadThrough",
} as const satisfies Record<LabMode, string>;

export function LabPage({ trackSlug, labId }: { trackSlug: string; labId: string }) {
  const { t, rich, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<LabResponse>(`/api/labs/${encodeURIComponent(labId)}`);
  const [announce, setAnnounce] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const [diagrams, setDiagrams] = useState<HTMLElement[]>([]);
  const [simulations, setSimulations] = useState<HTMLElement[]>([]);
  useTitle(data?.lab.title);
  const active = useScrollSpy(data?.lab.toc.map((item) => item.id) ?? [], Boolean(data));
  const onArticleClick = useArticleClick(setAnnounce);

  const loadedId = data?.lab.id;
  useEffect(() => {
    setDiagrams(Array.from(bodyRef.current?.querySelectorAll<HTMLElement>("[data-step-diagram]") ?? []));
    const sims = Array.from(bodyRef.current?.querySelectorAll<HTMLElement>("[data-simulation]") ?? []);
    for (const el of sims) el.dataset.enhanced = "true";
    setSimulations(sims);
  }, [loadedId]);

  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("lab.loading")} /></div>;
  const { lab, track } = data;
  if (lab.track !== trackSlug) return <div className="page"><NotFoundState /></div>;

  return (
    <div className="page">
      <Crumbs
        items={[
          { label: t("common.navTracks"), to: "/tracks" },
          { label: track?.shortTitle ?? lab.track, to: `/tracks/${lab.track}` },
          { label: t("lab.labs"), to: `/tracks/${lab.track}#practice` },
          { label: lab.title },
        ]}
      />
      <div className="doc">
        <nav className="doc__aside" aria-label={t("lab.contents")}>
          <h2>{t("lab.inThisLab")}</h2>
          <ul>
            {lab.toc.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} aria-current={active === item.id ? "true" : undefined} lang={contentLang}>
                  {item.text}
                </a>
              </li>
            ))}
            <li>
              <a href="#lab-done-h">{t("lab.finishLab")}</a>
            </li>
          </ul>
        </nav>

        <div>
          <header style={{ maxWidth: "var(--measure)" }}>
            <p className="small faint">{t("lab.kicker")}</p>
            <h1 lang={contentLang}>{lab.title}</h1>
            <div className="tags" style={{ marginBottom: "var(--space-5)", alignItems: "center" }}>
              <LevelTag level={lab.level} />
              <span className="tag">{t(LAB_MODE_LABEL[lab.mode])}</span>
              <span className="tag">{t("common.minutes", { n: lab.estimatedMinutes })}</span>
              <span className="small faint">{t("lab.reviewed", { date: formatDate(lab.lastReviewed) })}</span>
            </div>
          </header>

          <p className={`verified verified--${lab.verification.method}`}>
            <strong>
              {lab.verification.method === "executed"
                ? t("lab.verifiedExecuted")
                : lab.verification.method === "pending"
                  ? t("lab.verifiedPending")
                  : t("lab.verifiedDocs")}
            </strong>{" "}
            <span lang={contentLang}>{lab.verification.details}</span>
          </p>

          <section className="objectives" aria-labelledby="lab-objectives-h">
            <h2 id="lab-objectives-h">{t("lab.objectives")}</h2>
            <ul lang={contentLang}>
              {lab.objectives.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
            {lab.prerequisites.length ? (
              <p className="small">
                {rich("lab.prerequisites", {
                  lessons: lab.prerequisites.map((p, i) => (
                    <span key={p.id}>
                      {i ? ", " : ""}
                      <Link to={`/tracks/${p.track}/lessons/${p.id}`} lang={contentLang}>
                        {p.title}
                      </Link>
                    </span>
                  )),
                })}
              </p>
            ) : null}
          </section>

          <div ref={bodyRef} lang={contentLang}>
            <ArticleBody html={lab.html} onClick={onArticleClick} />
          </div>
          {diagrams.map((root) => {
            const slot = root.querySelector("[data-controls]");
            return slot ? createPortal(<StepDiagram root={root} />, slot, root.id) : null;
          })}
          {simulations.map((el) =>
            createPortal(<LazySimulation id={el.dataset.simulation ?? ""} scenario={el.dataset.scenario ?? null} headingLevel={3} embedded />, el, `sim-${el.dataset.simulation}`),
          )}
          <p className="sr-only" aria-live="polite">
            {announce}
          </p>

          <LabCompletion lab={lab} initial={data.progress} challengesDone={data.challengesDone} onChange={reload} />

          {lab.resources.length ? (
            <section className="section" style={{ maxWidth: "var(--measure)" }} aria-labelledby="lab-res-h">
              <h2 id="lab-res-h">{t("lab.resources")}</h2>
              {lab.resources.map((r) => (
                <ResourceItem key={r.url} r={r} />
              ))}
            </section>
          ) : null}

          <nav className="pager" aria-label={t("lab.navigation")}>
            <Link to={`/tracks/${lab.track}#practice`}>
              <small>{t("lab.backToTrack")}</small>
              {rich("lab.allLabs", { track: <span lang={contentLang}>{track?.shortTitle ?? lab.track}</span> })}
            </Link>
          </nav>
        </div>
      </div>
    </div>
  );
}

/**
 * How a lab is finished depends on its mode, and the UI says how completion
 * is established: ticking checkpoints is self-reported; simulation
 * challenges and read-through answers are checked by the server.
 */
function LabCompletion({ lab, initial, challengesDone, onChange }: { lab: PublicLab; initial: LabProgress | null; challengesDone: string[]; onChange: () => void }) {
  const { t, rich, contentLang } = useI18n();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<LabCompleteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const progress = result?.progress ?? initial;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (lab.mode === "local" && ticked.size < lab.checkpoints.length) {
      setError(t("lab.tickEvery", { left: lab.checkpoints.length - ticked.size }));
      return;
    }
    if (lab.mode === "read-through" && lab.questions.some((q) => !answers[q.id])) {
      setError(t("lab.answerEvery"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = lab.mode === "local" ? { checkpoints: [...ticked] } : lab.mode === "read-through" ? { answers } : {};
      const r = await api<LabCompleteResponse>(`/api/labs/${lab.id}/complete`, { method: "POST", body });
      setResult(r);
      if (r.completed) onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("lab.recordFailed"));
    } finally {
      setBusy(false);
    }
  };

  const signIn = (
    <p className="small">
      {rich("lab.signIn", {
        signin: (text) => <Link to={`/login?next=${encodeURIComponent(pathname)}`}>{text}</Link>,
        register: (text) => <Link to={`/register?next=${encodeURIComponent(pathname)}`}>{text}</Link>,
      })}
    </p>
  );

  return (
    <form className="check" onSubmit={submit} aria-labelledby="lab-done-h" noValidate>
      <h2 id="lab-done-h">{t("lab.finishLab")}</h2>
      {progress ? (
        <div className="notice notice--ok" role="status">
          <p>
            {rich(progress.evidence === "verified" ? "lab.completeVerified" : "lab.completeSelf", {
              strong: (text) => <strong>{text}</strong>,
              date: formatDate(progress.completedAt),
            })}{" "}
            <Link to="/dashboard">{t("lab.seeProgress")}</Link>
          </p>
        </div>
      ) : null}

      {progress ? null : lab.mode === "local" ? (
        <>
          <p className="muted">{rich("lab.localIntro", { strong: (text) => <strong>{text}</strong> })}</p>
          <fieldset>
            <legend>{t("lab.checkpoints")}</legend>
            {lab.checkpoints.map((c) => (
              <label className="option" key={c.id}>
                <input
                  type="checkbox"
                  checked={ticked.has(c.id)}
                  onChange={(e) =>
                    setTicked((t) => {
                      const next = new Set(t);
                      if (e.target.checked) next.add(c.id);
                      else next.delete(c.id);
                      return next;
                    })
                  }
                />
                <span lang={contentLang}>{c.text}</span>
              </label>
            ))}
          </fieldset>
        </>
      ) : null}

      {!progress && lab.mode === "simulation" && lab.simulation ? (
        <>
          <p className="muted">{t("lab.simulationIntro")}</p>
          <ul className="lab-challenges">
            {lab.simulation.challenges.map((c) => {
              const done = challengesDone.includes(c.id);
              return (
                <li key={c.id}>
                  <span className={`tag ${done ? "tag--done" : ""}`}>{done ? t("lab.done") : t("lab.toDo")}</span> <span lang={contentLang}>{c.title}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {!progress && lab.mode === "read-through"
        ? lab.questions.map((q, qi) => {
            const fb = result?.grade?.results.find((r) => r.id === q.id);
            return (
              <fieldset key={q.id} aria-describedby={fb ? `labfb-${q.id}` : undefined}>
                <legend>
                  {qi + 1}. <span lang={contentLang}>{q.prompt}</span>
                </legend>
                {q.options.map((o) => (
                  <label className="option" key={o.id}>
                    <input type="radio" name={`lab-${q.id}`} value={o.id} checked={answers[q.id] === o.id} onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))} />
                    <span lang={contentLang}>{o.text}</span>
                  </label>
                ))}
                {fb ? (
                  <div id={`labfb-${q.id}`} className={`feedback ${fb.correct ? "feedback--ok" : "feedback--no"}`}>
                    {fb.correct ? (
                      <>
                        <strong>{t("lab.correct")}</strong> <span lang={contentLang}>{fb.explanation}</span>
                      </>
                    ) : (
                      rich("lab.notQuite", { strong: (text) => <strong>{text}</strong> })
                    )}
                  </div>
                ) : null}
              </fieldset>
            );
          })
        : null}

      <div aria-live="polite">
        {error ? <p className="field__error">{error}</p> : null}
        {result && !result.completed && result.grade ? (
          <p>{t("lab.score", { correct: result.grade.correct, total: result.grade.total })}</p>
        ) : null}
      </div>
      {progress ? null : user ? (
        <button type="submit" className="btn btn--primary" disabled={busy}>
          {busy ? t("lab.recording") : lab.mode === "read-through" ? t("lab.checkAnswers") : lab.mode === "simulation" ? t("lab.recordDone") : t("lab.markDone")}
        </button>
      ) : (
        signIn
      )}
    </form>
  );
}
