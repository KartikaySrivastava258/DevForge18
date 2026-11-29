import { DURATION, JOBS, workflowRun, type JobId, type WorkflowRunAction, type WorkflowRunState } from "../../../shared/simulations/github-actions/workflow-run.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: WorkflowRunAction): string {
  switch (a.type) {
    case "toggleNeed":
      return translate("sims.ghaCmdToggleNeed", { job: a.job, on: a.on });
    case "setUnitMode":
      return a.mode === "matrix" ? "jobs.unit.strategy.matrix.node: [20, 22, 24]" : translate("sims.ghaCmdSequential");
    case "setFailing":
      return translate(a.failing ? "sims.ghaCmdMakeFail" : "sims.ghaCmdMakePass", { job: a.job });
    case "run":
      return translate("sims.ghaCmdRun");
  }
}

function WorkflowRunView({ state, dispatch }: ViewProps<WorkflowRunState, WorkflowRunAction>) {
  const { t, contentLang } = useI18n();
  const r = state.last;
  const scale = Math.max(12, r?.total ?? 12);
  return (
    <div className="ghrun-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.ghaRunTime")}</dt>
          <dd className={r ? (r.total <= 12 ? "rag-sim__ok" : "rag-sim__bad") : undefined}>{r ? t("common.minutes", { n: r.total }) : t("sims.ghaNotRunYet")}</dd>
        </div>
        <div>
          <dt>{t("sims.ghaUnitTests")}</dt>
          <dd>{state.unitMode === "matrix" ? t("sims.ghaUnitMatrix") : t("sims.ghaUnitSequential")}</dd>
        </div>
      </dl>

      <table className="airflow-sim__runs ghrun-sim__needs">
        <caption className="sr-only">{t("sims.ghaCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("sims.ghaJob")}</th>
            {/* i18n-ignore-next-line: the workflow keyword `needs` */}
            <th scope="col">needs</th>
            <th scope="col">
              <span className="sr-only">{t("sims.ghaFailOnPurpose")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {JOBS.map((j) => (
            <tr key={j}>
              <th scope="row">
                {j}
                <span className="airflow-sim__detail">{j === "unit" ? (state.unitMode === "matrix" ? t("sims.ghaMinutesTimesThree", { n: DURATION.unit }) : t("common.minutes", { n: DURATION.unit * 3 })) : t("common.minutes", { n: DURATION[j] })}</span>
              </th>
              <td>
                <span className="ghrun-sim__chips">
                  {JOBS.filter((o) => o !== j).map((o) => (
                    <label key={o} className="n8n-sim__rule">
                      <input type="checkbox" checked={state.needs[j].includes(o)} onChange={() => dispatch({ type: "toggleNeed", job: j, on: o })} /> {o}
                    </label>
                  ))}
                </span>
              </td>
              <td>
                <label className="n8n-sim__rule">
                  <input type="checkbox" checked={state.failing.includes(j as JobId)} onChange={(e) => dispatch({ type: "setFailing", job: j, failing: e.target.checked })} /> {t("sims.ghaFails")}
                </label>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="prom-sim__query">
        <label className="n8n-sim__rule">
          <input type="checkbox" checked={state.unitMode === "matrix"} onChange={(e) => dispatch({ type: "setUnitMode", mode: e.target.checked ? "matrix" : "sequential" })} /> {t("sims.ghaRunAsMatrix")}
        </label>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "run" })}>
          {t("sims.ghaRunWorkflow")}
        </button>
      </div>

      {r ? (
        <ol className="ghrun-sim__timeline" aria-label={t("sims.ghaTimeline", { n: r.total })}>
          {r.jobs.map((j) => (
            <li key={j.name} data-result={j.result}>
              <span className="ghrun-sim__name">{j.name}</span>
              <span className="ghrun-sim__track">
                {j.start !== null && j.end !== null ? (
                  <span className="ghrun-sim__bar" style={{ marginLeft: `${(j.start / scale) * 100}%`, width: `${((j.end - j.start) / scale) * 100}%` }}>
                    {j.start}–{j.end}
                  </span>
                ) : (
                  // i18n-ignore-next-line: GitHub Actions job status, as the tool shows it
                  <span className="muted small" lang={contentLang}>skipped</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="small muted">{t("sims.ghaPressRun")}</p>
      )}
    </div>
  );
}

const entry: SimulationEntry = { model: workflowRun, View: WorkflowRunView, command: (a) => command(a as WorkflowRunAction) };
export default entry;
