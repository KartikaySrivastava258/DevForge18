import { useEffect, useMemo, useState } from "react";
import { ErrorState, Loading } from "../components/States.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { GlossaryTerm } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

/**
 * Every glossary term (content/glossary/*.yaml), filterable. Each definition restates a lesson, which is linked,
 * so the learner can always read the term in context.
 */
export function GlossaryPage() {
  const { t, rich, contentLang } = useI18n();
  useTitle(t("glossary.title"));
  const { hash } = useLocation();
  const { data, error, loading, reload } = useApi<{ entries: GlossaryTerm[] }>("/api/glossary");
  const [filter, setFilter] = useState("");
  const entries = data?.entries ?? [];
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => [e.term, ...e.aliases, e.definition, e.trackTitle].some((s) => s.toLowerCase().includes(q)));
  }, [entries, filter]);

  // Links from a lesson's term popup land on #<term-id>: scroll to it once the list is there.
  useEffect(() => {
    if (hash && entries.length) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [hash, entries.length]);

  return (
    <div className="page page--narrow">
      <h1>{t("glossary.title")}</h1>
      <p className="lead">{t("glossary.lead")}</p>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading ? (
        <Loading label={t("glossary.loading")} />
      ) : (
        <>
          <div className="field glossary__filter">
            <label htmlFor="glossary-filter">{t("glossary.filter")}</label>
            <input id="glossary-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} aria-describedby="glossary-count" />
          </div>
          <p id="glossary-count" className="muted" aria-live="polite">
            {shown.length === entries.length
              ? t("glossary.count", { count: entries.length })
              : t("glossary.countFiltered", { shown: shown.length, total: entries.length })}
          </p>
          <dl className="glossary">
            {shown.map((e) => (
              <div key={e.id} id={e.id} className="glossary__entry">
                <dt lang={contentLang}>
                  <dfn>{e.term}</dfn> <span className="tag">{e.trackTitle}</span>
                </dt>
                <dd>
                  <span lang={contentLang}>{e.definition}</span>
                  {e.aliases.length ? (
                    <span className="muted"> {rich("glossary.alsoWritten", { aliases: <span lang={contentLang}>{e.aliases.join(", ")}</span> })}</span>
                  ) : null}
                  {e.lesson ? (
                    <>
                      {" "}
                      <Link to={`/tracks/${e.lesson.track}/lessons/${e.lesson.id}`}>{t("glossary.fromLesson", { title: e.lesson.title })}</Link>
                    </>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}
