import { BACKLOG, committedPoints, DEVS, goalDone, SPRINT_DAYS, sprintBoard, story, type Column, type SprintAction, type SprintState } from "../../../shared/simulations/jira/sprint-board.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: SprintAction): string {
  switch (a.type) {
    case "commit":
      return translate("sims.jiraCmdCommit", { id: a.id });
    case "uncommit":
      return translate("sims.jiraCmdUncommit", { id: a.id });
    case "setWip":
      return `Board settings → Columns → In Progress: max ${a.limit}`; // i18n-ignore: the Jira settings path, as Jira shows it
    case "tick":
      return translate("sims.jiraCmdTick", { count: a.count ?? 1 });
  }
}

const COLUMNS: [Column, string][] = [["todo", "To Do"], ["progress", "In Progress"], ["done", "Done"]]; // i18n-ignore: Jira's default column names, as the board shows them
const W = 320, H = 170, L = 34, B = 26, T = 10, R = 10;

function Burndown({ state }: { state: SprintState }) {
  const total = state.burndown[0] ?? 0;
  const max = Math.max(1, total);
  const x = (d: number) => L + (d / SPRINT_DAYS) * (W - L - R);
  const y = (p: number) => T + (1 - p / max) * (H - T - B);
  const points = state.burndown.map((p, d) => `${x(d)},${y(p)}`).join(" ");
  const { t } = useI18n();
  return (
    <svg className="mlflow-sim__plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("sims.jiraBurndownLabel", { points: state.burndown.map((p) => p.toFixed(1)).join(", "), day: state.day })}>
      <line className="mlflow-sim__axis" x1={L} y1={H - B} x2={W - R} y2={H - B} />
      <line className="mlflow-sim__axis" x1={L} y1={T} x2={L} y2={H - B} />
      <line className="sprint-sim__ideal" x1={x(0)} y1={y(total)} x2={x(SPRINT_DAYS)} y2={y(0)} />
      <polyline className="sprint-sim__line" points={points} />
      {[0, 5, 10].map((d) => (
        <text key={d} className="mlflow-sim__tick" x={x(d)} y={H - B + 14} textAnchor="middle">
          {d}
        </text>
      ))}
      <text className="mlflow-sim__tick" x={L - 4} y={y(total) + 4} textAnchor="end">
        {total}
      </text>
      <text className="mlflow-sim__tick" x={L - 4} y={y(0) + 4} textAnchor="end">
        0
      </text>
      <text className="mlflow-sim__tick" x={(L + W - R) / 2} y={H - 2} textAnchor="middle">
        {t("sims.jiraBurndownAxis")}
      </text>
    </svg>
  );
}

function SprintBoardView({ state, dispatch }: ViewProps<SprintState, SprintAction>) {
  const planning = state.day === 0;
  const progress = state.cards.filter((c) => c.column === "progress").length;
  const { t, contentLang } = useI18n();
  return (
    <div className="sprint-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.jiraDay")}</dt>
          <dd>{t("sims.jiraDayOf", { day: state.day, days: SPRINT_DAYS })}</dd>
        </div>
        <div>
          <dt>{t("sims.jiraCommitted")}</dt>
          <dd>{t("sims.jiraCommittedPoints", { points: committedPoints(state), capacity: DEVS * SPRINT_DAYS })}</dd>
        </div>
        <div>
          <dt>{t("sims.jiraPointsLeft")}</dt>
          <dd>{(state.burndown.at(-1) ?? 0).toFixed(1)}</dd>
        </div>
        <div>
          <dt>{t("sims.jiraSprintGoal")}</dt>
          <dd className={goalDone(state) ? "rag-sim__ok" : undefined}>{goalDone(state) ? t("sims.jiraGoalMet") : state.day === SPRINT_DAYS ? t("sims.jiraGoalMissed") : t("sims.jiraGoalInProgress")}</dd>
        </div>
      </dl>

      <div className="prom-sim__query">
        <Field label={t("sims.jiraWipLimit")}>
          {(id) => (
            <select id={id} value={state.wip} onChange={(e) => dispatch({ type: "setWip", limit: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="sprint-sim__board">
        {COLUMNS.map(([col, label]) => {
          const cards = state.cards.filter((c) => c.column === col);
          const over = col === "progress" && progress > state.wip;
          return (
            <section key={col} className="sprint-sim__col" data-over={over ? "true" : "false"} aria-label={t("sims.jiraColumnLabel", { column: label, count: cards.length })}>
              <h4>
                {label} <span className="muted">{col === "progress" ? t("sims.jiraColumnCountMax", { count: cards.length, max: state.wip }) : cards.length}</span>
              </h4>
              <ul>
                {cards.map((c) => {
                  const s = story(c.id);
                  const blocked = c.column === "progress" && c.blockedUntil !== null && state.day < c.blockedUntil + 1 && state.day >= c.blockedUntil - (s.blocker?.days ?? 0) + 1;
                  return (
                    <li key={c.id} className="sprint-sim__card" data-goal={s.goal ? "true" : "false"} data-blocked={blocked ? "true" : "false"}>
                      <strong>{c.id}</strong> <span lang={contentLang}>{s.title}</span>
                      <span className="airflow-sim__detail">
                        {t("sims.jiraCardLeft", { left: (c.left / 10).toFixed(1), points: s.points })}
                        {s.goal ? t("sims.jiraGoalMark") : ""}
                        {blocked ? t("sims.jiraBlockedMark") : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="mlflow-sim__layout">
        <div>
          <strong>{t("sims.jiraBacklog")}</strong>
          <ul className="sprint-sim__plan">
            {BACKLOG.map((s) => {
              const inSprint = state.committed.includes(s.id);
              return (
                <li key={s.id}>
                  <span>
                    {s.id} <span lang={contentLang}>{s.title}</span> · {t("sims.jiraPoints", { points: s.points })}
                    {s.goal ? t("sims.jiraGoalMark") : ""}
                  </span>
                  <button type="button" className="btn btn--small btn--ghost" disabled={!planning} aria-label={inSprint ? t("sims.jiraRemoveLabel", { id: s.id }) : t("sims.jiraAddLabel", { id: s.id })} onClick={() => dispatch({ type: inSprint ? "uncommit" : "commit", id: s.id })}>
                    {inSprint ? t("sims.jiraRemove") : t("sims.jiraAdd")}
                  </button>
                </li>
              );
            })}
          </ul>
          {planning ? <p className="small muted">{t("sims.jiraPlanHint")}</p> : <p className="small muted">{t("sims.jiraPlanOver")}</p>}
        </div>
        <figure className="mlflow-sim__figure">
          <Burndown state={state} />
          <figcaption className="small muted">{t("sims.jiraBurndownCaption")}</figcaption>
        </figure>
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: sprintBoard, View: SprintBoardView, command: (a) => command(a as SprintAction) };
export default entry;
