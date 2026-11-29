import { FILE_NAMES, layerCache, STEPS, type LayerAction, type LayerState } from "../../../shared/simulations/docker/layer-cache.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: LayerAction): string {
  switch (a.type) {
    case "toggle":
      return translate("sims.dockerCmdToggle", { step: STEPS[a.id].text });
    case "moveUp":
      return translate("sims.dockerCmdMoveUp", { step: STEPS[a.id].text });
    case "moveDown":
      return translate("sims.dockerCmdMoveDown", { step: STEPS[a.id].text });
    case "setIgnore":
      return a.on ? "echo secrets.env >> .dockerignore" : translate("sims.dockerCmdUnignore");
    case "edit":
      return translate("sims.dockerCmdEdit", { file: a.file === "src" ? "src/main.py" : "requirements.txt" });
    case "build":
      return "docker build -t app .";
  }
}

function LayerCacheView({ state, dispatch }: ViewProps<LayerState, LayerAction>) {
  const last = state.last;
  const result = new Map((last?.steps ?? []).map((x) => [x.id, x.cached]));
  const { t, contentLang } = useI18n();
  return (
    <div className="layer-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.dockerLastBuild")}</dt>
          <dd className={last ? (last.ok ? "rag-sim__ok" : "rag-sim__bad") : undefined}>{last ? (last.ok ? t("sims.dockerSeconds", { n: last.seconds }) : t("sims.dockerFailed")) : "—"}</dd>
        </div>
        <div>
          <dt>{t("sims.dockerImageSize")}</dt>
          <dd>{last?.ok ? `${last.sizeMb} MB` : "—" /* i18n-ignore: a value and its unit */}</dd>
        </div>
        <div>
          <dt>{t("sims.dockerFilesInImage")}</dt>
          <dd className={last?.files.includes("secrets.env") ? "rag-sim__bad" : undefined}>{last?.ok ? last.files.join(", ") : "—"}</dd>
        </div>
        <div>
          <dt>{t("sims.dockerEditedSince")}</dt>
          <dd>{state.pending.length ? state.pending.map((f) => FILE_NAMES[f]).join(", ") : t("sims.dockerNothing")}</dd>
        </div>
      </dl>

      <ol className="layer-sim__file" aria-label="Dockerfile" /* i18n-ignore: a file name */>
        {state.lines.map((l, i) => (
          <li key={l.id} className="layer-sim__line" data-on={l.on ? "true" : "false"}>
            <code>{STEPS[l.id].text}</code>
            <span className="layer-sim__result">{l.on && result.has(l.id) ? (result.get(l.id) ? t("sims.dockerReused") : t("sims.dockerRebuilt")) : ""}</span>
            <span className="layer-sim__buttons">
              <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.dockerMoveUpLabel", { step: STEPS[l.id].text })} disabled={i === 0} onClick={() => dispatch({ type: "moveUp", id: l.id })}>
                ↑
              </button>
              <button type="button" className="btn btn--small btn--ghost" aria-label={t("sims.dockerMoveDownLabel", { step: STEPS[l.id].text })} disabled={i === state.lines.length - 1} onClick={() => dispatch({ type: "moveDown", id: l.id })}>
                ↓
              </button>
              {l.id === "from" ? null : (
                <button type="button" className="btn btn--small btn--ghost" aria-label={l.on ? t("sims.dockerRemoveLabel", { step: STEPS[l.id].text }) : t("sims.dockerAddLabel", { step: STEPS[l.id].text })} onClick={() => dispatch({ type: "toggle", id: l.id })}>
                  {l.on ? t("sims.dockerRemove") : t("sims.dockerAdd")}
                </button>
              )}
            </span>
          </li>
        ))}
      </ol>
      {last && !last.ok ? <p className="rag-sim__bad small" lang={contentLang}>{last.error}</p> : null}

      <div className="prom-sim__query">
        <label className="n8n-sim__rule">
          <input type="checkbox" checked={state.ignoreSecrets} onChange={(e) => dispatch({ type: "setIgnore", on: e.target.checked })} /> {t("sims.dockerIgnoreSecrets")}
        </label>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "edit", file: "src" })}>
          {t("sims.dockerEditSource")}
        </button>
        <button type="button" className="btn btn--small btn--ghost" onClick={() => dispatch({ type: "edit", file: "deps" })}>
          {t("sims.dockerEditDeps")}
        </button>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "build" })}>
          {t("sims.dockerBuild")}
        </button>
      </div>
    </div>
  );
}

const entry: SimulationEntry = { model: layerCache, View: LayerCacheView, command: (a) => command(a as LayerAction) };
export default entry;
