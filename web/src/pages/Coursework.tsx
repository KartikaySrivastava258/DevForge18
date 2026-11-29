/**
 * Institutional pages (REMAINING_WORK.md §6.3): cohorts and assignments, faculty review against rubrics,
 * submissions, opt-in public portfolios and verifiable certificates — plus the panels other pages embed.
 */
import { TableScroll } from "../components/TableScroll.tsx";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Crumbs } from "../components/Crumbs.tsx";
import { ErrorState, Loading } from "../components/States.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDate } from "../lib/format.ts";
import { formatDateTime, translate, useI18n, type MessageKey } from "../lib/i18n.tsx";
import { Link, navigate, useLocation } from "../lib/router.tsx";
import { useApi, useTitle } from "../lib/useApi.ts";

// ---- Types (API shapes from server/src/routes/institution.ts) ----------------------------------------------

type Kind = "lesson" | "lab" | "quiz" | "project" | "capstone" | "architecture";
interface ItemRef { title: string; track: string | null; href: string | null }
interface Status { state: "not_started" | "in_progress" | "done"; completedAt: string | null; detail: string | null; late: boolean }
interface Assignment { id: string; kind: Kind; itemId: string; instructions: string; dueAt: string; item: ItemRef; status?: Status; cohort?: { id: string; name: string } }
interface CohortSummary { id: string; name: string; description: string; role: "learner" | "faculty"; learners: number; assignments: number; joinCode?: string }
interface LearnerRow { userId: string; name: string; email: string; joinedAt: string; lessonsCompleted: number; labsVerified: number; quizzesPassed: number; assignments: (Status & { assignmentId: string })[] }
interface CohortDetail {
  cohort: { id: string; name: string; description: string; role: "learner" | "faculty"; joinCode?: string };
  assignments: Assignment[];
  learners?: LearnerRow[];
  faculty?: { userId: string; name: string }[];
}
interface Review { id: string; scores: Record<string, string>; feedback: string; outcome: "accepted" | "changes_requested"; reviewer: string | null; createdAt: string }
interface Submission { id: string; kind: "project" | "capstone"; itemId: string; repositoryUrl: string; notes: string; status: "submitted" | "accepted" | "changes_requested"; submittedAt: string; review: Review | null }
interface RubricRow { criterion: string; excellent: string; good: string; needs_work: string }
interface QueueItem { type: "submission" | "decision"; id: string; kind: string; learner: string; item: ItemRef | null; updatedAt: string; reviewed: boolean; outcome: string | null }

// Labels are message keys, translated at render time so a language switch takes effect.
const KIND_LABEL: Record<Kind, MessageKey> = {
  lesson: "coursework.kindLesson",
  lab: "coursework.kindLab",
  quiz: "coursework.kindQuiz",
  project: "coursework.kindProject",
  capstone: "coursework.kindCapstone",
  architecture: "coursework.kindArchitecture",
};
const LEVEL_LABEL = { excellent: "coursework.levelExcellent", good: "coursework.levelGood", needs_work: "coursework.levelNeedsWork" } as const satisfies Record<string, MessageKey>;
const OUTCOME_LABEL = { accepted: "coursework.outcomeAccepted", changes_requested: "coursework.outcomeChangesRequested", submitted: "coursework.outcomeSubmitted" } as const satisfies Record<string, MessageKey>;
/** The server's short status details (server/src/routes/institution.ts, assignmentStatus). */
const DETAIL_LABEL: Record<string, MessageKey> = {
  "self-reported": "coursework.detailSelfReported",
  verified: "coursework.detailVerified",
  submitted: "coursework.detailSubmitted",
  accepted: "coursework.detailAccepted",
  "not passed yet": "coursework.detailNotPassedYet",
  "changes requested": "coursework.detailChangesRequested",
  draft: "coursework.detailDraft",
};
const kindLabel = (kind: string) => (kind in KIND_LABEL ? translate(KIND_LABEL[kind as Kind]) : kind);
const levelLabel = (level: string) => (level in LEVEL_LABEL ? translate(LEVEL_LABEL[level as keyof typeof LEVEL_LABEL]) : level);
const detailLabel = (detail: string) => (DETAIL_LABEL[detail] ? translate(DETAIL_LABEL[detail]) : detail);

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : translate("coursework.somethingWrong"));

function StatusTag({ status, dueAt }: { status: Status; dueAt: string }) {
  const { t } = useI18n();
  if (status.state === "done") {
    const done = status.late ? t("coursework.statusDoneLate") : t("coursework.statusDone");
    return <span className="tag tag--done">{status.detail && status.detail !== "passed" ? t("coursework.statusWithDetail", { status: done, detail: detailLabel(status.detail) }) : done}</span>;
  }
  const overdue = new Date(dueAt).getTime() < Date.now();
  const label =
    status.state === "in_progress"
      ? status.detail
        ? t("coursework.statusWithDetail", { status: t("coursework.statusInProgress"), detail: detailLabel(status.detail) })
        : t("coursework.statusInProgress")
      : t("coursework.statusNotStarted");
  return <span className={`tag${overdue ? " tag--advanced" : ""}`}>{overdue ? t("coursework.statusOverdue", { status: label }) : label}</span>;
}

