/**
 * The Postman track's live request playground (REMAINING_WORK.md §5.13): real requests from this page to this
 * DevForge server, as the signed-in learner. The allowlist, validation, client-side limit and explanations live
 * in shared/simulations/postman/playground.ts (unit-tested, and checked against the router in
 * server/test/postman-playground.test.ts). Same origin only, so the strict CSP (connect-src 'self') is unchanged.
 */
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Crumbs } from "../components/Crumbs.tsx";
import { useAuth } from "../lib/auth.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";
import { useTitle } from "../lib/useApi.ts";
import {
  ALLOWED,
  ClientRateLimit,
  EXAMPLES,
  explain,
  METHODS,
  prettyBody,
  SHOWN_RESPONSE_HEADERS,
  STATUS_TEXT,
  validateRequest,
  type Explanation,
  type HeaderRow,
  type Method,
  type PlaygroundRequest,
} from "../../../shared/simulations/postman/playground.ts";

const DEFAULT_HEADERS: HeaderRow[] = [
  { name: "X-DevForge-CSRF", value: "1" },
  { name: "Content-Type", value: "application/json" },
];

/**
 * What the last send did, kept as data so the page shows it in the language chosen when it is shown. A blocked
 * request's reason comes from playground.ts (English content), or is null when the path left this server.
 */
type Result =
  | { kind: "blocked"; field: "path" | "headers" | "body" | "method"; reason: string | null }
  | { kind: "limited"; retryAfterSeconds: number }
  | { kind: "network"; timedOut: boolean }
  | {
      kind: "response";
      request: string;
      status: number;
      ms: number;
      headers: [string, string][];
      body: ReturnType<typeof prettyBody>;
      explanation: Explanation;
    };

