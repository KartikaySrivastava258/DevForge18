import {
  anomalies,
  committedRows,
  isolationTimeline,
  LEVELS,
  nextStatement,
  SCRIPTS,
  txStatus,
  TXS,
  type Entry,
  type IsoAction,
  type IsoState,
  type Level,
  type TxName,
} from "../../../shared/simulations/postgresql/isolation-timeline.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: IsoAction): string {
  switch (a.type) {
    case "setLevel":
      return translate("sims.pgIsoCmdLevel", { level: a.level.toUpperCase() });
    case "run":
      return translate("sims.pgIsoCmdRun", { tx: a.tx });
    case "retry":
      return translate("sims.pgIsoCmdRetry", { tx: a.tx });
  }
}

const show = (v: unknown) => (typeof v === "boolean" ? (v ? "t" : "f") : String(v));

function Cell({ entry }: { entry: Entry }) {
  const { t, contentLang } = useI18n();
  if (entry.kind === "skip") return <span className="airflow-sim__detail"><span lang={contentLang}>{entry.out[0]}</span> {t("sims.pgIsoUpdateNotSent")}</span>;
  return (
    <>
      <code className="iso-sim__sql">{entry.sql}</code>
      <samp className="iso-sim__out" data-kind={entry.kind === "wait" ? "wait" : entry.error ? "error" : "ok"}>
        {entry.kind === "wait" ? t("sims.pgIsoWaitingLock") : entry.out.length ? entry.out.join("\n") : t("sims.pgIsoNoRows")}
      </samp>
      {entry.kind === "resume" ? <span className="airflow-sim__detail">{t("sims.pgIsoFinishedAfterWait")}</span> : null}
    </>
  );
}

function IsolationTimelineView({ state, dispatch }: ViewProps<IsoState, IsoAction>) {
  const started = state.timeline.length > 0;
  const found = anomalies(state);
  const { t, rich, contentLang } = useI18n();
  return (
    <div className="iso-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.pgIsoLevel")}</dt>
          <dd>{state.level.toUpperCase()}</dd>
        </div>
        {TXS.map((tx) => (
          <div key={tx}>
            <dt>{tx}</dt>
            <dd>
              <span className="airflow-sim__state" lang={contentLang} data-state={txStatus(state, tx) === "committed" ? "success" : txStatus(state, tx) === "failed" ? "failed" : undefined}>
                {txStatus(state, tx)}
              </span>
              {state.tx[tx].attempts > 1 ? t("sims.pgIsoAttempt", { n: state.tx[tx].attempts }) : ""}
            </dd>
          </div>
        ))}
      </dl>

      <div className="prom-sim__query">
        <Field label={t("sims.pgIsoLevelBoth")}>
          {(id) => (
            <select id={id} value={state.level} disabled={started} onChange={(e) => dispatch({ type: "setLevel", level: e.target.value as Level })}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l.toUpperCase()}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="iso-sim__next">
        {TXS.map((tx: TxName) => {
          const next = nextStatement(state, tx);
          const status = txStatus(state, tx);
          return (
            <div key={tx} className="iso-sim__tx">
              <p>
                {rich("sims.pgIsoNext", { tx: <strong>{tx}</strong> })}{" "}
                {next ? <code className="iso-sim__sql">{next}</code> : <span className="muted">{status === "failed" ? t("sims.pgIsoNothingFailed") : t("sims.pgIsoNothingCommitted")}</span>}
              </p>
              <button type="button" className="btn btn--small" disabled={!next || status === "waiting"} onClick={() => dispatch({ type: "run", tx })}>
                {t("sims.pgIsoRun", { tx })}
              </button>{" "}
              {status === "failed" ? (
                <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "retry", tx })}>
                  {t("sims.pgIsoRetry", { tx })}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>

      <table className="airflow-sim__runs iso-sim__timeline">
        <caption className="small muted">{t("sims.pgIsoTimelineCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">T1</th>{/* i18n-ignore: transaction names */}
            <th scope="col">T2</th>{/* i18n-ignore: transaction names */}
          </tr>
        </thead>
        <tbody>
          {state.timeline.length ? (
            state.timeline.map((e, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                <td>{e.tx === "T1" ? <Cell entry={e} /> : null}</td>
                <td>{e.tx === "T2" ? <Cell entry={e} /> : null}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={3} className="muted">
                {t("sims.pgIsoNothingYet")}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {SCRIPTS[state.script]!.tables.map((table) => (
        <table key={table.name} className="airflow-sim__runs iso-sim__data">
          <caption className="small muted">{t("sims.pgIsoCommittedRows", { table: table.name })}</caption>
          <thead>
            <tr>
              {table.columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {committedRows(state, table.name).map((row) => (
              <tr key={String(row[table.key])}>
                {table.columns.map((c) => (
                  <td key={c}>{show(row[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}

      <div className="iso-sim__anomalies">
        <strong>{t("sims.pgIsoAnomalies")}</strong>
        {found.length ? (
          <ul>
            {found.map((a) => (
              <li key={a} lang={contentLang} className={a.startsWith("Serialization failure") /* i18n-ignore: matches the model's English text */ ? undefined : "rag-sim__bad"}>
                {a}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">{t("sims.pgIsoNoneYet")}</p>
        )}
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: isolationTimeline, View: IsolationTimelineView, command: (a) => command(a as IsoAction) };
export default entry;
