import {
  evaluate,
  INTERVALS,
  promql,
  scrapeAndRate,
  WINDOWS,
  type Interval,
  type P95By,
  type PromAction,
  type PromState,
  type QueryKind,
  type Window,
} from "../../../shared/simulations/prometheus/scrape-and-rate.ts";
import { translate, useI18n, type MessageKey } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

const SHOWN = 300; // seconds of history drawn
const W = 600;
const H = 200;
const PAD = { left: 56, right: 12, top: 12, bottom: 28 };
const TRAFFIC = [0, 5, 10, 20, 30] as const;

const QUERY_LABEL: Record<QueryKind, MessageKey> = {
  raw: "sims.promQueryRaw",
  rate: "sims.promQueryRate",
  "sum-rate": "sims.promQuerySumRate",
  "rate-sum": "sims.promQueryRateSum",
  p95: "sims.promQueryP95",
};
/** PromQL written as-is; null is the one option that needs an explanation. */
const P95_LABEL: Record<P95By, string | null> = { le: "sum by (le)", "instance-le": "sum by (instance, le)", none: null };

function command(a: PromAction): string {
  switch (a.type) {
    case "tick":
      return translate("sims.promTickCommand", { count: a.count ?? 1 });
    case "setTraffic":
      return translate("sims.promTrafficCommand", { instance: `devforge-${a.instance + 1}`, rps: a.rps });
    case "restart":
      return `restart devforge-${a.instance + 1}`;
    case "setInterval":
      return `scrape_interval: ${a.seconds}s`;
    case "setWindow":
      return `range [${a.seconds === 300 ? "5m" : a.seconds === 60 ? "1m" : "30s"}]`;
    case "setQuery":
      return translate("sims.promQueryChanged");
  }
}

function Chart({ state }: { state: PromState }) {
  const from = state.t - SHOWN;
  const points = state.instances.map((i) => i.samples.filter((p) => p.t > from));
  const max = Math.max(1, ...points.flat().map((p) => p.total));
  const x = (t: number) => PAD.left + ((t - from) / SHOWN) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / max) * (H - PAD.top - PAD.bottom);
  const windowStart = x(Math.max(from, state.t - state.window));
  const { t } = useI18n();
  return (
    <svg className="prom-sim__chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("sims.promChartLabel")}>
      <rect className="prom-sim__range" x={windowStart} y={PAD.top} width={x(state.t) - windowStart} height={H - PAD.top - PAD.bottom} />
      <line className="prom-sim__axis" x1={PAD.left} y1={H - PAD.bottom} x2={W - PAD.right} y2={H - PAD.bottom} />
      <line className="prom-sim__axis" x1={PAD.left} y1={PAD.top} x2={PAD.left} y2={H - PAD.bottom} />
      <text className="prom-sim__tick" x={PAD.left - 6} y={PAD.top + 10} textAnchor="end">
        {max}
      </text>
      <text className="prom-sim__tick" x={PAD.left - 6} y={H - PAD.bottom} textAnchor="end">
        0
      </text>
      <text className="prom-sim__tick" x={PAD.left} y={H - 8}>
        {t("sims.promFiveMinAgo")}
      </text>
      <text className="prom-sim__tick" x={W - PAD.right} y={H - 8} textAnchor="end">
        {t("sims.promNow", { t: String(state.t) })}
      </text>
      {points.map((pts, k) => (
        <g key={k} className={`prom-sim__series prom-sim__series--${k + 1}`}>
          <polyline points={pts.map((p) => `${x(p.t)},${y(p.total)}`).join(" ")} />
          {pts.map((p) =>
            k === 0 ? <circle key={p.t} cx={x(p.t)} cy={y(p.total)} r={3} /> : <rect key={p.t} x={x(p.t) - 3} y={y(p.total) - 3} width={6} height={6} />,
          )}
        </g>
      ))}
    </svg>
  );
}