export function PlaygroundPage() {
  const { t, rich, contentLang } = useI18n();
  useTitle(t("playground.pageTitle"));
  const { user } = useAuth();
  const [method, setMethod] = useState<Method>("GET");
  const [path, setPath] = useState("/api/health");
  const [headers, setHeaders] = useState<HeaderRow[]>(DEFAULT_HEADERS);
  const [body, setBody] = useState("");
  const [cookie, setCookie] = useState(true);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const limiter = useRef(new ClientRateLimit());
  const [remaining, setRemaining] = useState(limiter.current.limit);
  const nextRowId = useRef(DEFAULT_HEADERS.length);
  const [rowIds, setRowIds] = useState<number[]>(DEFAULT_HEADERS.map((_, i) => i));

  const blockedField = result?.kind === "blocked" ? result.field : null;
  const reasonText = (reason: string | null): ReactNode => (reason === null ? t("playground.offOrigin") : <span lang={contentLang}>{reason}</span>);
  const fieldError = (field: string): ReactNode => (result?.kind === "blocked" && result.field === field ? reasonText(result.reason) : null);
  const summary = (r: Result): ReactNode => {
    switch (r.kind) {
      case "blocked":
        return rich("playground.notSent", { reason: reasonText(r.reason) });
      case "limited":
        return t("playground.limited", { seconds: r.retryAfterSeconds });
      case "network":
        return t(r.timedOut ? "playground.timedOut" : "playground.networkFailed");
      case "response":
        return `${r.request} → ${r.status}${STATUS_TEXT[r.status] ? ` ${STATUS_TEXT[r.status]}` : ""}`;
    }
  };

  const setRows = (rows: HeaderRow[], ids: number[]) => {
    setHeaders(rows);
    setRowIds(ids);
  };
  const addHeader = () => setRows([...headers, { name: "", value: "" }], [...rowIds, nextRowId.current++]);
  const removeHeader = (i: number) => setRows(headers.filter((_, n) => n !== i), rowIds.filter((_, n) => n !== i));
  const editHeader = (i: number, patch: Partial<HeaderRow>) => setHeaders(headers.map((h, n) => (n === i ? { ...h, ...patch } : h)));

  const applyExample = (request: PlaygroundRequest) => {
    setMethod(request.method);
    setPath(request.path);
    const rows = request.headers.length ? request.headers : DEFAULT_HEADERS;
    setRows(
      rows.map((h) => ({ ...h })),
      rows.map(() => nextRowId.current++),
    );
    setBody(request.body);
    setResult(null);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const request: PlaygroundRequest = { method, path, headers, body: method === "GET" ? "" : body };
    const v = validateRequest(request);
    if (!v.ok) {
      setResult({ kind: "blocked", field: v.field, reason: v.reason });
      return;
    }
    // Defence in depth: the validated path is resolved against this page's origin and must stay on it.
    const url = new URL(path.trim(), window.location.origin);
    if (url.origin !== window.location.origin || url.pathname !== v.pathname) {
      setResult({ kind: "blocked", field: "path", reason: null });
      return;
    }
    const slot = limiter.current.take(Date.now());
    setRemaining(slot.remaining);
    if (!slot.allowed) {
      setResult({ kind: "limited", retryAfterSeconds: slot.retryAfterSeconds });
      return;
    }
    setBusy(true);
    const started = performance.now();
    try {
      const res = await fetch(`${url.pathname}${url.search}`, {
        method,
        headers: v.headers,
        credentials: cookie ? "same-origin" : "omit",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
        ...(request.body !== "" ? { body: request.body } : {}),
      });
      const text = await res.text();
      const ms = Math.round(performance.now() - started);
      let code: string | undefined;
      try {
        const parsed = JSON.parse(text) as { error?: { code?: unknown } } | null;
        code = typeof parsed?.error?.code === "string" ? parsed.error.code : undefined;
      } catch {
        code = undefined;
      }
      setResult({
        kind: "response",
        request: `${method} ${url.pathname}${url.search}`,
        status: res.status,
        ms,
        headers: SHOWN_RESPONSE_HEADERS.flatMap((name) => {
          const value = res.headers.get(name);
          return value === null ? [] : [[name, value] as [string, string]];
        }),
        body: prettyBody(text),
        explanation: explain(res.status, code),
      });
    } catch (err) {
      const timedOut = err instanceof DOMException && err.name === "TimeoutError";
      setResult({ kind: "network", timedOut });
    } finally {
      setBusy(false);
    }
  };

  const strong = (chunks: ReactNode) => <strong>{chunks}</strong>;
  const describedBy = (field: string, hint?: string) => [hint, fieldError(field) ? `pg-${field}-error` : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="page playground">
      <Crumbs items={[{ label: t("common.navTracks"), to: "/tracks" }, { label: "Postman", to: "/tracks/postman" }, { label: t("playground.title") }]} />
      <header className="sim-page__head">
        <h1>{t("playground.title")}</h1>
        <p className="lede">{t("playground.lede")}</p>
      </header>

      <div className="notice notice--warn playground__label" role="note">
        <p>
          <strong>{t("playground.warning")}</strong>{" "}
          {user
            ? t("playground.signedIn", { name: user.displayName })
            : user === null
              ? t("playground.signedOut")
              : t("playground.checkingSignIn")}{" "}
          {rich("playground.notModelled", { link: (chunks) => <Link to="/tracks/postman/simulations/postman-request-builder">{chunks}</Link> })}
        </p>
      </div>

      <div className="playground__layout">
        <form className="playground__form" onSubmit={send} noValidate aria-labelledby="pg-request-h">
          <h2 id="pg-request-h">{t("playground.request")}</h2>
          <div className="playground__line">
            <div className="field">
              <label htmlFor="pg-method">{t("playground.method")}</label>
              <select id="pg-method" className="select" value={method} onChange={(e) => setMethod(e.target.value as Method)} aria-invalid={blockedField === "method" || undefined} aria-describedby={describedBy("method")}>
                {METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="field playground__path">
              <label htmlFor="pg-path">{t("playground.path")}</label>
              <input
                id="pg-path"
                className="input"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={blockedField === "path" || undefined}
                aria-describedby={describedBy("path", "pg-path-hint")}
              />
              <span id="pg-path-hint" className="field__hint">
                {t("playground.pathHint")}
              </span>
            </div>
          </div>
          {fieldError("method") ? (
            <p id="pg-method-error" className="field__error">
              {fieldError("method")}
            </p>
          ) : null}
          {fieldError("path") ? (
            <p id="pg-path-error" className="field__error">
              {fieldError("path")}
            </p>
          ) : null}

          <fieldset className="playground__headers" aria-describedby={describedBy("headers", "pg-headers-hint")}>
            <legend>{t("playground.headers")}</legend>
            <p id="pg-headers-hint" className="field__hint">
              {rich("playground.headersHint", { header: <code>{"X-DevForge-CSRF: 1"}</code> })}{/* i18n-ignore: an HTTP header, sent exactly as written */}
            </p>
            {headers.length ? (
              <ul className="playground__rows">
                {headers.map((h, i) => (
                  <li key={rowIds[i]} className="playground__row">
                    <input className="input" aria-label={t("playground.headerName", { n: i + 1 })} value={h.name} placeholder={t("playground.namePlaceholder")} spellCheck={false} autoComplete="off" onChange={(e) => editHeader(i, { name: e.target.value })} />
                    <input className="input" aria-label={t("playground.headerValue", { n: i + 1 })} value={h.value} placeholder={t("playground.valuePlaceholder")} spellCheck={false} autoComplete="off" onChange={(e) => editHeader(i, { value: e.target.value })} />
                    <button type="button" className="btn btn--small btn--ghost" aria-label={t("playground.removeHeader", { name: h.name || i + 1 })} onClick={() => removeHeader(i)}>
                      {t("playground.remove")}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">{t("playground.noHeaders")}</p>
            )}
            <button type="button" className="btn btn--small" onClick={addHeader}>
              {t("playground.addHeader")}
            </button>
            {fieldError("headers") ? (
              <p id="pg-headers-error" className="field__error">
                {fieldError("headers")}
              </p>
            ) : null}
          </fieldset>

          <div className="field">
            <label htmlFor="pg-body">{t("playground.body")}</label>
            <textarea
              id="pg-body"
              className="input textarea playground__body"
              rows={5}
              value={method === "GET" ? "" : body}
              disabled={method === "GET"}
              spellCheck={false}
              onChange={(e) => setBody(e.target.value)}
              aria-invalid={blockedField === "body" || undefined}
              aria-describedby={describedBy("body", "pg-body-hint")}
            />
            <span id="pg-body-hint" className="field__hint">
              {method === "GET" ? t("playground.bodyHintGet") : t("playground.bodyHint")}
            </span>
            {fieldError("body") ? (
              <p id="pg-body-error" className="field__error">
                {fieldError("body")}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="checkbox">
              <input type="checkbox" checked={cookie} onChange={(e) => setCookie(e.target.checked)} aria-describedby="pg-cookie-hint" /> {t("playground.sendCookie")}
            </label>
            <span id="pg-cookie-hint" className="field__hint">
              {t("playground.cookieHint")}
            </span>
          </div>

          <div className="playground__send">
            <button type="submit" className="btn btn--primary" disabled={busy}>
              {busy ? t("playground.sending") : t("playground.send")}
            </button>
            <span className="small muted" id="pg-remaining">
              {t("playground.remaining", { remaining, limit: limiter.current.limit })}
            </span>
          </div>

          <h3 className="playground__examples-h">{t("playground.examples")}</h3>
          <ul className="playground__examples">
            {EXAMPLES.map((ex) => (
              <li key={ex.label}>
                <button type="button" className="btn btn--small" lang={contentLang} onClick={() => applyExample(ex.request)}>
                  {ex.label}
                </button>
              </li>
            ))}
          </ul>
        </form>

        <section className="playground__result" aria-labelledby="pg-response-h">
          <h2 id="pg-response-h">{t("playground.response")}</h2>
          {/* The live region holds only the short summary and the explanation; the headers and body follow it. */}
          <div role="status" className="playground__status">
            {result ? (
              <>
                <p className="playground__summary" data-ok={result.kind === "response" ? String(result.status < 400) : "false"}>
                  <strong>{summary(result)}</strong>
                  {result.kind === "response" ? <span className="small muted"> · {result.ms} ms</span> : null}{/* i18n-ignore: a unit symbol */}
                </p>
                {result.kind === "response" && result.status >= 400 ? (
                  <div className="notice notice--danger playground__explain">
                    <p>
                      <strong>{rich("playground.whatWentWrong", { title: <span lang={contentLang}>{result.explanation.title}</span> })}</strong>{" "}
                      <span lang={contentLang}>{result.explanation.text}</span>
                    </p>
                  </div>
                ) : null}
                {result.kind === "response" && result.status < 400 ? <p className="small" lang={contentLang}>{result.explanation.text}</p> : null}
              </>
            ) : (
              <p className="small muted">{t("playground.idle")}</p>
            )}
          </div>
          {result?.kind === "response" ? (
            <>
              <h3>{t("playground.headers")}</h3>
              {result.headers.length ? (
                <dl className="playground__resp-headers">
                  {result.headers.map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="small muted">{t("playground.noShownHeaders")}</p>
              )}
              <h3>{t("playground.body")}</h3>
              {result.body.length ? (
                <pre className="playground__resp-body" tabIndex={0} role="region" aria-label={t("playground.responseBody")}>
                  <code>{result.body.text}</code>
                </pre>
              ) : (
                <p className="small muted">{t("playground.noBody")}</p>
              )}
              {result.body.truncated ? <p className="small muted">{t("playground.truncated", { shown: 20_000, length: result.body.length })}</p> : null}
            </>
          ) : null}
        </section>
      </div>

      <section className="section" aria-labelledby="pg-limits-h" style={{ maxWidth: "var(--measure)" }}>
        <h2 id="pg-limits-h">{t("playground.limitsHeading")}</h2>
        <ul>
          <li>{rich("playground.limitOrigin", { strong, api: <code>/api/</code> })}</li>{/* i18n-ignore: a path */}
          <li>{rich("playground.limitEndpoints", { strong })}</li>
          <li>
            {rich("playground.limitRate", { strong, limit: limiter.current.limit, status: <code>{"429 Too Many Requests"}</code>, header: <code>Retry-After</code> })}{/* i18n-ignore: HTTP status line and header name */}
          </li>
        </ul>
        <details className="playground__allowed">
          <summary>{t("playground.allowedSummary", { count: ALLOWED.length })}</summary>
          <ul>
            {ALLOWED.map((e) => (
              <li key={`${e.method} ${e.pattern}`}>
                <code>
                  {e.method} {e.pattern}
                </code>
                {e.kind === "write" ? t("playground.endpointWrite") : e.kind === "unrouted" ? t("playground.endpointUnrouted") : e.personal ? t("playground.endpointPersonal") : ""}
              </li>
            ))}
          </ul>
          <p className="small muted">
            {rich("playground.pathParams", {
              slug: <code>{":slug"}</code>, // i18n-ignore: path parameters and example path parts
              id: <code>{":id"}</code>, // i18n-ignore: path parameters and example path parts
              type: <code>{":type"}</code>, // i18n-ignore: path parameters and example path parts
              example1: <code>{"postman"}</code>, // i18n-ignore: path parameters and example path parts
              example2: <code>{"postman-http-basics"}</code>, // i18n-ignore: path parameters and example path parts
            })}
          </p>
        </details>
        <p>
          {rich("playground.newToHttp", {
            lesson: (
              <Link to="/tracks/postman/lessons/postman-http-basics" lang={contentLang}>
                {"HTTP requests and responses"}{/* i18n-ignore: the lesson's own title (content, which stays in English) */}
              </Link>
            ),
          })}
        </p>
      </section>
    </div>
  );
}
