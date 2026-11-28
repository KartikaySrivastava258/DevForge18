import { useEffect, useMemo, useState } from "react";
import { ErrorState, Loading } from "../components/States.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { GlossaryTerm } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

/**
 * Every glossary term (content/glossary/*.yaml), filterable. Each definition restates a lesson, which is linked,
 * so the learner can always read the term in context.
 */
export function GlossaryPage() {
  useTitle("Glossary");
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
      <h1>Glossary</h1>
      <p className="lead">
        Short definitions of terms used in the lessons. Each one restates the lesson it comes from, so follow the link to see the term in
        context. In lessons, the first use of a term is a button that shows its definition.
      </p>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading ? (
        <Loading label="Loading the glossary" />
      ) : (
        <>
          <div className="field glossary__filter">
            <label htmlFor="glossary-filter">Filter terms</label>
            <input id="glossary-filter" type="search" value={filter} onChange={(e) => setFilter(e.target.value)} aria-describedby="glossary-count" />
          </div>
          <p id="glossary-count" className="muted" aria-live="polite">
            {shown.length === entries.length ? `${entries.length} terms` : `${shown.length} of ${entries.length} terms`}
          </p>
          <dl className="glossary">
            {shown.map((e) => (
              <div key={e.id} id={e.id} className="glossary__entry">
                <dt>
                  <dfn>{e.term}</dfn> <span className="tag">{e.trackTitle}</span>
                </dt>
                <dd>
                  {e.definition}
                  {e.aliases.length ? <span className="muted"> Also written: {e.aliases.join(", ")}.</span> : null}
                  {e.lesson ? (
                    <>
                      {" "}
                      <Link to={`/tracks/${e.lesson.track}/lessons/${e.lesson.id}`}>From the lesson “{e.lesson.title}”</Link>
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