function PromScrapeView({ state, dispatch }: ViewProps<PromState, PromAction>) {
  const result = evaluate(state);
  const truth = state.instances.reduce((n, i) => n + i.rps, 0);
  const { t, contentLang } = useI18n();
  return (
    <div className="prom-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.promTime")}</dt>
          <dd>{t("sims.promSeconds", { n: String(state.t) })}</dd>
        </div>
        <div>
          <dt>{t("sims.promTrueTraffic")}</dt>
          <dd>{t("sims.promRequestsPerSecond", { n: truth })}</dd>
        </div>
        <div>
          <dt>{t("sims.promScrapeInterval")}</dt>
          <dd>{t("sims.promEvery", { n: state.interval })}</dd>
        </div>
      </dl>

      <div className="git-sim__scroll prom-sim__chart-frame" tabIndex={0} role="group" aria-label={t("sims.promChartFrame")}>
        <Chart state={state} />
      </div>
      <ul className="prom-sim__legend">
        {state.instances.map((inst, k) => (
          <li key={inst.name} className={`prom-sim__legend-item prom-sim__legend-item--${k + 1}`}>
            <span aria-hidden="true">{k === 0 ? "●" : "■"}</span> {inst.restarts ? t("sims.promLegendRestarted", { name: inst.name, total: String(inst.total), restarts: inst.restarts }) : t("sims.promLegend", { name: inst.name, total: String(inst.total) })}
          </li>
        ))}
      </ul>

      <div className="prom-sim__instances">
        {state.instances.map((inst, k) => (
          <div key={inst.name} className="prom-sim__instance">
            <strong>{inst.name}</strong>
            <Field label={t("sims.promTraffic")}>
              {(id) => (
                <select id={id} value={inst.rps} onChange={(e) => dispatch({ type: "setTraffic", instance: k, rps: Number(e.target.value) })}>
                  {TRAFFIC.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "restart", instance: k })}>
              {t("sims.promRestart", { name: inst.name })}
            </button>
          </div>
        ))}
        <Field label={t("sims.promScrapeInterval")}>
          {(id) => (
            <select id={id} value={state.interval} onChange={(e) => dispatch({ type: "setInterval", seconds: Number(e.target.value) as Interval })}>
              {INTERVALS.map((n) => (
                <option key={n} value={n}>
                  {t("sims.promSeconds", { n })}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="prom-sim__query">
        <Field label={t("sims.promQuery")}>
          {(id) => (
            <select id={id} value={state.query} onChange={(e) => dispatch({ type: "setQuery", query: e.target.value as QueryKind })}>
              {(Object.keys(QUERY_LABEL) as QueryKind[]).map((q) => (
                <option key={q} value={q}>
                  {t(QUERY_LABEL[q])}
                </option>
              ))}
            </select>
          )}
        </Field>
        {state.query === "p95" ? (
          <Field label={t("sims.promAggregation")}>
            {(id) => (
              <select id={id} value={state.p95By} onChange={(e) => dispatch({ type: "setQuery", query: "p95", p95By: e.target.value as P95By })}>
                {(Object.keys(P95_LABEL) as P95By[]).map((b) => (
                  <option key={b} value={b}>
                    {P95_LABEL[b] ?? t("sims.promP95DropsLe")}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : null}
        <Field label={t("sims.promRange")}>
          {(id) => (
            <select id={id} value={state.window} onChange={(e) => dispatch({ type: "setWindow", seconds: Number(e.target.value) as Window })}>
              {WINDOWS.map((w) => (
                <option key={w} value={w}>
                  {w === 300 ? "5m" : w === 60 ? "1m" : "30s" /* i18n-ignore: PromQL range durations */}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <code className="git-sim__preview prom-sim__promql">{promql(state)}</code>
      <div className="prom-sim__result" aria-live="polite">
        <strong>{t("sims.promResult")}</strong>
        {result.kind === "series" ? (
          <ul>
            {result.series.map((s) => (
              <li key={s.labels}>
                <code>{s.labels}</code> {state.query === "p95" ? t("sims.promValueSeconds", { value: String(s.value) }) : state.query === "raw" ? s.value : t("sims.promValuePerSecond", { value: String(s.value) })}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {t("sims.promNoData")} <span lang={contentLang}>{result.kind === "empty" ? result.reason : result.message}</span>
          </p>
        )}
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: scrapeAndRate, View: PromScrapeView, command: (a) => command(a as PromAction) };
export default entry;
