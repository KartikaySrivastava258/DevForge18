import { useState } from "react";
import { plan, planDiff, SIZES, summary, SYMBOL, type PlanAction, type PlanState, type Size } from "../../../shared/simulations/terraform/plan-diff.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: PlanAction): string {
  switch (a.type) {
    case "rename":
      return translate("sims.tfCmdEdit", { change: `resource "server" "${a.from.split(".")[1]}" → "${a.to.split(".")[1]}"` });
    case "setSize":
      return translate("sims.tfCmdEdit", { change: `${a.address} size = "${a.size}"` });
    case "setName":
      return translate("sims.tfCmdEdit", { change: `${a.address} name = "${a.name}"` });
    case "addMoved":
      return `moved { from = ${a.from}  to = ${a.to} }`;
    case "removeMoved":
      return translate("sims.tfCmdRemoveMoved", { from: a.from });
    case "outsideResize":
      return translate("sims.tfCmdOutsideResize", { address: a.address });
    case "outsideDelete":
      return translate("sims.tfCmdOutsideDelete", { address: a.address });
    case "apply":
      return "terraform apply";
  }
}

function PlanDiffView({ state, dispatch }: ViewProps<PlanState, PlanAction>) {
  const { t, contentLang } = useI18n();
  const changes = plan(state);
  const n = summary(changes);
  const [renameFrom, setRenameFrom] = useState("");
  const [renameTo, setRenameTo] = useState("server.frontend");
  // The moved block records the last rename (old address → new), which is what Terraform needs.
  const [lastRename, setLastRename] = useState<{ from: string; to: string } | null>(null);
  const pending = lastRename && state.config.some((c) => c.address === lastRename.to) && !state.moved.some((m) => m.from === lastRename.from) ? lastRename : null;
  const from = state.config.some((c) => c.address === renameFrom) ? renameFrom : (state.config[0]?.address ?? "");
  return (
    <div className="tfplan-sim">
      <div className="tfplan-sim__panels">
        <section className="tfplan-sim__panel" aria-label={t("sims.tfConfiguration")}>
          <h4>{t("sims.tfConfigurationFile")}</h4>
          <ul>
            {state.config.map((c) => (
              <li key={c.address}>
                <code>{c.address}</code>
                <Field label={t("sims.tfNameOf", { address: c.address })}>
                  {(id) => (
                    <input
                      id={id}
                      key={c.name}
                      defaultValue={c.name}
                      size={12}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== c.name) dispatch({ type: "setName", address: c.address, name: v });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                      }}
                    />
                  )}
                </Field>
                <Field label={t("sims.tfSizeOf", { address: c.address })}>
                  {(id) => (
                    <select id={id} value={c.size} onChange={(e) => dispatch({ type: "setSize", address: c.address, size: e.target.value as Size })}>
                      {SIZES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </li>
            ))}
          </ul>
          {state.moved.map((m) => (
            <p key={m.from} className="small">
              <code>
                {/* i18n-ignore-next-line: Terraform HCL block keyword */}
                moved {"{"} {m.from} → {m.to} {"}"}
              </code>{" "}
              <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.tfRemoveMovedFrom", { from: m.from })} onClick={() => dispatch({ type: "removeMoved", from: m.from })}>
                {t("sims.tfRemove")}
              </button>
            </p>
          ))}
        </section>
        <section className="tfplan-sim__panel" aria-label={t("sims.tfState")}>
          <h4>{t("sims.tfState")}</h4>
          <ul>
            {state.state.map((x) => (
              <li key={x.address}>
                <code>{x.address}</code>
                <span className="airflow-sim__detail">
                  {x.id} · {x.name} · {x.size}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="tfplan-sim__panel" aria-label={t("sims.tfRealWorld")}>
          <h4>{t("sims.tfRealWorld")}</h4>
          <ul>
            {state.state.map((x) => {
              const r = state.real[x.id];
              return (
                <li key={x.id}>
                  <code>{x.id}</code>
                  <span className="airflow-sim__detail">{/* i18n-ignore: resource name and size values */ r ? `${r.name} · ${r.size}` : t("sims.tfGone")}</span>
                  {r ? (
                    <span className="layer-sim__buttons">
                      <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.tfResizeIdByHand", { id: x.id })} onClick={() => dispatch({ type: "outsideResize", address: x.address, size: r.size === "large" ? "small" : "large" })}>
                        {t("sims.tfResizeByHand")}
                      </button>
                      <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.tfDeleteIdByHand", { id: x.id })} onClick={() => dispatch({ type: "outsideDelete", address: x.address })}>
                        {t("sims.tfDeleteByHand")}
                      </button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="prom-sim__query">
        <Field label={t("sims.tfRenameAddress")}>
          {(id) => (
            <select id={id} value={from} onChange={(e) => setRenameFrom(e.target.value)}>
              {state.config.map((c) => (
                <option key={c.address} value={c.address}>
                  {c.address}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t("sims.tfNewAddress")}>
          {(id) => <input id={id} value={renameTo} onChange={(e) => setRenameTo(e.target.value.trim())} />}
        </Field>
        <button
          type="button"
          className="btn btn--small btn--ghost"
          onClick={() => {
            if (!state.config.some((c) => c.address === renameTo)) setLastRename({ from, to: renameTo });
            dispatch({ type: "rename", from, to: renameTo });
          }}
        >
          {t("sims.tfRename")}
        </button>
        <button type="button" className="btn btn--small btn--ghost" disabled={!pending} onClick={() => pending && dispatch({ type: "addMoved", from: pending.from, to: pending.to })}>
          {pending ? t("sims.tfAddMoved", { from: pending.from, to: pending.to }) : t("sims.tfAddMovedRenameFirst")}
        </button>
      </div>

      <div className="tfplan-sim__plan">
        <strong lang={contentLang}>
          {/* i18n-ignore-next-line: Terraform's own plan summary, as the tool prints it */}
          terraform plan — Plan: {n.add} to add, {n.change} to change, {n.destroy} to destroy.
        </strong>
        {changes.length ? (
          <ul>
            {changes.map((c, i) => (
              <li key={i} data-action={c.action}>
                <code>{SYMBOL[c.action]}</code> {c.address} <span className="muted" lang={contentLang}>{c.detail}</span>
              </li>
            ))}
          </ul>
        ) : (
          // i18n-ignore-next-line: Terraform's own output for an empty plan, as the tool prints it
          <p className="small muted" lang={contentLang}>No changes. Your infrastructure matches the configuration.</p>
        )}
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "apply" })}>
          {/* i18n-ignore-next-line: command */}
          terraform apply
        </button>
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: planDiff, View: PlanDiffView, command: (a) => command(a as PlanAction) };
export default entry;