/** Redirect anonymous visitors to sign in; render children once the user is known. */
const strong = (text: ReactNode) => <strong>{text}</strong>;

function SignedIn({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  useEffect(() => {
    if (user === null) navigate(`/login?next=${encodeURIComponent(pathname)}`, { replace: true });
  }, [user, pathname]);
  if (!user) return <div className="page"><Loading /></div>;
  return <>{children}</>;
}

// ---- Cohorts -------------------------------------------------------------------------------------------

function JoinCohortForm({ onJoined }: { onJoined: () => void }) {
  const { t } = useI18n();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ cohort: { id: string; name: string } }>("/api/cohorts/join", { method: "POST", body: { code } });
      setCode("");
      onJoined();
      navigate(`/cohorts/${r.cohort.id}`);
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="inline-form" aria-labelledby="join-h">
      <h2 id="join-h">{t("coursework.joinTitle")}</h2>
      <p className="muted small" id="join-privacy">
        {t("coursework.joinPrivacy")}
      </p>
      <div className="field">
        <label htmlFor="join-code">{t("coursework.joinCodeLabel")}</label>
        <input id="join-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} maxLength={10} aria-describedby="join-privacy" required />
      </div>
      <button className="btn btn--primary" disabled={busy || code.trim().length !== 10}>{t("coursework.join")}</button>
      <p role="status" className="field__error">{message}</p>
    </form>
  );
}

function CreateCohortForm() {
  const { t } = useI18n();
  const [form, setForm] = useState({ name: "", description: "" });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ cohort: { id: string } }>("/api/cohorts", { method: "POST", body: form });
      navigate(`/cohorts/${r.cohort.id}`);
    } catch (err) {
      setMessage(errorText(err));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} aria-labelledby="create-h">
      <h2 id="create-h">{t("coursework.createTitle")}</h2>
      <div className="field">
        <label htmlFor="cohort-name">{t("coursework.name")}</label>
        <input id="cohort-name" className="input" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </div>
      <div className="field">
        <label htmlFor="cohort-description">{t("coursework.descriptionOptional")}</label>
        <textarea id="cohort-description" className="input textarea" rows={3} value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
      <button className="btn btn--primary" disabled={busy || form.name.trim().length < 3}>{t("coursework.createCohort")}</button>
      <p role="status" className="field__error">{message}</p>
    </form>
  );
}

export function CohortsPage() {
  const { t } = useI18n();
  useTitle(t("coursework.cohortsTitle"));
  return (
    <SignedIn>
      <CohortsContent />
    </SignedIn>
  );
}

