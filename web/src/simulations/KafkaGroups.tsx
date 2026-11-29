import { useState } from "react";
import { assignment, consumerGroups, KEYS, lagOf, totalLag, type KafkaAction, type KafkaState, type Key } from "../../../shared/simulations/kafka/consumer-groups.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

const SHOWN = 12; // most recent events drawn per partition

function command(a: KafkaAction): string {
  switch (a.type) {
    case "tick":
      return translate("sims.kafkaTickCommand", { count: a.count ?? 1 });
    case "addConsumer":
      return translate("sims.kafkaAddConsumerCommand");
    case "crashConsumer":
      return translate("sims.kafkaCrashCommand", { name: a.name });
    case "burst":
      return translate("sims.kafkaBurstCommand", { n: a.count, key: a.key });
    case "addPartitions":
      return `kafka-topics.sh --alter --partitions (+${a.count})`;
    case "resetOffsets":
      return "kafka-consumer-groups.sh --reset-offsets --to-earliest --execute";
  }
}

function KafkaGroupsView({ state, dispatch }: ViewProps<KafkaState, KafkaAction>) {
  const [key, setKey] = useState<Key>("zoya");
  const owners = new Map<number, string>();
  const groups = assignment(state);
  for (const [name, parts] of groups) for (const p of parts) owners.set(p, name);
  const { t } = useI18n();

  return (
    <div className="kafka-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.kafkaTick")}</dt>
          <dd>{state.tick}</dd>
        </div>
        <div>
          <dt>{t("sims.kafkaArriving")}</dt>
          <dd>{t("sims.kafkaEvents", { n: state.incoming.length })}</dd>
        </div>
        <div>
          <dt>{t("sims.kafkaEachMember")}</dt>
          <dd>{t("sims.kafkaCapacity", { n: state.capacity })}</dd>
        </div>
        <div>
          <dt>{t("sims.kafkaTotalLag")}</dt>
          <dd>{totalLag(state)}</dd>
        </div>
      </dl>

      <ol className="kafka-sim__partitions" aria-label={t("sims.kafkaPartitions")}>
        {state.partitions.map((log, p) => {
          const start = Math.max(0, log.length - SHOWN);
          return (
            <li key={p} className="kafka-sim__partition">
              <div className="kafka-sim__meta">
                {/* i18n-ignore-next-line: partition name */}
                <strong>P{p}</strong>
                <span>{owners.get(p) ?? t("sims.kafkaNoReader")}</span>
                <span className={lagOf(state, p) > 0 ? "kafka-sim__lag kafka-sim__lag--behind" : "kafka-sim__lag"}>{t("sims.kafkaLag", { n: String(lagOf(state, p)) })}</span>
              </div>
              <ol className="kafka-sim__log" aria-label={t("sims.kafkaPartition", { p: String(p), n: String(log.length), offset: String(state.committed[p]), lag: String(lagOf(state, p)) })}>
                {start > 0 ? <li className="kafka-sim__more">{t("sims.kafkaEarlier", { n: String(start) })}</li> : null}
                {log.slice(start).map((e, i) => {
                  const offset = start + i;
                  const read = offset < (state.committed[p] ?? 0);
                  return (
                    <li key={e.seq} className="kafka-sim__event" data-read={read ? "true" : "false"} title={t(read ? "sims.kafkaEventRead" : "sims.kafkaEventUnread", { offset: String(offset), key: e.key })}>
                      {e.key}
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ol>
      <p className="small muted">{t("sims.kafkaLegend")}</p>

      <div className="kafka-sim__members">
        <strong>{t("sims.kafkaMembers")}</strong>
        {state.members.length ? (
          <ul>
            {[...groups].map(([name, parts]) => (
              <li key={name}>
                <span>
                  {name}: {parts.length ? parts.map((p) => `P${p}`).join(", ") : t("sims.kafkaIdle")}
                </span>
                <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "crashConsumer", name })}>
                  {t("sims.kafkaCrash", { name })}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">{t("sims.kafkaNoMembers")}</p>
        )}
      </div>

      <div className="prom-sim__query">
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "addConsumer" })}>
          {t("sims.kafkaAddConsumer")}
        </button>
        <Field label={t("sims.kafkaBurstKey")}>
          {(id) => (
            <select id={id} value={key} onChange={(e) => setKey(e.target.value as Key)}>
              {KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          )}
        </Field>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "burst", key, count: 10 })}>
          {t("sims.kafkaSendEvents")}
        </button>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "addPartitions", count: 1 })}>
          {t("sims.kafkaAddPartition")}
        </button>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "resetOffsets" })}>
          {t("sims.kafkaResetOffsets")}
        </button>
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: consumerGroups, View: KafkaGroupsView, command: (a) => command(a as KafkaAction) };
export default entry;
