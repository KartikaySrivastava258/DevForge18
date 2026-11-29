import { isValid, RULE_TEXT, RULES, SUBMISSIONS, workflowExecutor, type OnError, type WorkflowAction, type WorkflowState } from "../../../shared/simulations/n8n/workflow-executor.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: WorkflowAction): string {
  switch (a.type) {
    case "toggleRule":
      return translate("sims.n8nCmdToggleRule", { rule: RULE_TEXT[a.rule] });
    case "setFalseBranch":
      return a.to === "none" ? translate("sims.n8nCmdDisconnect") : translate("sims.n8nCmdConnect");
    case "setOnError":
      // i18n-ignore-next-line: the path and option names as n8n's node settings show them
      return `Check seats → Settings → On Error: ${a.mode === "stop" ? "Stop Workflow" : "Continue (using error output)"}`;
    case "setRetries":
      return a.retries ? translate("sims.n8nCmdRetries", { retries: String(a.retries) }) : translate("sims.n8nCmdRetriesOff");
    case "run":
      return "Execute workflow"; // i18n-ignore: n8n's button name
  }
}

type Outcome = "notRun" | "neverProcessed" | "dropped" | "errorWorkflow" | "notSaved" | "saved";
const OUTCOME_LABEL = {
  notRun: "sims.n8nOutcomeNotRun",
  neverProcessed: "sims.n8nOutcomeNeverProcessed",
  dropped: "sims.n8nOutcomeDropped",
  errorWorkflow: "sims.n8nOutcomeErrorWorkflow",
  notSaved: "sims.n8nOutcomeNotSaved",
  saved: "sims.n8nOutcomeSaved",
} as const satisfies Record<Outcome, string>;

const ids = (list: number[]) => (list.length ? list.map((id) => `#${id}`).join(" ") : "—");

function N8nWorkflowView({ state, dispatch }: ViewProps<WorkflowState, WorkflowAction>) {
  const r = state.last;
  const { t, contentLang } = useI18n();
  const outcome = (id: number): Outcome =>
    !r ? "notRun" : r.status === "error" ? (r.notRun.includes(id) ? "neverProcessed" : r.dropped.includes(id) ? "dropped" : r.toErrorWorkflow.includes(id) ? "errorWorkflow" : "notSaved") : r.saved.includes(id) ? "saved" : r.toErrorWorkflow.includes(id) ? "errorWorkflow" : "dropped";
  return (
    <div className="n8n-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.n8nLastExecution")}</dt>
          <dd className={r ? (r.status === "success" ? "rag-sim__ok" : "rag-sim__bad") : undefined}>{r ? (r.status === "success" ? t("sims.n8nSucceeded") : t("sims.n8nFailed")) : t("sims.n8nNotRunYet")}</dd>
        </div>
        <div>
          <dt>{t("sims.n8nSaved")}</dt>
          <dd>{r ? ids(r.saved) : "—"}</dd>
        </div>
        <div>
          <dt>{t("sims.n8nErrorWorkflow")}</dt>
          <dd>{r ? ids(r.toErrorWorkflow) : "—"}</dd>
        </div>
        <div>
          <dt>{t("sims.n8nDroppedSilently")}</dt>
          <dd>{r ? ids(r.dropped) : "—"}</dd>
        </div>
      </dl>

      <fieldset className="airflow-sim__backfill">
        <legend>{t("sims.n8nChecksLegend")}</legend>
        <div className="n8n-sim__rules">
          {RULES.map((rule) => (
            <label key={rule} className="n8n-sim__rule">
              <input type="checkbox" checked={state.rules.includes(rule)} onChange={() => dispatch({ type: "toggleRule", rule })} /> <span lang={contentLang}>{RULE_TEXT[rule]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="prom-sim__query">
        <Field label={t("sims.n8nFalseOutput")}>
          {(id) => (
            <select id={id} value={state.falseBranch} onChange={(e) => dispatch({ type: "setFalseBranch", to: e.target.value as WorkflowState["falseBranch"] })}>
              <option value="none">{t("sims.n8nNotConnected")}</option>
              <option value="errorWorkflow">{t("sims.n8nToErrorWorkflow")}</option>
            </select>
          )}
        </Field>
        <Field label={t("sims.n8nOnError")}>
          {(id) => (
            <select id={id} value={state.onError} onChange={(e) => dispatch({ type: "setOnError", mode: e.target.value as OnError })}>
              {/* i18n-ignore-next-line: n8n's own option names */}
              <option value="stop">Stop Workflow</option>
              {/* i18n-ignore-next-line: n8n's own option names */}
              <option value="errorOutput">Continue (using error output)</option>
            </select>
          )}
        </Field>
        <Field label={t("sims.n8nRetries")}>
          {(id) => (
            <select id={id} value={state.retries} onChange={(e) => dispatch({ type: "setRetries", retries: Number(e.target.value) })}>
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </Field>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "run" })}>
          {t("sims.n8nRun")}
        </button>
      </div>

      <table className="airflow-sim__runs">
        <caption className="sr-only">{t("sims.n8nCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{t("sims.n8nColSubmission")}</th>
            <th scope="col">{t("sims.n8nColOutcome")}</th>
          </tr>
        </thead>
        <tbody>
          {SUBMISSIONS.map((s) => {
            const out = outcome(s.id);
            const wrong = r !== null && ((isValid(s) && out !== "saved") || (!isValid(s) && out !== "errorWorkflow"));
            return (
              <tr key={s.id}>
                <th scope="row">{s.id}</th>
                <td>
                  {s.name || <em>{t("sims.n8nNoName")}</em>}
                  <span className="airflow-sim__detail">
                    {s.email} · {s.track}
                    {isValid(s) ? "" : t("sims.n8nInvalid")}
                  </span>
                </td>
                <td className={wrong ? "airflow-sim__rows--wrong" : undefined}>{t(OUTCOME_LABEL[out])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {r ? (
        <ol className="n8n-sim__trace" aria-label={t("sims.n8nTraceLabel")}>
          {r.trace.map((step) => (
            <li key={step.node}>
              <strong>{step.node}</strong>
              {step.outputs.map((o, i) => (
                <span key={i} className="n8n-sim__out">
                  {/* i18n-ignore-next-line: the node's output names (true/false of an If node, its success and error outputs) */}
                  {step.outputs.length > 1 ? (step.node === "Valid?" ? (i === 0 ? "true: " : "false: ") : i === 0 ? "ok: " : "error: ") : ""}
                  {ids(o)}
                </span>
              ))}
              {step.note ? <span className="airflow-sim__detail" lang={contentLang}>{step.note}</span> : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="small muted">{t("sims.n8nRunHint")}</p>
      )}
    </div>
  );
}

const entry: SimulationEntry = { model: workflowExecutor, View: N8nWorkflowView, command: (a) => command(a as WorkflowAction) };
export default entry;
