import { DecisionReviewPanel } from "./Coursework.tsx";
import { TableScroll } from "../components/TableScroll.tsx";
import { useEffect, useState, type FormEvent } from "react";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDateTime, useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { ArchitectureDecision, ArchitectureSummary, PublicArchitecture } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

const KIND = { lesson: "graph.kindLesson", lab: "graph.kindLab", project: "graph.kindProject" } as const;
const STATUS = { draft: "architecture.statusDraft", submitted: "architecture.statusSubmitted" } as const;
/** Messages kept as keys (or a server message), so they show in the language chosen when they are shown. */
const NOTE = {
  loadFailed: "architecture.recordLoadFailed",
  submitted: "architecture.submitted",
  draftSaved: "architecture.draftSaved",
  saveFailed: "architecture.saveFailed",
} as const;
type Note = { key: keyof typeof NOTE } | { message: string };

export function ArchitecturesPage() {
  const { data, error, loading, reload } = useApi<{ architectures: ArchitectureSummary[] }>("/api/architectures", { cache: true });
  const { t, contentLang } = useI18n();
  useTitle(t("architecture.studio"));
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("architecture.loadingList")} /></div>;
  return (
    <div className="page page--narrow">
      <Crumbs items={[{ label: t("architecture.studio") }]} />
      <h1>{t("architecture.studio")}</h1>
      <p className="lede">{t("architecture.lede")}</p>
      <p>
        <Link to="/graph">{t("architecture.seeGraph")}</Link>
      </p>
      <ul className="capstone-list">
        {data.architectures.map((a) => (
          <li key={a.id}>
            <h2>
              <Link to={`/architecture/${a.id}`} lang={contentLang}>{a.title}</Link>
            </h2>
            <p lang={contentLang}>{a.summary}</p>
            <p className="muted small">{a.tracks.join(" · ")}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DecisionEditor({ architecture }: { architecture: PublicArchitecture }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [form, setForm] = useState({ title: "", context: "", decision: "", consequences: "" });
  const [saved, setSaved] = useState<ArchitectureDecision | null>(null);
  const [message, setMessage] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);
  const { t, rich } = useI18n();

  useEffect(() => {
    if (!user) return;
    void api<{ decision: ArchitectureDecision | null }>(`/api/me/decisions/${architecture.id}`).then((r) => {
      if (r.decision) {
        setSaved(r.decision);
        setForm({ title: r.decision.title, context: r.decision.context, decision: r.decision.decision, consequences: r.decision.consequences });
      } else {
        setForm((f) => ({ ...f, title: t("architecture.titlePrefill", { title: architecture.title.toLowerCase() }) }));
      }
    }).catch(() => setMessage({ key: "loadFailed" }));
  }, [user, architecture.id, architecture.title, t]);

  if (!user) {
    return (
      <p>{rich("architecture.signIn", { link: (chunks) => <Link to={`/login?next=${encodeURIComponent(pathname)}`}>{chunks}</Link> })}</p>
    );
  }

  const save = async (status: "draft" | "submitted", e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ decision: ArchitectureDecision }>(`/api/me/decisions/${architecture.id}`, { method: "PUT", body: { ...form, status } });
      setSaved(r.decision);
      setMessage({ key: status === "submitted" ? "submitted" : "draftSaved" });
    } catch (err) {
      setMessage(err instanceof ApiError ? { message: err.message } : { key: "saveFailed" });
    } finally {
      setBusy(false);
    }
  };

  const field = (key: "title" | "context" | "decision" | "consequences", label: string, hint: string, rows = 5) => (
    <div className="field">
      <label className="field__label" htmlFor={`adr-${key}`}>
        {label}
      </label>
      <p className="muted small" id={`adr-${key}-hint`}>{hint}</p>
      {key === "title" ? (
        <input id={`adr-${key}`} aria-describedby={`adr-${key}-hint`} value={form[key]} maxLength={200} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      ) : (
        <textarea id={`adr-${key}`} aria-describedby={`adr-${key}-hint`} rows={rows} value={form[key]} maxLength={8000} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      )}
    </div>
  );

  return (
    <form className="adr" onSubmit={(e) => save("draft", e)} noValidate aria-label={t("architecture.formLabel")}>
      {field("title", t("architecture.fieldTitle"), t("architecture.hintTitle"), 1)}
      {field("context", t("architecture.fieldContext"), t("architecture.hintContext"))}
      {field("decision", t("architecture.fieldDecision"), t("architecture.hintDecision"))}
      {field("consequences", t("architecture.fieldConsequences"), t("architecture.hintConsequences"))}
      <div className="adr__actions">
        <button type="submit" className="btn" disabled={busy}>{t("architecture.saveDraft")}</button>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => save("submitted")}>{t("architecture.submit")}</button>
      </div>
      <p aria-live="polite" className="muted small">
        {message ? ("key" in message ? t(NOTE[message.key]) : message.message) : null}
        {/* {} keeps the browser's own date and time style, as toLocaleString() did, in the chosen language. */}
        {saved ? t("architecture.savedStatus", { status: t(STATUS[saved.status]), date: formatDateTime(saved.updatedAt, {}) }) : ""}
      </p>
    </form>
  );
}