function CohortsContent() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<{ cohorts: CohortSummary[] }>("/api/cohorts");
  const staff = user?.role === "faculty" || user?.role === "admin";
  return (
    <div className="page page--narrow">
      <Crumbs items={[{ label: t("coursework.cohortsTitle") }]} />
      <h1>{t("coursework.cohortsTitle")}</h1>
      <p className="lede">{t("coursework.cohortsLede")}</p>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading || !data ? <Loading /> : data.cohorts.length === 0 ? (
        <p className="muted">{t("coursework.noCohorts")}</p>
      ) : (
        <ul className="capstone-list">
          {data.cohorts.map((c) => (
            <li key={c.id}>
              <h2>
                <Link to={`/cohorts/${c.id}`}>{c.name}</Link>
              </h2>
              {c.description ? <p>{c.description}</p> : null}
              <p className="muted small">
                {c.role === "faculty"
                  ? t("coursework.cohortMetaFaculty", { learners: c.learners, assignments: c.assignments })
                  : t("coursework.cohortMetaLearner", { assignments: c.assignments })}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="split" style={{ alignItems: "start" }}>
        <JoinCohortForm onJoined={reload} />
        {staff ? <CreateCohortForm /> : null}
      </div>
      {staff ? (
        <p>
          <Link to="/reviews">{t("coursework.workWaiting")}</Link>
        </p>
      ) : null}
    </div>
  );
}

function AddAssignmentForm({ cohortId, onAdded }: { cohortId: string; onAdded: () => void }) {
  const { t, contentLang } = useI18n();
  const { data } = useApi<{ items: { kind: Kind; id: string; title: string; track: string | null }[] }>("/api/assignable", { cache: true });
  const [kind, setKind] = useState<Kind>("lesson");
  const [itemId, setItemId] = useState("");
  const [due, setDue] = useState("");
  const [instructions, setInstructions] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const items = (data?.items ?? []).filter((i) => i.kind === kind);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      // The browser gives local date-time without an offset; send it as an absolute instant.
      await api(`/api/cohorts/${cohortId}/assignments`, { method: "POST", body: { kind, itemId, dueAt: new Date(due).toISOString(), instructions } });
      setItemId("");
      setInstructions("");
      setMessage(t("coursework.assignmentAdded"));
      onAdded();
    } catch (err) {
      setMessage(errorText(err));
    }
  };
  return (
    <form onSubmit={submit} aria-labelledby="assign-h" className="section">
      <h3 id="assign-h">{t("coursework.addAssignmentTitle")}</h3>
      <div className="field">
        <label htmlFor="assign-kind">{t("coursework.type")}</label>
        <select id="assign-kind" className="select" value={kind} onChange={(e) => { setKind(e.target.value as Kind); setItemId(""); }}>
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => <option key={k} value={k}>{t(KIND_LABEL[k])}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="assign-item">{t("coursework.item")}</label>
        <select id="assign-item" className="select" value={itemId} onChange={(e) => setItemId(e.target.value)} required>
          <option value="">{t("coursework.choose")}</option>
          {/* i18n-ignore-next-line: a track slug and a separator, no words */}
          {items.map((i) => <option key={i.id} value={i.id} lang={contentLang}>{i.track ? `${i.track} · ` : ""}{i.title}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="assign-due">{t("coursework.dueLocal")}</label>
        <input id="assign-due" className="input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="assign-instructions">{t("coursework.instructionsOptional")}</label>
        <textarea id="assign-instructions" className="input textarea" rows={3} maxLength={4000} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
      </div>
      <button className="btn btn--primary" disabled={!itemId || !due}>{t("coursework.addAssignment")}</button>
      <p role="status" className="small">{message}</p>
    </form>
  );
}

export function CohortPage({ id }: { id: string }) {
  return (
    <SignedIn>
      <CohortContent id={id} />
    </SignedIn>
  );
}

function CohortContent({ id }: { id: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<CohortDetail>(`/api/cohorts/${encodeURIComponent(id)}`);
  const [message, setMessage] = useState<string | null>(null);
  useTitle(data?.cohort.name ?? t("coursework.cohortFallbackTitle"));
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("coursework.loadingCohort")} /></div>;
  const c = data.cohort;
  const leave = async () => {
    if (!user || !window.confirm(t("coursework.leaveConfirm", { name: c.name }))) return;
    try {
      await api(`/api/cohorts/${c.id}/members/${user.id}`, { method: "DELETE" });
      navigate("/cohorts");
    } catch (err) {
      setMessage(errorText(err));
    }
  };
  return (
    <div className="page">
      <Crumbs items={[{ to: "/cohorts", label: t("coursework.cohortsTitle") }, { label: c.name }]} />
      <h1>{c.name}</h1>
      {c.description ? <p className="lede">{c.description}</p> : null}
      {c.role === "faculty" ? <FacultyCohort data={data} reload={reload} /> : (
        <>
          <h2>{t("coursework.assignments")}</h2>
          <AssignmentTable assignments={data.assignments} />
          <p>
            <button type="button" className="btn btn--small" onClick={leave}>{t("coursework.leave")}</button>
          </p>
        </>
      )}
      <p role="status" className="field__error">{message}</p>
    </div>
  );
}

function AssignmentTable({ assignments, showCohort = false }: { assignments: Assignment[]; showCohort?: boolean }) {
  const { t, contentLang } = useI18n();
  if (assignments.length === 0) return <p className="muted">{t("coursework.noAssignments")}</p>;
  return (
    <div className="table-wrap">
      <TableScroll>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("coursework.colAssignment")}</th>
            {showCohort ? <th scope="col">{t("coursework.colCohort")}</th> : null}
            <th scope="col">{t("coursework.colDue")}</th>
            <th scope="col">{t("coursework.colStatus")}</th>
          </tr>
        </thead>
        <tbody>
          {assignments.map((a) => (
            <tr key={a.id}>
              <th scope="row">
                <span className="small faint">{t(KIND_LABEL[a.kind])}</span>{" "}
                {a.item.href ? <Link to={a.item.href} lang={contentLang}>{a.item.title}</Link> : <span lang={contentLang}>{a.item.title}</span>}
                {a.instructions ? <p className="small muted">{a.instructions}</p> : null}
              </th>
              {showCohort && a.cohort ? <td><Link to={`/cohorts/${a.cohort.id}`}>{a.cohort.name}</Link></td> : null}
              <td><time dateTime={a.dueAt}>{formatDateTime(a.dueAt)}</time></td>
              <td>{a.status ? <StatusTag status={a.status} dueAt={a.dueAt} /> : null}</td>
            </tr>
          ))}
        </tbody>
      </table></TableScroll>
    </div>
  );
}

function FacultyCohort({ data, reload }: { data: CohortDetail; reload: () => void }) {
  const { t, rich, contentLang } = useI18n();
  const c = data.cohort;
  const [code, setCode] = useState(c.joinCode ?? "");
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => setCode(c.joinCode ?? ""), [c.joinCode]);
  const act = async (fn: () => Promise<unknown>, done: string) => {
    setMessage(null);
    try {
      await fn();
      setMessage(done);
      reload();
    } catch (err) {
      setMessage(errorText(err));
    }
  };
  const learners = data.learners ?? [];
  return (
    <>
      <section className="notice" aria-labelledby="code-h">
        <h2 id="code-h" className="h-small">{t("coursework.joinCodeTitle")}</h2>
        <p>
          {rich("coursework.giveCode", { code: <code className="join-code">{code}</code> })}{" "}
          <button type="button" className="btn btn--small" onClick={() => act(async () => setCode((await api<{ joinCode: string }>(`/api/cohorts/${c.id}/code`, { method: "POST" })).joinCode), t("coursework.codeRegenerated"))}>
            {t("coursework.newCode")}
          </button>
        </p>
        <p className="small muted">{t("coursework.teachersList", { names: (data.faculty ?? []).map((f) => f.name).join(", ") })}</p>
      </section>

      <h2>{t("coursework.learnersCount", { count: learners.length })}</h2>
      {learners.length === 0 ? <p className="muted">{t("coursework.nobodyJoined")}</p> : (
        <div className="table-wrap">
          <TableScroll>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("coursework.colLearner")}</th>
                <th scope="col">{t("coursework.colLessonsCompleted")}</th>
                <th scope="col">{t("coursework.colLabsVerified")}</th>
                <th scope="col">{t("coursework.colQuizzesPassed")}</th>
                <th scope="col">{t("coursework.colAssignmentsDone")}</th>
                <th scope="col"><span className="sr-only">{t("coursework.colActions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {learners.map((l) => {
                const done = l.assignments.filter((s) => s.state === "done").length;
                const late = l.assignments.filter((s) => s.state === "done" && s.late).length;
                return (
                  <tr key={l.userId}>
                    <th scope="row">{l.name}<br /><span className="small faint">{l.email}</span></th>
                    <td>{l.lessonsCompleted}</td>
                    <td>{l.labsVerified}</td>
                    <td>{l.quizzesPassed}</td>
                    <td>{late ? t("coursework.doneOfLate", { done, total: l.assignments.length, late }) : t("coursework.doneOf", { done, total: l.assignments.length })}</td>
                    <td>
                      <button type="button" className="btn btn--small btn--ghost" onClick={() => window.confirm(t("coursework.removeConfirm", { name: l.name, cohort: c.name })) && act(() => api(`/api/cohorts/${c.id}/members/${l.userId}`, { method: "DELETE" }), t("coursework.removed", { name: l.name }))}>
                        {rich("coursework.removeLearner", { name: l.name, sr: (text) => <span className="sr-only">{text}</span> })}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></TableScroll>
        </div>
      )}

      <h2>{t("coursework.assignments")}</h2>
      {data.assignments.length === 0 ? <p className="muted">{t("coursework.noAssignments")}</p> : (
        <div className="table-wrap">
          <TableScroll>
          <table>
            <thead>
              <tr>
                <th scope="col">{t("coursework.colAssignment")}</th>
                <th scope="col">{t("coursework.colDue")}</th>
                <th scope="col">{t("coursework.colDone")}</th>
                <th scope="col"><span className="sr-only">{t("coursework.colActions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {data.assignments.map((a) => {
                const done = learners.filter((l) => l.assignments.find((s) => s.assignmentId === a.id)?.state === "done").length;
                return (
                  <tr key={a.id}>
                    <th scope="row"><span className="small faint">{t(KIND_LABEL[a.kind])}</span> {a.item.href ? <Link to={a.item.href} lang={contentLang}>{a.item.title}</Link> : <span lang={contentLang}>{a.item.title}</span>}</th>
                    <td><time dateTime={a.dueAt}>{formatDateTime(a.dueAt)}</time></td>
                    <td>{t("coursework.doneOf", { done, total: learners.length })}</td>
                    <td>
                      <button type="button" className="btn btn--small btn--ghost" onClick={() => window.confirm(t("coursework.deleteAssignmentConfirm", { title: a.item.title })) && act(() => api(`/api/cohorts/${c.id}/assignments/${a.id}`, { method: "DELETE" }), t("coursework.assignmentDeleted"))}>
                        {rich("coursework.deleteAssignment", { title: a.item.title, sr: (text) => <span className="sr-only">{text}</span> })}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></TableScroll>
        </div>
      )}
      <AddAssignmentForm cohortId={c.id} onAdded={reload} />
      <p role="status" className="small">{message}</p>
      <p>
        <Link to="/reviews">{t("coursework.workWaiting")}</Link>
      </p>
    </>
  );
}

// ---- Reviews -------------------------------------------------------------------------------------------

export function ReviewsPage() {
  const { t } = useI18n();
  useTitle(t("coursework.reviewsTitle"));
  return (
    <SignedIn>
      <ReviewsContent />
    </SignedIn>
  );
}

function ReviewsContent() {
  const { t, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<{ items: QueueItem[] }>("/api/reviews");
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("coursework.loadingSubmitted")} /></div>;
  const waiting = data.items.filter((i) => !i.reviewed);
  const done = data.items.filter((i) => i.reviewed);
  const table = (items: QueueItem[]) => (
    <div className="table-wrap">
      <TableScroll>
      <table>
        <thead>
          <tr>
            <th scope="col">{t("coursework.colWork")}</th>
            <th scope="col">{t("coursework.colLearner")}</th>
            <th scope="col">{t("coursework.colSubmitted")}</th>
            <th scope="col">{t("coursework.colState")}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={`${i.type}:${i.id}`}>
              <th scope="row">
                <span className="small faint">{kindLabel(i.kind)}</span>{" "}
                <Link to={`/reviews/${i.type}/${i.id}`} lang={i.item ? contentLang : undefined}>{i.item?.title ?? t("coursework.unavailableItem")}</Link>
              </th>
              <td>{i.learner}</td>
              <td><time dateTime={i.updatedAt}>{formatDateTime(i.updatedAt)}</time></td>
              <td>{i.reviewed ? <span className="tag tag--done">{i.outcome && i.outcome in OUTCOME_LABEL ? t(OUTCOME_LABEL[i.outcome as keyof typeof OUTCOME_LABEL]) : t("coursework.reviewedTag")}</span> : <span className="tag">{t("coursework.waitingTag")}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table></TableScroll>
    </div>
  );
  return (
    <div className="page">
      <Crumbs items={[{ to: "/cohorts", label: t("coursework.cohortsTitle") }, { label: t("coursework.reviewsTitle") }]} />
      <h1>{t("coursework.reviewsTitle")}</h1>
      <p className="lede">{t("coursework.reviewsLede")}</p>
      <h2>{t("coursework.waitingCount", { count: waiting.length })}</h2>
      {waiting.length ? table(waiting) : <p className="muted">{t("coursework.nothingWaiting")}</p>}
      <h2>{t("coursework.reviewedHeading")}</h2>
      {done.length ? table(done) : <p className="muted">{t("coursework.noReviews")}</p>}
    </div>
  );
}

export function ReviewPage({ type, id }: { type: string; id: string }) {
  return (
    <SignedIn>
      <ReviewContent type={type} id={id} />
    </SignedIn>
  );
}

interface ReviewTarget {
  target: { type: "submission" | "decision"; id: string; kind: string; learner: string; item: ItemRef | null; updatedAt: string; work: Record<string, string> };
  rubric: RubricRow[];
  reviews: Review[];
}

function ReviewContent({ type, id }: { type: string; id: string }) {
  const { t, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<ReviewTarget>(`/api/reviews/${encodeURIComponent(type)}/${encodeURIComponent(id)}`);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useTitle(data ? (data.target.item ? t("coursework.reviewOf", { title: data.target.item.title }) : t("coursework.reviewOfWork")) : t("coursework.reviewFallbackTitle"));
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading label={t("coursework.loadingWork")} /></div>;
  const target = data.target;
  const complete = data.rubric.every((r) => scores[r.criterion]);
  const send = async (outcome: "accepted" | "changes_requested") => {
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/reviews/${target.type}/${target.id}`, { method: "POST", body: { scores, feedback, outcome } });
      setScores({});
      setFeedback("");
      setMessage(outcome === "accepted" ? t("coursework.reviewSavedAccepted") : t("coursework.reviewSavedChanges"));
      reload();
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page page--narrow">
      <Crumbs items={[{ to: "/reviews", label: t("coursework.reviewsTitle") }, { label: target.item?.title ?? t("coursework.crumbWork") }]} />
      <h1 lang={target.item ? contentLang : undefined}>{target.item?.title ?? t("coursework.submittedWork")}</h1>
      <p className="lede">{t("coursework.byLearner", { learner: target.learner, date: formatDateTime(target.updatedAt) })} {target.item?.href ? <Link to={target.item.href}>{t("coursework.openBrief")}</Link> : null}</p>
      <section aria-labelledby="work-h">
        <h2 id="work-h">{t("coursework.theWork")}</h2>
        {target.type === "submission" ? (
          <dl className="facts">
            <div><dt>{t("coursework.repository")}</dt><dd><a href={target.work.repositoryUrl} rel="noopener noreferrer" target="_blank">{target.work.repositoryUrl}</a></dd></div>
            <div><dt>{t("coursework.notes")}</dt><dd className="pre-wrap">{target.work.notes || "—"}</dd></div>
          </dl>
        ) : (
          <dl className="facts">
            <div><dt>{t("coursework.workTitle")}</dt><dd>{target.work.title}</dd></div>
            <div><dt>{t("coursework.context")}</dt><dd className="pre-wrap">{target.work.context}</dd></div>
            <div><dt>{t("coursework.decision")}</dt><dd className="pre-wrap">{target.work.decision}</dd></div>
            <div><dt>{t("coursework.consequences")}</dt><dd className="pre-wrap">{target.work.consequences}</dd></div>
          </dl>
        )}
      </section>
      <form onSubmit={(e) => e.preventDefault()} aria-labelledby="rubric-h" className="section">
        <h2 id="rubric-h">{t("coursework.scoreRubric")}</h2>
        {data.rubric.map((r, i) => (
          <fieldset key={r.criterion} className="rubric-row">
            <legend lang={contentLang}>{r.criterion}</legend>
            {(["excellent", "good", "needs_work"] as const).map((level) => (
              <label key={level} className="rubric-option">
                <input type="radio" name={`criterion-${i}`} value={level} checked={scores[r.criterion] === level} onChange={() => setScores({ ...scores, [r.criterion]: level })} />
                <span><strong>{t(LEVEL_LABEL[level])}</strong> — <span lang={contentLang}>{r[level]}</span></span>
              </label>
            ))}
          </fieldset>
        ))}
        <div className="field">
          <label htmlFor="review-feedback">{t("coursework.feedbackLabel")}</label>
          <textarea id="review-feedback" className="input textarea" rows={6} maxLength={8000} value={feedback} onChange={(e) => setFeedback(e.target.value)} required />
        </div>
        <div className="adr__actions">
          <button type="button" className="btn btn--primary" disabled={busy || !complete || !feedback.trim()} onClick={() => send("accepted")}>{t("coursework.accept")}</button>
          <button type="button" className="btn" disabled={busy || !complete || !feedback.trim()} onClick={() => send("changes_requested")}>{t("coursework.requestChanges")}</button>
        </div>
        {!complete ? <p className="small muted">{t("coursework.scoreEvery")}</p> : null}
        <p role="status" className="small">{message}</p>
      </form>
      {data.reviews.length ? (
        <section aria-labelledby="history-h">
          <h2 id="history-h">{t("coursework.earlierReviews")}</h2>
          {data.reviews.map((r) => <ReviewView key={r.id} review={r} />)}
        </section>
      ) : null}
    </div>
  );
}

function ReviewView({ review, heading }: { review: Review; heading?: string }) {
  const { t, rich, contentLang } = useI18n();
  const title = heading ?? t(OUTCOME_LABEL[review.outcome]);
  const date = formatDateTime(review.createdAt);
  return (
    <div className={`notice ${review.outcome === "accepted" ? "notice--ok" : "notice--warn"}`}>
      <p>
        {review.reviewer
          ? rich("coursework.reviewMetaBy", { b: strong, heading: title, reviewer: review.reviewer, date })
          : rich("coursework.reviewMeta", { b: strong, heading: title, date })}
      </p>
      <p className="pre-wrap">{review.feedback}</p>
      <ul className="small">
        {Object.entries(review.scores).map(([criterion, level]) => (
          <li key={criterion}><span lang={contentLang}>{criterion}</span>: {levelLabel(level)}</li>
        ))}
      </ul>
    </div>
  );
}

// ---- Panels embedded in other pages --------------------------------------------------------------------

/** "Submit your work" on a project or capstone page. */
export function SubmissionPanel({ kind, itemId }: { kind: "project" | "capstone"; itemId: string }) {
  const { t, rich } = useI18n();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [form, setForm] = useState({ repositoryUrl: "", notes: "" });
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    void api<{ submission: Submission | null }>(`/api/me/submissions/${kind}/${itemId}`).then((r) => {
      setSubmission(r.submission);
      if (r.submission) setForm({ repositoryUrl: r.submission.repositoryUrl, notes: r.submission.notes });
    }).catch(() => undefined);
  }, [user, kind, itemId]);
  if (!user) {
    return (
      <section className="section" aria-labelledby="submit-h">
        <h2 id="submit-h">{t("coursework.submitTitle")}</h2>
        <p>{rich("coursework.signInToSubmit", { link: (text) => <Link to={`/login?next=${encodeURIComponent(pathname)}`}>{text}</Link> })}</p>
      </section>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ submission: Submission }>(`/api/me/submissions/${kind}/${itemId}`, { method: "PUT", body: form });
      setSubmission(r.submission);
      setMessage(t("coursework.submittedMsg"));
    } catch (err) {
      setMessage(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="section" aria-labelledby="submit-h">
      <h2 id="submit-h">{t("coursework.submitTitle")}</h2>
      {submission ? (
        <p>
          {rich("coursework.submissionStatus", { status: <span className={`tag${submission.status === "accepted" ? " tag--done" : ""}`}>{t(OUTCOME_LABEL[submission.status])}</span> })}{" "}
          <span className="small muted">{t("coursework.submittedOn", { date: formatDateTime(submission.submittedAt) })}</span>
        </p>
      ) : null}
      {submission?.review ? <ReviewView review={submission.review} heading={submission.review.outcome === "accepted" ? t("coursework.reviewAccepted") : t("coursework.reviewChangesRequested")} /> : null}
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="sub-url">{t("coursework.repoLabel")}</label>
          {/* i18n-ignore-next-line: the URL scheme the learner types */}
          <input id="sub-url" className="input" type="url" inputMode="url" placeholder="https://" value={form.repositoryUrl} maxLength={500} onChange={(e) => setForm({ ...form, repositoryUrl: e.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="sub-notes">{t("coursework.notesOptional")}</label>
          <textarea id="sub-notes" className="input textarea" rows={3} maxLength={4000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
        <button className="btn btn--primary" disabled={busy || !form.repositoryUrl.startsWith("https://")}>{submission ? t("coursework.submitAgain") : t("coursework.submitForReview")}</button>
        <p role="status" className="small">{message}</p>
      </form>
    </section>
  );
}

/** The latest faculty review of the learner's decision record, on an architecture page. */
export function DecisionReviewPanel({ architectureId }: { architectureId: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data } = useApi<{ review: (Review & { current: boolean }) | null }>(user ? `/api/me/decisions/${encodeURIComponent(architectureId)}/review` : null);
  if (!data?.review) return null;
  const accepted = data.review.outcome === "accepted";
  const heading = data.review.current
    ? accepted ? t("coursework.reviewAccepted") : t("coursework.reviewChangesRequested")
    : accepted ? t("coursework.reviewEarlierAccepted") : t("coursework.reviewEarlierChangesRequested");
  return <ReviewView review={data.review} heading={heading} />;
}

interface CertificateTrack {
  track: string; title: string; shortTitle: string; eligible: boolean;
  quiz: { passed: boolean; bestScore: number | null } | null;
  labs: { id: string; title: string; verified: boolean }[];
  certificate: { id: string; issuedAt: string; revoked: boolean } | null;
}

/** Dashboard: assignments, certificates and portfolio settings. */
export function CourseworkPanels() {
  const { t, rich, contentLang } = useI18n();
  const assignments = useApi<{ assignments: Assignment[] }>("/api/me/assignments");
  const certs = useApi<{ tracks: CertificateTrack[] }>("/api/me/certificates");
  const [message, setMessage] = useState<string | null>(null);
  const issue = async (track: string) => {
    setMessage(null);
    try {
      const r = await api<{ certificate: { id: string } }>(`/api/me/certificates/${track}`, { method: "POST" });
      navigate(`/certificates/${r.certificate.id}`);
    } catch (err) {
      setMessage(errorText(err));
    }
  };
  const started = (certs.data?.tracks ?? []).filter((tr) => tr.certificate || tr.quiz?.bestScore != null || tr.labs.some((l) => l.verified));
  return (
    <>
      <section className="section" aria-labelledby="assignments-h">
        <h2 id="assignments-h">{t("coursework.assignments")}</h2>
        {assignments.data ? (
          assignments.data.assignments.length ? <AssignmentTable assignments={assignments.data.assignments} showCohort /> : (
            <p className="muted">{rich("coursework.noAssignmentsJoin", { link: (text) => <Link to="/cohorts">{text}</Link> })}</p>
          )
        ) : <Loading />}
      </section>
      <section className="section" aria-labelledby="certs-h">
        <h2 id="certs-h">{t("coursework.certificates")}</h2>
        <p className="muted small">
          {t("coursework.certsExplainer")}
        </p>
        {started.length === 0 ? <p className="muted">{t("coursework.passQuizToStart")}</p> : (
          <ul className="link-list">
            {started.map((tr) => (
              <li key={tr.track}>
                <span lang={contentLang}>{tr.shortTitle}</span>
                {tr.certificate ? (
                  tr.certificate.revoked ? <span className="tag">{t("coursework.revoked")}</span> : <Link to={`/certificates/${tr.certificate.id}`}>{t("coursework.viewCertificate")}</Link>
                ) : tr.eligible ? (
                  <button type="button" className="btn btn--small btn--primary" onClick={() => issue(tr.track)}>{t("coursework.getCertificate")}</button>
                ) : (
                  <span className="small muted">
                    {t(tr.quiz?.passed ? "coursework.certProgressPassed" : "coursework.certProgressNotPassed", { verified: tr.labs.filter((l) => l.verified).length, total: tr.labs.length })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="field__error">{message}</p>
      </section>
      <PortfolioSettings />
      <YourData />
    </>
  );
}

function YourData() {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const remove = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/me/delete", { method: "POST", body: { password, confirm } });
      window.location.assign("/"); // a full load resets the signed-in state everywhere
    } catch (err) {
      setMessage(errorText(err));
      setBusy(false);
    }
  };
  return (
    <section className="section" aria-labelledby="data-h">
      <h2 id="data-h">{t("coursework.yourData")}</h2>
      <p>
        <a className="btn btn--small" href="/api/me/export" download="devforge-my-data.json">{t("coursework.downloadData")}</a>
      </p>
      <details>
        <summary>{t("coursework.deleteAccount")}</summary>
        <form onSubmit={remove}>
          <p className="small muted">
            {t("coursework.deleteWarning")}
          </p>
          <div className="field">
            <label htmlFor="del-password">{t("coursework.yourPassword")}</label>
            <input id="del-password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="del-confirm">{t("coursework.typeToConfirm")}</label>
            <input id="del-confirm" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" required />
          </div>
          <button className="btn" disabled={busy || confirm !== "delete my account" || !password}>{t("coursework.deletePermanently")}</button>
          <p role="status" className="field__error">{message}</p>
        </form>
      </details>
    </section>
  );
}

function PortfolioSettings() {
  const { t } = useI18n();
  const { data } = useApi<{ portfolio: { slug: string; headline: string; isPublic: boolean } | null }>("/api/me/portfolio");
  const [form, setForm] = useState({ slug: "", headline: "", isPublic: false });
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (data?.portfolio) setForm(data.portfolio);
  }, [data]);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await api("/api/me/portfolio", { method: "PUT", body: form });
      setMessage(form.isPublic ? t("coursework.savedPublic") : t("coursework.savedPrivate"));
    } catch (err) {
      setMessage(errorText(err));
    }
  };
  return (
    <section className="section" aria-labelledby="portfolio-h">
      <h2 id="portfolio-h">{t("coursework.publicPortfolio")}</h2>
      <p className="muted small">
        {t("coursework.portfolioExplainer")}
      </p>
      <form onSubmit={save}>
        <div className="field">
          <label htmlFor="pf-slug">{t("coursework.address")}</label>
          <p className="field__hint" id="pf-slug-hint">{t("coursework.slugHint", { slug: form.slug || "your-name" })}</p>
          <input id="pf-slug" className="input" value={form.slug} maxLength={40} aria-describedby="pf-slug-hint" onChange={(e) => setForm({ ...form, slug: e.target.value })} required />
        </div>
        <div className="field">
          <label htmlFor="pf-headline">{t("coursework.headlineOptional")}</label>
          <input id="pf-headline" className="input" value={form.headline} maxLength={200} onChange={(e) => setForm({ ...form, headline: e.target.value })} />
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} /> {t("coursework.makePublic")}
        </label>
        <p>
          <button className="btn btn--primary">{t("coursework.savePortfolio")}</button>{" "}
          {data?.portfolio?.isPublic ? <Link to={`/portfolio/${data.portfolio.slug}`}>{t("coursework.viewIt")}</Link> : null}
        </p>
        <p role="status" className="small">{message}</p>
      </form>
    </section>
  );
}

// ---- Public pages --------------------------------------------------------------------------------------

interface PublicPortfolio {
  name: string; headline: string;
  work: { kind: "project" | "capstone"; item: ItemRef; repositoryUrl: string; acceptedAt: string }[];
  certificates: { id: string; track: string; trackTitle: string; issuedAt: string }[];
}

export function PortfolioPage({ slug }: { slug: string }) {
  const { t, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<{ portfolio: PublicPortfolio }>(`/api/portfolio/${encodeURIComponent(slug)}`);
  useTitle(data ? t("coursework.portfolioOf", { name: data.portfolio.name }) : t("coursework.portfolioTitle"));
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading /></div>;
  const p = data.portfolio;
  return (
    <div className="page page--narrow">
      <h1>{p.name}</h1>
      {p.headline ? <p className="lede">{p.headline}</p> : null}
      <h2>{t("coursework.reviewedWork")}</h2>
      {p.work.length === 0 ? <p className="muted">{t("coursework.noAccepted")}</p> : (
        <ul className="capstone-list">
          {p.work.map((w) => (
            <li key={w.repositoryUrl + w.item.title}>
              <h3 lang={contentLang}>{w.item.href ? <Link to={w.item.href}>{w.item.title}</Link> : w.item.title}</h3>
              <p className="small muted">{t(w.kind === "capstone" ? "coursework.acceptedCapstone" : "coursework.acceptedProject", { date: formatDate(w.acceptedAt) })}</p>
              <p><a href={w.repositoryUrl} rel="noopener noreferrer nofollow">{w.repositoryUrl}</a></p>
            </li>
          ))}
        </ul>
      )}
      <h2>{t("coursework.certificates")}</h2>
      {p.certificates.length === 0 ? <p className="muted">{t("coursework.noneYet")}</p> : (
        <ul className="link-list">
          {p.certificates.map((c) => (
            <li key={c.id}><Link to={`/certificates/${c.id}`} lang={contentLang}>{c.trackTitle}</Link><span className="small faint">{formatDate(c.issuedAt)}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface PublicCertificate {
  id: string; holder: string; track: string; trackTitle: string; issuedAt: string; revokedAt: string | null;
  criteria: { quizBestScore: number | null; verifiedLabs: string[] };
}

export function CertificatePage({ id }: { id: string }) {
  const { t, rich, contentLang } = useI18n();
  const { data, error, loading, reload } = useApi<{ certificate: PublicCertificate }>(`/api/certificates/${encodeURIComponent(id)}`);
  useTitle(t("coursework.certificateTitle"));
  if (error) return <div className="page"><ErrorState error={error} onRetry={reload} /></div>;
  if (loading || !data) return <div className="page"><Loading /></div>;
  const c = data.certificate;
  return (
    <div className="page page--narrow">
      <div className={`notice ${c.revokedAt ? "notice--danger" : "notice--ok"}`} role="status">
        <p>
          {c.revokedAt
            ? rich("coursework.certRevoked", { b: strong, date: formatDate(c.revokedAt) })
            : rich("coursework.certValid", { b: strong })}
        </p>
      </div>
      <h1 lang={contentLang}>{c.trackTitle}</h1>
      <p className="lede">{rich("coursework.awardedTo", { b: strong, holder: c.holder, date: formatDate(c.issuedAt) })}</p>
      <h2>{t("coursework.whatItCertifies")}</h2>
      <ul>
        <li>
          {c.criteria.quizBestScore != null
            ? t("coursework.passedQuizScore", { score: Math.round(c.criteria.quizBestScore * 100) })
            : t("coursework.passedQuiz")}
        </li>
        <li>{rich("coursework.completedPractice", { labs: <span lang={contentLang}>{c.criteria.verifiedLabs.join("; ")}</span> })}</li>
      </ul>
      <p className="small muted">
        {rich("coursework.certificateId", {
          id: c.id,
          trackTitle: c.trackTitle,
          code: (text) => <code>{text}</code>,
          link: (text) => <Link to={`/tracks/${c.track}`} lang={contentLang}>{text}</Link>,
        })}
      </p>
    </div>
  );
}
