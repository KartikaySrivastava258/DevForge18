import { useState } from "react";
import { dayLabel, expectedRows, schedulerTimeline, type AirflowAction, type AirflowState, type Reprocess, type WriteMode } from "../../../shared/simulations/airflow/scheduler-timeline.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

const date = (day: number) => `2026-${String(day < 31 ? 1 : day < 59 ? 2 : 3).padStart(2, "0")}-${String(day < 31 ? day + 1 : day < 59 ? day - 30 : day - 58).padStart(2, "0")}`;

function command(a: AirflowAction): string {
  switch (a.type) {
    case "tick":
      return translate("sims.airflowCmdDaysPass", { count: a.count ?? 1 });
    case "setRetries":
      return `@task(retries=${a.retries})`;
    case "setWrite":
      return a.mode === "append" ? translate("sims.airflowCmdWriteAppend") : translate("sims.airflowCmdWriteReplace");
    case "clear":
      return translate("sims.airflowCmdClear", { day: dayLabel(a.day) });
    case "backfill":
      return `airflow backfill create --from-date ${date(a.from)} --to-date ${date(a.to)} --reprocess-behavior ${a.reprocess}`;
  }
}

function AirflowTimelineView({ state, dispatch }: ViewProps<AirflowState, AirflowAction>) {
  const { t, rich, contentLang } = useI18n();
  // The range follows the scenario (the first week, up to today) until the learner picks dates that exist in it.
  const [picked, setPicked] = useState<{ from?: number; to?: number }>({});
  const inRange = (d: number | undefined): d is number => d !== undefined && d >= state.start && d <= state.now;
  const from = inRange(picked.from) ? picked.from : state.start;
  const to = inRange(picked.to) ? picked.to : Math.min(state.start + 6, state.now);
  const [reprocess, setReprocess] = useState<Reprocess>("none");
  const days = Array.from({ length: state.now - state.start + 1 }, (_, i) => state.start + i);
  const dayOptions = days.map((d) => (
    <option key={d} value={d} lang={contentLang}>
      {dayLabel(d)}
    </option>
  ));

  return (
    <div className="airflow-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.airflowToday")}</dt>
          <dd lang={contentLang}>{dayLabel(state.now)}</dd>
        </div>
        <div>
          <dt>{t("sims.airflowSchedule")}</dt>
          <dd>
            {t("sims.airflowScheduleValue", { start: dayLabel(state.start), catchup: state.catchup ? "True" : "False" })}
          </dd>
        </div>
        <div>
          <dt>{t("sims.airflowLoadTask")}</dt>
          <dd>
            {t(state.write === "append" ? "sims.airflowLoadAppends" : "sims.airflowLoadReplaces", { retries: String(state.retries) })}
          </dd>
        </div>
      </dl>

      <table className="airflow-sim__runs">
        <caption className="sr-only">{t("sims.airflowCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("sims.airflowColDate")}</th>
            <th scope="col">{t("sims.airflowColRun")}</th>
            <th scope="col">{t("sims.airflowColRows")}</th>
            <th scope="col">
              <span className="sr-only">{t("sims.airflowColActions")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const run = state.runs.find((r) => r.day === d);
            const rows = state.rows[d] ?? 0;
            const wrong = rows !== 0 && rows !== expectedRows(d);
            return (
              <tr key={d}>
                <th scope="row" lang={contentLang}>{dayLabel(d)}</th>
                <td>
                  {run ? (
                    <>
                      <span className="airflow-sim__state" data-state={run.state} lang={contentLang}>
                        {run.state}
                      </span>{" "}
                      <span className="airflow-sim__detail">
                        {t("sims.airflowRunDetail", { kind: run.kind, count: run.tries })}
                      </span>
                    </>
                  ) : (
                    <span className="muted">{t("sims.airflowNoRun")}</span>
                  )}
                </td>
                <td className={wrong ? "airflow-sim__rows airflow-sim__rows--wrong" : "airflow-sim__rows"}>
                  {t(wrong ? "sims.airflowRowsWrong" : "sims.airflowRowsValue", { rows, expected: expectedRows(d) })}
                </td>
                <td>
                  {run ? (
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "clear", day: d })}>
                      {rich("sims.airflowClear", { hidden: (text) => <span className="sr-only">{text}</span>, day: dayLabel(d) })}
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="small muted">{t("sims.airflowRowsNote")}</p>

      <div className="prom-sim__query">
        <Field label={t("sims.airflowRetries")}>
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
        <Field label={t("sims.airflowWritesBy")}>
          {(id) => (
            <select id={id} value={state.write} onChange={(e) => dispatch({ type: "setWrite", mode: e.target.value as WriteMode })}>
              <option value="append">{t("sims.airflowWriteAppend")}</option>
              <option value="replace">{t("sims.airflowWriteReplace")}</option>
            </select>
          )}
        </Field>
      </div>

      <fieldset className="airflow-sim__backfill">
        <legend>{t("sims.airflowBackfill")}</legend>
        <div className="prom-sim__query">
          <Field label={t("sims.airflowFrom")}>
            {(id) => (
              <select id={id} value={from} onChange={(e) => setPicked({ ...picked, from: Number(e.target.value) })}>
                {dayOptions}
              </select>
            )}
          </Field>
          <Field label={t("sims.airflowTo")}>
            {(id) => (
              <select id={id} value={to} onChange={(e) => setPicked({ ...picked, to: Number(e.target.value) })}>
                {dayOptions}
              </select>
            )}
          </Field>
          <Field label={t("sims.airflowReprocess")}>
            {(id) => (
              <select id={id} value={reprocess} onChange={(e) => setReprocess(e.target.value as Reprocess)}>
                <option value="none">{t("sims.airflowReprocessNone")}</option>
                <option value="failed">{t("sims.airflowReprocessFailed")}</option>
                <option value="completed">{t("sims.airflowReprocessCompleted")}</option>
              </select>
            )}
          </Field>
          <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "backfill", from, to, reprocess })}>
            {t("sims.airflowCreateBackfill")}
          </button>
        </div>
      </fieldset>
    </div>
  );
}

const entry: SimulationEntry = { model: schedulerTimeline, View: AirflowTimelineView, command: (a) => command(a as AirflowAction) };
export default entry;
