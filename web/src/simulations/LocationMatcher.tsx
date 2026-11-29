import { useState } from "react";
import { byId, label, locationMatcher, match, outcome, PALETTE, PATH, type MatcherAction, type MatcherState } from "../../../shared/simulations/nginx/location-matcher.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: MatcherAction): string {
  switch (a.type) {
    case "add":
      return translate("sims.nginxCmdAdd", { location: label(byId(a.id)!) });
    case "remove":
      return translate("sims.nginxCmdRemove", { location: label(byId(a.id)!) });
    case "moveUp":
      return translate("sims.nginxCmdMoveUp", { location: label(byId(a.id)!) });
    case "request":
      return `curl http://localhost${a.path}`;
  }
}

function LocationMatcherView({ state, dispatch }: ViewProps<MatcherState, MatcherAction>) {
  const { t, contentLang } = useI18n();
  const [path, setPath] = useState("/api/docs/index.html");
  const [pick, setPick] = useState(PALETTE[0]!.id);
  const last = state.requests.at(-1);
  const preview = PATH.test(path) ? match(state.locations, path) : null;
  return (
    <div className="ngx-sim">
      <div className="mlflow-sim__layout">
        <div>
          <strong>server {"{"}</strong>{/* i18n-ignore: Nginx configuration syntax */}
          <ol className="layer-sim__file" aria-label={t("sims.nginxLocations")}>
            {state.locations.map((id, i) => {
              const l = byId(id)!;
              return (
                <li key={id} className="layer-sim__line" data-on={last?.location === id ? "true" : "false"} data-winner={last?.location === id ? "true" : "false"}>
                  <code>
                    {label(l)} → {l.target}
                  </code>
                  <span className="layer-sim__result">{last?.location === id ? t("sims.nginxAnswered") : ""}</span>
                  <span className="layer-sim__buttons">
                    <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.nginxMoveUp", { location: label(l) })} disabled={i === 0} onClick={() => dispatch({ type: "moveUp", id })}>
                      ↑
                    </button>
                    <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.nginxRemoveLocation", { location: label(l) })} onClick={() => dispatch({ type: "remove", id })}>
                      {t("sims.nginxRemove")}
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
          <strong>{"}"}</strong>
          <div className="prom-sim__query">
            <Field label={t("sims.nginxAddLocation")}>
              {(id) => (
                <select id={id} value={pick} onChange={(e) => setPick(e.target.value)}>
                  {PALETTE.filter((l) => !state.locations.includes(l.id)).map((l) => (
                    <option key={l.id} value={l.id}>
                      {label(l)} → {l.target}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "add", id: state.locations.includes(pick) ? (PALETTE.find((l) => !state.locations.includes(l.id))?.id ?? pick) : pick })}>
              {t("sims.nginxAdd")}
            </button>
          </div>
        </div>
        <div>
          <div className="prom-sim__query">
            <Field label={t("sims.nginxRequestPath")}>{(id) => <input id={id} value={path} onChange={(e) => setPath(e.target.value.trim())} />}</Field>
            <button type="button" className="btn btn--small" disabled={!PATH.test(path)} onClick={() => dispatch({ type: "request", path })}>
              {t("sims.nginxSendRequest")}
            </button>
          </div>
          {preview ? (
            <ol className="ngx-sim__steps" aria-label={t("sims.nginxHowChooses")}>
              {preview.steps.map((s) => (
                <li key={s} lang={contentLang}>{s}</li>
              ))}
            </ol>
          ) : (
            <p className="small rag-sim__bad">{t("sims.nginxPathHint")}</p>
          )}
          {state.requests.length ? (
            <ul className="ngx-sim__log">
              {state.requests.slice(-6).map((r, i) => (
                <li key={i}>
                  <code>{r.path}</code> → <span lang={contentLang}>{outcome(r)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: locationMatcher, View: LocationMatcherView, command: (a) => command(a as MatcherAction) };
export default entry;