export function ArchitecturePage({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<{ architecture: PublicArchitecture }>(`/api/architectures/${encodeURIComponent(id)}`);
  const { t, rich, contentLang } = useI18n();
  useTitle(data?.architecture.title);
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("architecture.loading")} /></div>;
  const a = data.architecture;
  return (
    <div className="page page--narrow">
      <Crumbs items={[{ to: "/architecture", label: t("architecture.studio") }, { label: a.title }]} />
      <h1 lang={contentLang}>{a.title}</h1>
      <p className="lede" lang={contentLang}>{a.summary}</p>
      <p>
        <strong>{t("architecture.problem")}</strong> <span lang={contentLang}>{a.problem}</span>
      </p>
      <div className="capstone__architecture" lang={contentLang} dangerouslySetInnerHTML={{ __html: a.diagramHtml }} />
      <div className="article" lang={contentLang} dangerouslySetInnerHTML={{ __html: a.html }} />
      <h2 id="components">{t("architecture.parts")}</h2>
      <dl className="facts" lang={contentLang}>
        {a.components.map((c) => (
          <div key={c.name}>
            <dt>{c.track ? <Link to={`/tracks/${c.track}`}>{c.name}</Link> : c.name}</dt>
            <dd>{c.role}</dd>
          </div>
        ))}
      </dl>
      <h2 id="flow">{t("architecture.flow")}</h2>
      <ol lang={contentLang}>
        {a.flow.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <h2 id="trade-offs">{t("architecture.tradeOffs")}</h2>
      <div className="table-wrap">
        <TableScroll>
        <table>
          <thead>
            <tr>
              <th scope="col">{t("architecture.colChoice")}</th>
              <th scope="col">{t("architecture.colGain")}</th>
              <th scope="col">{t("architecture.colPay")}</th>
            </tr>
          </thead>
          <tbody lang={contentLang}>
            {a.tradeOffs.map((x) => (
              <tr key={x.choice}>
                <th scope="row">{x.choice}</th>
                <td>{x.gain}</td>
                <td>{x.cost}</td>
              </tr>
            ))}
          </tbody>
        </table></TableScroll>
      </div>
      <h2 id="failures">{t("architecture.failures")}</h2>
      <div className="table-wrap">
        <TableScroll>
        <table>
          <thead>
            <tr>
              <th scope="col">{t("architecture.colFailure")}</th>
              <th scope="col">{t("architecture.colEffect")}</th>
              <th scope="col">{t("architecture.colMitigation")}</th>
            </tr>
          </thead>
          <tbody lang={contentLang}>
            {a.failureModes.map((f) => (
              <tr key={f.failure}>
                <th scope="row">{f.failure}</th>
                <td>{f.effect}</td>
                <td>{f.mitigation}</td>
              </tr>
            ))}
          </tbody>
        </table></TableScroll>
      </div>
      <h2 id="alternatives">{t("architecture.alternatives")}</h2>
      <ul>
        {a.alternatives.map((x) => (
          <li key={x.consider}>
            {rich("architecture.alternative", {
              insteadOf: <span lang={contentLang}>{x.instead_of}</span>,
              consider: <strong lang={contentLang}>{x.consider}</strong>,
              when: <span lang={contentLang}>{x.when.charAt(0).toLowerCase() + x.when.slice(1)}</span>,
            })}
          </li>
        ))}
      </ul>
      <h2 id="learn">{t("architecture.learn")}</h2>
      <ul>
        {a.learnMore.map((r) => (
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
        {a.capstones.map((c) => (
          <li key={c.id}>
            {rich("architecture.capstone", {
              title: (
                <Link to={`/capstones/${c.id}`}>
                  {rich("capstone.projectTitle", { letter: c.letter, title: <span lang={contentLang}>{c.title}</span> })}
                </Link>
              ),
            })}
          </li>
        ))}
      </ul>
      <h2 id="decide">{t("architecture.decide")}</h2>
      <p>{t("architecture.decideIntro")}</p>
      <ul lang={contentLang}>
        {a.decisionPrompts.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <DecisionReviewPanel architectureId={a.id} />
      <DecisionEditor architecture={a} />
    </div>
  );
}
