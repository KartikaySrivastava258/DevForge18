import { cacheLoad, DURATION, hitRatio, keyCount, peak, POLICIES, POLICY_NOTES, traffic, type CacheAction, type CacheState, type Policy } from "../../../shared/simulations/redis/cache-load.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: CacheAction): string {
  switch (a.type) {
    case "tick":
      return translate("sims.redisCmdTick", { count: a.count ?? 1 });
    case "setCache":
      return translate(a.on ? "sims.redisCmdCacheOn" : "sims.redisCmdCacheOff");
    case "setTtl":
      return `SET … EX ${a.seconds}`;
    case "setSingleFlight":
      return translate(a.on ? "sims.redisCmdSingleFlightOn" : "sims.redisCmdSingleFlightOff");
    case "setPolicy":
      return `CONFIG SET maxmemory-policy ${a.policy}`;
    case "setMaxKeys":
      return a.keys === null ? translate("sims.redisCmdNoLimit") : translate("sims.redisCmdMaxKeys", { keys: a.keys });
  }
}

const H = 160, W = 600, L = 34, B = 22, T = 10;

function LoadChart({ state }: { state: CacheState }) {
  const { t } = useI18n();
  const max = 400;
  const x = (s: number) => L + (s / DURATION) * (W - L - 6);
  const y = (q: number) => T + (1 - q / max) * (H - T - B);
  const pts = state.dbLoad.map((q, t) => `${x(t)},${y(q)}`).join(" ");
  const req = Array.from({ length: DURATION }, (_, t) => `${x(t)},${y(traffic(t))}`).join(" ");
  return (
    <svg className="mlflow-sim__plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t("sims.redisChartLabel", { seconds: state.t, peak: peak(state), limit: state.limit })}>
      <line className="mlflow-sim__axis" x1={L} y1={H - B} x2={W - 6} y2={H - B} />
      <line className="mlflow-sim__axis" x1={L} y1={T} x2={L} y2={H - B} />
      <polyline className="sprint-sim__ideal" points={req} />
      <line className="mlflow-sim__limit" x1={L} y1={y(state.limit)} x2={W - 6} y2={y(state.limit)} />
      <polyline className="sprint-sim__line" points={pts} />
      {[0, 20, 40, 60].map((s) => (
        <text key={s} className="mlflow-sim__tick" x={x(s)} y={H - B + 14} textAnchor="middle">
          {s}s{/* i18n-ignore: value with the SI unit symbol for seconds */}
        </text>
      ))}
      {[0, 200, 400].map((q) => (
        <text key={q} className="mlflow-sim__tick" x={L - 4} y={y(q) + 4} textAnchor="end">
          {q}
        </text>
      ))}
    </svg>
  );
}

function CacheLoadView({ state, dispatch }: ViewProps<CacheState, CacheAction>) {
  const { t, contentLang } = useI18n();
  const started = state.t > 0;
  return (
    <div className="cache-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.redisSecond")}</dt>
          <dd>
            {t("sims.redisOf", { n: state.t, total: DURATION })}
          </dd>
        </div>
        <div>
          <dt>{t("sims.redisHitRatio")}</dt>
          <dd>{(hitRatio(state) * 100).toFixed(1)} %</dd>
        </div>
        <div>
          <dt>{t("sims.redisPeakLoad")}</dt>
          <dd className={peak(state) > state.limit ? "rag-sim__bad" : "rag-sim__ok"}>
            {t("sims.redisPerSecondLimit", { peak: peak(state), limit: state.limit })}
          </dd>
        </div>
        {state.maxKeys !== null ? (
          <>
            <div>
              <dt>{t("sims.redisKeysInMemory")}</dt>
              <dd>
                {t("sims.redisKeysRoom", { n: keyCount(state), max: state.maxKeys })}
              </dd>
            </div>
            <div>
              <dt>{t("sims.redisSessionsEvicted")}</dt>
              <dd className={state.sessionsLost ? "rag-sim__bad" : "rag-sim__ok"}>{state.sessionsLost}</dd>
            </div>
            <div>
              <dt>{t("sims.redisWritesRefused")}</dt>
              <dd className={state.oom ? "rag-sim__bad" : "rag-sim__ok"}>{state.oom}</dd>
            </div>
          </>
        ) : null}
      </dl>
      <div className="prom-sim__query">
        <label className="n8n-sim__rule">
          <input type="checkbox" checked={state.cacheOn} disabled={started} onChange={(e) => dispatch({ type: "setCache", on: e.target.checked })} /> Cache-aside{/* i18n-ignore: name of the caching pattern */}
        </label>
        <Field label={t("sims.redisTtlSeconds")}>
          {(id) => (
            <select id={id} value={state.ttl} disabled={started} onChange={(e) => dispatch({ type: "setTtl", seconds: Number(e.target.value) })}>
              {[1, 5, 10, 30, 60, 120].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </Field>
        <label className="n8n-sim__rule">
          <input type="checkbox" checked={state.singleFlight} disabled={started} onChange={(e) => dispatch({ type: "setSingleFlight", on: e.target.checked })} /> Single flight{/* i18n-ignore: name of the technique (singleflight) */}
        </label>
        <Field label={t("sims.redisMemoryLimit")}>
          {(id) => (
            <select id={id} value={state.maxKeys ?? "none"} disabled={started} onChange={(e) => dispatch({ type: "setMaxKeys", keys: e.target.value === "none" ? null : Number(e.target.value) })}>
              <option value="none">{t("sims.redisNoLimitOption")}</option>
              {[20, 30, 40, 50, 60, 80].map((n) => (
                <option key={n} value={n}>
                  {t("sims.redisRoomForKeys", { n })}
                </option>
              ))}
            </select>
          )}
        </Field>
        {/* i18n-ignore-next-line: Redis configuration directive */}
        <Field label="maxmemory-policy">
          {(id) => (
            <select id={id} value={state.policy} disabled={started} onChange={(e) => dispatch({ type: "setPolicy", policy: e.target.value as Policy })}>
              {POLICIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}
        </Field>
        <button type="button" className="btn btn--small" disabled={state.t >= DURATION} onClick={() => dispatch({ type: "tick", count: DURATION - state.t })}>
          {t("sims.redisRunRest")}
        </button>
      </div>
      <figure className="mlflow-sim__figure">
        <LoadChart state={state} />
        <figcaption className="small muted">{t("sims.redisLegend")}</figcaption>
      </figure>
      {state.maxKeys !== null || state.sessions.length ? (
        <p className="small muted">
          {state.policy}: <span lang={contentLang}>{POLICY_NOTES[state.policy]}</span> {t("sims.redisSessionsStored", { count: state.sessions.length })}
        </p>
      ) : null}
    </div>
  );
}

const entry: SimulationEntry = { model: cacheLoad, View: CacheLoadView, command: (a) => command(a as CacheAction) };
export default entry;
