import { useMemo } from "react";
import { LuSearch } from "react-icons/lu";
import { ErrorState, Loading } from "../components/States.tsx";
import { LevelTag } from "../components/Tags.tsx";
import { TrackIcon } from "../components/TrackIcon.tsx";
import { hours, statusLabel } from "../lib/format.ts";
import { useI18n } from "../lib/i18n.tsx";
import { Link, navigate, useLocation } from "../lib/router.tsx";
import type { TrackSummary, TracksResponse } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

function matches(t: TrackSummary, q: string): boolean {
  if (!q) return true;
  const hay = `${t.shortTitle} ${t.title} ${t.products.join(" ")} ${t.mentalModel} ${t.outcome}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

export function TracksPage() {
  const { t, contentLang } = useI18n();
  useTitle(t("tracks.title"));
  const { search } = useLocation();
  const q = search.get("q") ?? "";
  const level = search.get("level") ?? "";
  const category = search.get("category") ?? "";
  const { data, error, loading, reload } = useApi<TracksResponse>("/api/tracks", { cache: true });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(search);
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    navigate(`/tracks${qs ? `?${qs}` : ""}`, { replace: true });
  };

  const filtered = useMemo(
    () =>
      (data?.tracks ?? []).filter((tr) => matches(tr, q) && (!level || tr.entryLevel === level) && (!category || tr.category === category)),
    [data, q, level, category],
  );

  return (
    <div className="page">
      <h1>{t("tracks.title")}</h1>
      <p className="lede">{t("tracks.lede")}</p>
      <p>
        <Link to="/graph">{t("tracks.linkGraph")}</Link> · <Link to="/architecture">{t("tracks.linkArchitectures")}</Link> ·{" "}
        <Link to="/capstones">{t("tracks.linkCapstones")}</Link>
      </p>

      <div className="filters" role="group" aria-label={t("tracks.filterGroup")}>
        <div className="search-input">
          <LuSearch aria-hidden="true" />
          <label className="sr-only" htmlFor="track-filter">
            {t("tracks.filterLabel")}
          </label>
          <input id="track-filter" className="input" type="search" placeholder={t("tracks.filterPlaceholder")} value={q} onChange={(e) => update("q", e.target.value)} />
        </div>
        <label className="sr-only" htmlFor="level-filter">
          {t("tracks.levelLabel")}
        </label>
        <select id="level-filter" className="select" value={level} onChange={(e) => update("level", e.target.value)}>
          <option value="">{t("tracks.anyLevel")}</option>
          <option value="beginner">{t("tracks.startsBeginner")}</option>
          <option value="intermediate">{t("tracks.startsIntermediate")}</option>
        </select>
        <label className="sr-only" htmlFor="category-filter">
          {t("tracks.categoryLabel")}
        </label>
        <select id="category-filter" className="select" value={category} onChange={(e) => update("category", e.target.value)}>
          <option value="">{t("tracks.allCategories")}</option>
          {data?.categories.map((c) => (
            <option key={c.id} value={c.id} lang={contentLang}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {loading ? <Loading label={t("tracks.loading")} /> : null}
      {data ? (
        <>
          <p className="small faint" aria-live="polite">
            {t("tracks.showing", { shown: filtered.length, total: data.tracks.length })}
          </p>
          {filtered.length === 0 ? (
            <div className="state">
              <h2>{t("tracks.noMatch")}</h2>
              <p>
                <button type="button" className="btn" onClick={() => navigate("/tracks", { replace: true })}>
                  {t("tracks.clearFilters")}
                </button>
              </p>
            </div>
          ) : (
            data.categories.map((cat) => {
              const items = filtered.filter((tr) => tr.category === cat.id);
              if (!items.length) return null;
              return (
                <section className="group" key={cat.id} aria-labelledby={`cat-${cat.id}`}>
                  <h2 id={`cat-${cat.id}`} lang={contentLang}>
                    {cat.label}
                  </h2>
                  {items.map((tr) => (
                    <Link key={tr.slug} to={`/tracks/${tr.slug}`} className="track-row">
                      <span className="track-row__num">{tr.number}</span>
                      <span className="track-row__icon">
                        <TrackIcon slug={tr.slug} size={22} />
                      </span>
                      <span className="track-row__name" lang={contentLang}>
                        {tr.shortTitle}
                        <span className="track-row__products">{tr.title}</span>
                      </span>
                      <span className="track-row__model" lang={contentLang}>
                        {tr.mentalModel}
                      </span>
                      <span className="track-row__meta">
                        <LevelTag level={tr.entryLevel} />
                        <span>{hours(tr.estimatedHours)}</span>
                        <span>{tr.lessonCount > 0 ? t("tracks.lessonCount", { count: tr.lessonCount }) : statusLabel(tr.contentStatus)}</span>
                      </span>
                    </Link>
                  ))}
                </section>
              );
            })
          )}
        </>
      ) : null}
    </div>
  );
}
