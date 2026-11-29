import { useState } from "react";
import { COLUMNS, QUERIES, queryPlanner, ROWS, type Column, type PlannerAction, type PlannerState } from "../../../shared/simulations/postgresql/query-planner.ts";
import { useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: PlannerAction): string {
  switch (a.type) {
    case "createIndex":
      return `CREATE INDEX ON orders (${a.columns.join(", ")});`;
    case "dropIndex":
      return `DROP INDEX ${a.name};`;
    case "explain":
      return "EXPLAIN …";
  }
}

function QueryPlannerView({ state, dispatch }: ViewProps<PlannerState, PlannerAction>) {
  const [first, setFirst] = useState<Column>("customer_id");
  const [second, setSecond] = useState<Column | "">("");
  const p = state.last;
  const share = p ? p.touched / ROWS : 0;
  const { t } = useI18n();
  return (
    <div className="planner-sim">
      <p className="planner-sim__sql">
        <code>{QUERIES[state.query]?.sql}</code>
      </p>
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.pgPlanPlan")}</dt>
          <dd>{p ? (p.kind === "seq" ? "Seq Scan" : `Index Scan using ${p.index}`) /* i18n-ignore: EXPLAIN plan node names, as PostgreSQL prints them */ : t("sims.pgPlanNotExplained")}</dd>
        </div>
        <div>
          <dt>{t("sims.pgPlanRowsTouched")}</dt>
          <dd className={p ? (p.touched < ROWS / 100 ? "rag-sim__ok" : "rag-sim__bad") : undefined}>{p ? t("sims.pgPlanTouchedShare", { rows: p.touched.toLocaleString("en"), percent: (share * 100).toFixed(share < 0.01 ? 2 : 0) }) : "—"}</dd>
        </div>
        <div>
          <dt>{t("sims.pgPlanRowsReturned")}</dt>
          <dd>{p ? p.returned.toLocaleString("en") : "—"}</dd>
        </div>
      </dl>
      {p ? (
        <div className="planner-sim__bar" role="img" aria-label={t("sims.pgPlanTouchedLabel", { touched: String(p.touched), rows: String(ROWS) })}>
          <span style={{ width: `${Math.max(0.5, share * 100)}%` }} />
        </div>
      ) : null}

      <div className="prom-sim__query">
        <Field label={t("sims.pgPlanColumn1")}>
          {(id) => (
            <select id={id} value={first} onChange={(e) => setFirst(e.target.value as Column)}>
              {COLUMNS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t("sims.pgPlanColumn2")}>
          {(id) => (
            <select id={id} value={second} onChange={(e) => setSecond(e.target.value as Column | "")}>
              <option value="">{t("sims.pgPlanNone")}</option>
              {COLUMNS.filter((c) => c !== first).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </Field>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "createIndex", columns: second && second !== first ? [first, second] : [first] })}>
          {t("sims.pgPlanCreateIndex")}
        </button>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "explain" })}>
          {t("sims.pgPlanRunExplain")}
        </button>
      </div>

      <div className="kafka-sim__members">
        <strong>{t("sims.pgPlanIndexes")}</strong>
        {state.indexes.length ? (
          <ul>
            {state.indexes.map((i) => (
              <li key={i.name}>
                <span>
                  <code>{i.name}</code> ({i.columns.join(", ")})
                </span>
                <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.pgPlanDropLabel", { name: i.name })} onClick={() => dispatch({ type: "dropIndex", name: i.name })}>
                  {t("sims.pgPlanDrop")}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">{t("sims.pgPlanOnlyPrimaryKey")}</p>
        )}
      </div>

      {p ? (
        <table className="airflow-sim__runs">
          <caption className="sr-only">{t("sims.pgPlanCaption")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("sims.pgPlanConsidered")}</th>
              <th scope="col">{t("sims.pgPlanRowsTouched")}</th>
              <th scope="col">{t("sims.pgPlanCost")}</th>
            </tr>
          </thead>
          <tbody>
            {p.considered.map((c) => (
              <tr key={c.label}>
                <th scope="row">{c.label}</th>
                <td>{c.touched.toLocaleString("en")}</td>
                <td className={c.cost === p.cost ? "rag-sim__ok" : undefined}>
                  {c.cost.toFixed(0)}
                  {c.cost === p.cost ? t("sims.pgPlanChosen") : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

const entry: SimulationEntry = { model: queryPlanner, View: QueryPlannerView, command: (a) => command(a as PlannerAction) };
export default entry;
