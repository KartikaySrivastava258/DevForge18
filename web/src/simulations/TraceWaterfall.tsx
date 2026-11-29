import {
  criticalPath,
  duration,
  LATENCIES,
  latest,
  selfTime,
  traceWaterfall,
  type Latency,
  type Service,
  type Span,
  type Trace,
  type WaterfallAction,
  type WaterfallState,
} from "../../../shared/simulations/opentelemetry/trace-waterfall.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

const TUNABLE: Service[] = ["api", "cache", "database", "payment"];

function command(a: WaterfallAction): string {
  switch (a.type) {
    case "send":
      return "curl /checkout";
    case "setCache":
      return a.hit ? translate("sims.otelCacheHitCommand") : translate("sims.otelCacheMissCommand");
    case "setParallel":
      return a.parallel ? translate("sims.otelParallelCommand") : translate("sims.otelSequentialCommand");
    case "setLatency":
      return `${a.service}: +${a.ms} ms`;
    case "select":
      return translate("sims.otelSelectCommand");
  }
}

const depth = (t: Trace, span: Span): number => {
  const parent = t.spans.find((s) => s.spanId === span.parentId);
  return parent ? 1 + depth(t, parent) : 0;
};

function Waterfall({ trace, selected, onSelect }: { trace: Trace; selected: string | null; onSelect: (id: string) => void }) {
  const total = duration(trace);
  const path = new Set(criticalPath(trace));
  const { t } = useI18n();
  return (
    <ol className="otel-sim__waterfall" aria-label={t("sims.otelWaterfall", { id: trace.traceId, ms: String(total) })}>
      {trace.spans.map((span) => {
        const onPath = path.has(span.spanId);
        const own = selfTime(trace, span);
        return (
          <li key={span.spanId}>
            <button
              type="button"
              className="otel-sim__row"
              aria-pressed={selected === span.spanId}
              data-critical={onPath ? "true" : "false"}
              onClick={() => onSelect(span.spanId)}
            >
              <span className="otel-sim__label" style={{ paddingLeft: `${depth(trace, span) * 0.9}rem` }}>
                <strong>{span.service}</strong> <span className="tag">{span.kind}</span> {span.name}
              </span>
              <span className="otel-sim__track" aria-hidden="true">
                <span className="otel-sim__bar" style={{ left: `${(span.start / total) * 100}%`, width: `${Math.max(0.6, ((span.end - span.start) / total) * 100)}%` }} />
              </span>
              <span className="otel-sim__time">
                {/* i18n-ignore-next-line: duration value and unit */}
                {span.end - span.start} ms
                <span className="otel-sim__own">{t("sims.otelOwn", { ms: String(own) })}</span>
                {onPath ? <span className="otel-sim__critical">{t("sims.otelCriticalPath")}</span> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function TraceWaterfallView({ state, dispatch }: ViewProps<WaterfallState, WaterfallAction>) {
  const trace = latest(state);
  const { t, rich } = useI18n();
  return (
    <div className="otel-sim">
      <div className="prom-sim__query">
        <button type="button" className="btn btn--primary btn--small" onClick={() => dispatch({ type: "send" })}>
          {t("sims.otelSend")}
        </button>
        <Field label={t("sims.otelCache")}>
          {(id) => (
            <select id={id} value={state.cacheHit ? "hit" : "miss"} onChange={(e) => dispatch({ type: "setCache", hit: e.target.value === "hit" })}>
              <option value="miss">{t("sims.otelCacheMiss")}</option>
              <option value="hit">{t("sims.otelCacheHit")}</option>
            </select>
          )}
        </Field>
        <Field label={t("sims.otelCalls")}>
          {(id) => (
            <select id={id} value={state.parallel ? "parallel" : "sequential"} onChange={(e) => dispatch({ type: "setParallel", parallel: e.target.value === "parallel" })}>
              <option value="sequential">{t("sims.otelSequential")}</option>
              <option value="parallel">{t("sims.otelParallel")}</option>
            </select>
          )}
        </Field>
      </div>
      <div className="prom-sim__query">
        {TUNABLE.map((service) => (
          <Field key={service} label={t("sims.otelExtraLatency", { service })}>
            {(id) => (
              <select id={id} value={state.extra[service]} onChange={(e) => dispatch({ type: "setLatency", service, ms: Number(e.target.value) as Latency })}>
                {LATENCIES.map((ms) => (
                  <option key={ms} value={ms}>
                    {/* i18n-ignore-next-line: latency value and unit */}
                    +{ms} ms
                  </option>
                ))}
              </select>
            )}
          </Field>
        ))}
      </div>

      {trace ? (
        <>
          <p className="otel-sim__summary">
            {rich("sims.otelLatest", { id: trace.traceId, ms: String(duration(trace)), code: (text) => <code>{text}</code>, strong: (text) => <strong>{text}</strong> })}
            {state.traces.length > 1 ? (
              <span className="muted">{t("sims.otelEarlier", { list: state.traces.slice(0, -1).map((x) => `${duration(x)} ms`).join(", ") })}</span>
            ) : null}
          </p>
          <Waterfall trace={trace} selected={state.selected} onSelect={(spanId) => dispatch({ type: "select", spanId })} />
        </>
      ) : (
        <p className="muted">{t("sims.otelNoRequest")}</p>
      )}
    </div>
  );
}

const entry: SimulationEntry = { model: traceWaterfall, View: TraceWaterfallView, command: (a) => command(a as WaterfallAction) };
export default entry;
