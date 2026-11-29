import { useMemo, useState } from "react";
import { TableScroll } from "../components/TableScroll.tsx";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link, navigate } from "../lib/router.tsx";
import type { GraphResponse, PublicIntegration } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

const SIZE = 720;
const R = 280;

/** All 18 tools on a circle, grouped by category, with a line for every pair of related tools. */
export function GraphPage() {
  const { data, error, loading, reload } = useApi<GraphResponse>("/api/graph", { cache: true });
  const [pathSlug, setPathSlug] = useState("");
  const [focus, setFocus] = useState("");
  const { t, rich, contentLang } = useI18n();
  useTitle(t("graph.title"));

  const positions = useMemo(() => {
    const nodes = [...(data?.nodes ?? [])].sort((a, b) => (a.category === b.category ? a.number - b.number : a.category.localeCompare(b.category)));
    return new Map(nodes.map((n, i) => {
      const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
      return [n.slug, { x: SIZE / 2 + R * Math.cos(angle), y: SIZE / 2 + R * Math.sin(angle) }];
    }));
  }, [data]);

  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("graph.loading")} /></div>;
  const inPath = new Set(data.paths.find((p) => p.slug === pathSlug)?.tracks ?? []);
  const active = (slug: string) => (!pathSlug || inPath.has(slug)) && (!focus || focus === slug || data.edges.some((e) => (e.a === focus && e.b === slug) || (e.b === focus && e.a === slug)));
  const edgeActive = (a: string, b: string) => (!pathSlug || (inPath.has(a) && inPath.has(b))) && (!focus || a === focus || b === focus);
  const title = (slug: string) => data.nodes.find((n) => n.slug === slug)?.shortTitle ?? slug;
  const withGuide = data.edges.filter((e) => e.integration).length;

  return (
    <div className="page graph">
      <Crumbs items={[{ label: t("graph.title") }]} />
      <h1>{t("graph.title")}</h1>
      <p className="lede">{t("graph.lede", { withGuide, total: data.edges.length })}</p>
      <div className="graph__filters">
        <div className="field">
          <label className="field__label" htmlFor="graph-path">{t("graph.highlightPath")}</label>
          <select id="graph-path" value={pathSlug} onChange={(e) => setPathSlug(e.target.value)}>
            <option value="">{t("graph.allTools")}</option>
            {data.paths.map((p) => (
              <option key={p.slug} value={p.slug} lang={contentLang}>{p.title}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="graph-focus">{t("graph.showOne")}</label>
          <select id="graph-focus" value={focus} onChange={(e) => setFocus(e.target.value)}>
            <option value="">{t("graph.allTools")}</option>
            {data.nodes.map((n) => (
              <option key={n.slug} value={n.slug} lang={contentLang}>{n.shortTitle}</option>
            ))}
          </select>
        </div>
      </div>
      {/* role="group", not "img": the tools and guides in the picture are keyboard-focusable links, and an image's
          children are hidden from assistive technology (axe: nested-interactive). */}
      <svg className="graph__svg" viewBox={`0 0 ${SIZE} ${SIZE}`} role="group" aria-label={t("graph.diagramLabel")} aria-describedby="graph-desc">
        <desc id="graph-desc">{t("graph.diagramDescription", { nodes: data.nodes.length, edges: data.edges.length })}</desc>
        {data.edges.map((e) => {
          const p = positions.get(e.a);
          const q = positions.get(e.b);
          if (!p || !q) return null;
          const on = edgeActive(e.a, e.b);
          const line = <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={`graph__edge${e.integration ? " graph__edge--guide" : ""}${on ? "" : " is-dim"}`} />;
          return e.integration ? (
            <a key={`${e.a}-${e.b}`} href={`/integrations/${e.integration.id}`} onClick={(ev) => { ev.preventDefault(); navigate(`/integrations/${e.integration?.id}`); }}>
              <title lang={contentLang}>{e.integration.title}</title>
              {line}
            </a>
          ) : (
            <g key={`${e.a}-${e.b}`}>
              <title>{t("graph.pair", { a: title(e.a), b: title(e.b) })}</title>
              {line}
            </g>
          );
        })}
        {data.nodes.map((n) => {
          const p = positions.get(n.slug);
          if (!p) return null;
          return (
            <a key={n.slug} href={`/tracks/${n.slug}`} onClick={(ev) => { ev.preventDefault(); navigate(`/tracks/${n.slug}`); }} className={active(n.slug) ? "" : "is-dim"}>
              <rect x={p.x - 62} y={p.y - 16} width={124} height={32} rx={8} className="graph__node" />
              <text x={p.x} y={p.y + 5} textAnchor="middle" className="graph__label" lang={contentLang}>{n.shortTitle}</text>
            </a>
          );
        })}
      </svg>
      <h2 id="connections">{t("graph.allConnections")}</h2>
      <div className="table-wrap">
        <TableScroll>
        <table>
          <thead>
            <tr>
              <th scope="col">{t("graph.colTools")}</th>
              <th scope="col">{t("graph.colWhy")}</th>
              <th scope="col">{t("graph.colGuide")}</th>
            </tr>
          </thead>
          <tbody>
            {data.edges.filter((e) => edgeActive(e.a, e.b)).map((e) => (
              <tr key={`${e.a}-${e.b}`}>
                <th scope="row">
                  {rich("graph.pair", {
                    a: <Link to={`/tracks/${e.a}`} lang={contentLang}>{title(e.a)}</Link>,
                    b: <Link to={`/tracks/${e.b}`} lang={contentLang}>{title(e.b)}</Link>,
                  })}
                </th>
                <td lang={contentLang}>{e.reasons.map((r) => r.why).join(" ")}</td>
                <td>{e.integration ? <Link to={`/integrations/${e.integration.id}`} lang={contentLang}>{e.integration.title}</Link> : <span className="muted">{t("graph.notYet")}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table></TableScroll>
      </div>
    </div>
  );
}

const KIND = { lesson: "graph.kindLesson", lab: "graph.kindLab", project: "graph.kindProject" } as const;

export function IntegrationPage({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<{ integration: PublicIntegration }>(`/api/integrations/${encodeURIComponent(id)}`);
  const { t, rich, contentLang } = useI18n();
  useTitle(data?.integration.title);
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("graph.loadingIntegration")} /></div>;
  const i = data.integration;
  return (
    <div className="page page--narrow">
      <Crumbs items={[{ to: "/graph", label: t("graph.title") }, { label: t("graph.pair", { a: i.fromTitle, b: i.toTitle }) }]} />
      <h1 lang={contentLang}>{i.title}</h1>
      <p className="muted">
        {rich("graph.integrationMeta", {
          from: <Link to={`/tracks/${i.from}`} lang={contentLang}>{i.fromTitle}</Link>,
          to: <Link to={`/tracks/${i.to}`} lang={contentLang}>{i.toTitle}</Link>,
          date: i.last_reviewed,
        })}
      </p>
      <p className="lede" lang={contentLang}>{i.summary}</p>
      <p>
        <strong>{t("graph.flowLabel")}</strong> <span lang={contentLang}>{i.flow}</span>
      </p>
      <h2 id="steps">{t("graph.steps")}</h2>
      <ol lang={contentLang}>
        {i.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <h2 id="pitfalls">{t("graph.pitfalls")}</h2>
      <ul lang={contentLang}>
        {i.pitfalls.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <h2 id="practise">{t("graph.practise")}</h2>
      <ul>
        {i.practise.map((r) => (
          <li key={`${r.kind}-${r.id}`}>
            {rich(KIND[r.kind], {
              title: (
                <Link to={`/tracks/${r.track}/${r.kind === "project" ? "projects" : r.kind === "lab" ? "labs" : "lessons"}/${r.id}`} lang={contentLang}>
                  {r.title}
                </Link>
              ),
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
