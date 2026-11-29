import { useState } from "react";
import { BUILDS, buildQueue, LABELS, maxWait, MINUTES, waitOf, type Label, type QueueAction, type QueueState } from "../../../shared/simulations/jenkins/build-queue.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: QueueAction): string {
  if (a.type === "addAgent") return translate("sims.jenkinsCmdAddAgent", { label: a.label, count: a.executors });
  if (a.type === "removeAgent") return translate("sims.jenkinsCmdRemoveAgent", { name: a.name });
  return translate("sims.jenkinsCmdTick", { count: a.count ?? 1 });
}

function BuildQueueView({ state, dispatch }: ViewProps<QueueState, QueueAction>) {
  const { t, rich } = useI18n();
  const [label, setLabel] = useState<Label>("docker");
  const [executors, setExecutors] = useState(1);
  const started = state.t > 0;
  return (
    <div className="queue-sim">
      <dl className="k8s-sim__summary">
        <div><dt>{t("sims.jenkinsMinute")}</dt><dd>{t("sims.jenkinsOf", { n: state.t, total: MINUTES })}</dd></div>
        <div><dt>{t("sims.jenkinsLongestWait")}</dt><dd className={maxWait(state) <= 2 ? "rag-sim__ok" : "rag-sim__bad"}>{t("common.minutes", { n: maxWait(state) })}</dd></div>
        <div><dt>{t("sims.jenkinsFinished")}</dt><dd>{t("sims.jenkinsOf", { n: state.runs.filter((r) => r.end !== null && r.end <= state.t).length, total: BUILDS.length })}</dd></div>
      </dl>
      <div className="kafka-sim__members">
        <strong>{t("sims.jenkinsAgents")}</strong>
        <ul>
          {state.agents.map((a) => (
            <li key={a.name}>
              <span>{rich("sims.jenkinsAgent", { name: a.name, label: a.label, count: a.executors, code: (text) => <code>{text}</code> })}</span>
              <button type="button" className="btn btn--small btn--ghost" disabled={started} aria-label={t("sims.jenkinsRemoveAgent", { name: a.name })} onClick={() => dispatch({ type: "removeAgent", name: a.name })}>{t("sims.jenkinsRemove")}</button>
            </li>
          ))}
        </ul>
      </div>
      <div className="prom-sim__query">
        <Field label={t("sims.jenkinsAgentLabel")}>
          {(id) => (
            <select id={id} value={label} disabled={started} onChange={(e) => setLabel(e.target.value as Label)}>
              {LABELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          )}
        </Field>
        <Field label={t("sims.jenkinsExecutors")}>
          {(id) => (
            <select id={id} value={executors} disabled={started} onChange={(e) => setExecutors(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          )}
        </Field>
        <button type="button" className="btn btn--small btn--ghost" disabled={started} onClick={() => dispatch({ type: "addAgent", label, executors })}>{t("sims.jenkinsAddAgent")}</button>
        <button type="button" className="btn btn--small" disabled={state.t >= MINUTES} onClick={() => dispatch({ type: "tick", count: MINUTES - state.t })}>{t("sims.jenkinsRunHalfHour")}</button>
      </div>
      <table className="airflow-sim__runs">
        <caption className="sr-only">{t("sims.jenkinsCaption")}</caption>
        <thead><tr><th scope="col">{t("sims.jenkinsBuild")}</th><th scope="col">{t("sims.jenkinsRanOn")}</th><th scope="col">{t("sims.jenkinsWaited")}</th></tr></thead>
        <tbody>
          {BUILDS.map((b) => {
            const r = state.runs.find((x) => x.id === b.id)!;
            const arrived = b.at < state.t;
            return (
              <tr key={b.id}>
                <th scope="row">{b.id}<span className="airflow-sim__detail">{t("sims.jenkinsBuildDetail", { label: b.label, at: b.at, minutes: b.minutes })}</span></th>
                <td>{/* i18n-ignore: agent name and minute values */ r.agent ? `${r.agent}, ${r.start}–${r.end}` : arrived ? t("sims.jenkinsWaiting") : "—"}</td>
                <td className={arrived && waitOf(r, state.t) > 2 ? "airflow-sim__rows--wrong" : undefined}>{arrived || r.start !== null ? t("common.minutes", { n: waitOf(r, state.t) }) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const entry: SimulationEntry = { model: buildQueue, View: BuildQueueView, command: (a) => command(a as QueueAction) };
export default entry;
