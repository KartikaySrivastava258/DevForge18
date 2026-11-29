import { HeaderSearch } from "../components/Layout.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { SearchResult } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

const TYPE_LABEL = {
  track: "search.typeTrack",
  path: "search.typePath",
  lesson: "search.typeLesson",
  topic: "search.typeTopic",
} as const satisfies Record<SearchResult["type"], string>;

export function SearchPage() {
  const { t, rich, contentLang } = useI18n();
  const { search } = useLocation();
  const q = (search.get("q") ?? "").trim();
  useTitle(q ? t("search.titleQuery", { query: q }) : t("search.title"));
  const { data, error, loading, reload } = useApi<{ results: SearchResult[] }>(q ? `/api/search?q=${encodeURIComponent(q)}&limit=30` : null);

  return (
    <div className="page page--narrow">
      <h1>{t("search.title")}</h1>
      <HeaderSearch large autoFocus={!q} initial={q} />
      <div style={{ marginTop: "var(--space-5)" }} aria-live="polite">
        {!q ? (
          <p className="muted">{t("search.intro")}</p>
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading ? (
          <Loading label={t("search.loading")} />
        ) : data && data.results.length === 0 ? (
          <div className="state">
            <h2>{t("search.noResults", { query: q })}</h2>
            <p>{rich("search.noResultsHint", { tracks: (text) => <Link to="/tracks">{text}</Link> })}</p>
          </div>
        ) : data ? (
          <>
            <p className="small faint">{t("search.resultCount", { count: data.results.length, query: q })}</p>
            <ul className="results">
              {data.results.map((r) => (
                <li key={`${r.type}:${r.id}`}>
                  <Link to={r.url} lang={contentLang}>
                    {r.title}
                  </Link>
                  <small>
                    {t(TYPE_LABEL[r.type])}, <span lang={contentLang}>{r.context}</span>
                  </small>
                  <p lang={contentLang}>{r.snippet}</p>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </div>
  );
}
