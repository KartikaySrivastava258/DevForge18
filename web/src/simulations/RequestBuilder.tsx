import { useState } from "react";
import { BODIES, ENDPOINTS, requestBuilder, type Body, type BuilderAction, type BuilderState } from "../../../shared/simulations/postman/request-builder.ts";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: BuilderAction): string {
  const e = ENDPOINTS[a.request.endpoint]!;
  return `${e.method} ${e.path}${a.request.csrf ? " -H X-DevForge-CSRF:1" : ""}${a.request.cookie ? " -b cookies.txt" : ""}${a.request.body !== "none" ? ` (body: ${a.request.body})` : ""}`;
}

function RequestBuilderView({ state, dispatch }: ViewProps<BuilderState, BuilderAction>) {
  const { t, rich, contentLang } = useI18n();
  const [endpoint, setEndpoint] = useState(0);
  const [csrf, setCsrf] = useState(false);
  const [cookie, setCookie] = useState(false);
  const [body, setBody] = useState<Body>("none");
  const last = state.history.at(-1);
  return (
    <div className="req-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.postmanSessionCookie")}</dt>
          <dd>{state.session ? t("sims.postmanCookieHeld") : t("sims.postmanNone")}</dd>
        </div>
        <div>
          <dt>{t("sims.postmanBookmarks")}</dt>
          <dd>{state.bookmarks.join(", ") || t("sims.postmanNone")}</dd>
        </div>
      </dl>
      <div className="prom-sim__query">
        <Field label={t("sims.postmanRequest")}>
          {(id) => (
            <select id={id} value={endpoint} onChange={(e) => setEndpoint(Number(e.target.value))}>
              {ENDPOINTS.map((e, i) => (
                <option key={i} value={i}>
                  {e.method} {e.path}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t("sims.postmanBody")}>
          {(id) => (
            <select id={id} value={body} onChange={(e) => setBody(e.target.value as Body)}>
              {BODIES.map((b) => (
                <option key={b} value={b} lang={contentLang}>
                  {b}
                </option>
              ))}
            </select>
          )}
        </Field>
        <label className="n8n-sim__rule">
          <input type="checkbox" checked={csrf} onChange={(e) => setCsrf(e.target.checked)} /> {t("sims.postmanCsrfHeader")}
        </label>
        <label className="n8n-sim__rule">
          <input type="checkbox" checked={cookie} onChange={(e) => setCookie(e.target.checked)} /> {t("sims.postmanSendCookie")}
        </label>
        <button type="button" className="btn btn--small" onClick={() => dispatch({ type: "send", request: { endpoint, csrf, cookie, body } })}>
          {t("sims.postmanSend")}
        </button>
      </div>
      {last ? (
        <div className="req-sim__response" data-ok={last.response.status < 400 ? "true" : "false"}>
          <p>
            <strong>
              {ENDPOINTS[last.request.endpoint]!.method} {ENDPOINTS[last.request.endpoint]!.path} → {last.response.status}
            </strong>
          </p>
          <pre>{last.response.body}</pre>
          <p className="small" lang={contentLang}>{last.response.explain}</p>
        </div>
      ) : (
        <p className="small muted">{t("sims.postmanEmpty")}</p>
      )}
      {state.history.length > 1 ? (
        <ol className="ngx-sim__log" aria-label={t("sims.postmanEarlier")}>
          {state.history.slice(0, -1).slice(-6).map((h, i) => (
            <li key={i}>
              <code>
                {ENDPOINTS[h.request.endpoint]!.method} {ENDPOINTS[h.request.endpoint]!.path}
              </code>{" "}
              → {h.response.status}
            </li>
          ))}
        </ol>
      ) : null}
      <p className="small muted">
        {rich("sims.postmanPlayground", { link: (text) => <Link to="/tracks/postman/playground">{text}</Link> })}
      </p>
    </div>
  );
}

const entry: SimulationEntry = { model: requestBuilder, View: RequestBuilderView, command: (a) => command(a as BuilderAction) };
export default entry;
