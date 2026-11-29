/**
 * Content editor for faculty and admins (ADR 0011): pick a content file from
 * the repository's default branch, edit it, check it against its schema, and
 * submit it as a pull request. Review and CI still decide what is published.
 */
import { TableScroll } from "../components/TableScroll.tsx";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ErrorState, Loading, NotAllowedState } from "../components/States.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDateTime, rich, translate, translateServerMessage, useI18n, type MessageKey } from "../lib/i18n.tsx";
import { navigate } from "../lib/router.tsx";
import { useApi, useTitle } from "../lib/useApi.ts";

interface CmsStatus {
  enabled: boolean;
  repository?: string;
  reason?: string;
  maxBytes: number;
  kinds: { kind: string; label: string }[];
}
interface CmsFile {
  path: string;
  kind: string;
  size: number;
}
interface OpenFile {
  path: string;
  kind: string;
  label: string;
  defaultBranch: string;
  sha: string;
  content: string;
}
interface Submission {
  id: string;
  path: string;
  kind: string;
  title: string;
  branch: string;
  prUrl: string;
  prNumber: number;
  createdAt: string;
  author?: string | null;
}

/**
 * The server's labels for the kinds of content file (server/src/cms/content-files.ts), as message keys; a kind
 * the interface does not know keeps the server's English label.
 */
const KIND_LABEL: Record<string, MessageKey> = {
  lesson: "editor.kindLesson",
  lab: "editor.kindLab",
  quiz: "editor.kindQuiz",
  project: "editor.kindProject",
  simulation: "editor.kindSimulation",
  "case-study": "editor.kindCaseStudy",
  capstone: "editor.kindCapstone",
  architecture: "editor.kindArchitecture",
  integration: "editor.kindIntegration",
  path: "editor.kindPath",
  track: "editor.kindTrack",
  alternatives: "editor.kindAlternatives",
};
const kindLabel = (kind: string, fallback: string) => (KIND_LABEL[kind] ? translate(KIND_LABEL[kind]) : fallback);
const strong = (text: ReactNode) => <strong>{text}</strong>;
const code = (text: ReactNode) => <code>{text}</code>;

function Problems({ errors }: { errors: string[] }) {
  const { rich } = useI18n();
  return (
    <div className="notice notice--danger" role="alert">
      <p>{rich("editor.problemsFound", { count: errors.length, b: strong })}</p>
      <ul className="cms-errors">
        {errors.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </div>
  );
}

function FilePicker({ kinds, onOpen, busy }: { kinds: CmsStatus["kinds"]; onOpen: (path: string) => void; busy: boolean }) {
  const { t } = useI18n();
  const { data, error, loading, reload } = useApi<{ files: CmsFile[]; defaultBranch: string; truncated: boolean }>("/api/cms/files");
  const [kind, setKind] = useState("");
  const [filter, setFilter] = useState("");
  const [path, setPath] = useState("");
  const shown = useMemo(
    () => (data?.files ?? []).filter((f) => (!kind || f.kind === kind) && f.path.toLowerCase().includes(filter.trim().toLowerCase())),
    [data, kind, filter],
  );
  useEffect(() => {
    if (!shown.some((f) => f.path === path)) setPath(shown[0]?.path ?? "");
  }, [shown, path]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) return <Loading label={t("editor.loadingFiles")} />;
  const label = (k: string) => kindLabel(k, kinds.find((x) => x.kind === k)?.label ?? k);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (path) onOpen(path);
      }}
      aria-label={t("editor.chooseFile")}
    >
      <div className="filters">
        <div className="field">
          <label htmlFor="cms-kind">{t("editor.type")}</label>
          <select id="cms-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{t("editor.allTypes")}</option>
            {kinds.map((k) => (
              <option key={k.kind} value={k.kind}>
                {kindLabel(k.kind, k.label)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="cms-filter">{t("editor.filterByPath")}</label>
          <input id="cms-filter" className="input" type="search" value={filter} maxLength={200} onChange={(e) => setFilter(e.target.value)} placeholder={t("editor.filterPlaceholder")} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="cms-file">{t("editor.fileCount", { shown: shown.length, total: data.files.length, branch: data.defaultBranch })}</label>
        <select id="cms-file" className="select" value={path} onChange={(e) => setPath(e.target.value)} disabled={shown.length === 0}>
          {shown.map((f) => (
            <option key={f.path} value={f.path}>
              {f.path} ({label(f.kind)})
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="btn" disabled={!path || busy}>
        {t("editor.openFile")}
      </button>
    </form>
  );
}

function Editor({ file, maxBytes, onSubmitted }: { file: OpenFile; maxBytes: number; onSubmitted: (s: Submission) => void }) {
  const { t } = useI18n();
  const [content, setContent] = useState(file.content);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "danger"; text: string } | null>(null);
  const changed = content !== file.content;
  const bytes = new TextEncoder().encode(content).length;

  const check = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ valid: boolean; errors: string[] }>("/api/cms/validate", { method: "POST", body: { path: file.path, content } });
      setErrors(r.errors);
    } catch (err) {
      setErrors(null);
      setMessage({ kind: "danger", text: err instanceof ApiError ? err.message : t("editor.checkFailed") });
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ submission: Submission }>("/api/cms/submissions", {
        method: "POST",
        body: { path: file.path, content, baseSha: file.sha, title, note },
      });
      setErrors(null);
      onSubmitted(r.submission);
    } catch (err) {
      if (err instanceof ApiError && err.code === "content_invalid") {
        setErrors(err.details.map((d) => d.message));
      } else {
        const field = err instanceof ApiError ? err.details.find((d) => d.field === "title" || d.field === "note") : undefined;
        setMessage({
          kind: "danger",
          text: field
            ? t(field.field === "title" ? "editor.titleError" : "editor.noteError", { message: field.message })
            : err instanceof ApiError
              ? err.message
              : t("editor.submitFailed"),
        });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} aria-label={t("editor.editFile")} noValidate>
      <h2 id="edit-h">
        {rich("editor.editing", { path: file.path, code })}
      </h2>
      <p className="muted small">
        {rich("editor.copyFrom", { label: kindLabel(file.kind, file.label), branch: file.defaultBranch, b: strong })}
      </p>
      <div className="field">
        <label htmlFor="cms-content">{t("editor.fileContent")}</label>
        <textarea
          id="cms-content"
          className="cms-editor"
          spellCheck={file.path.endsWith(".md")}
          value={content}
          aria-describedby="cms-content-hint"
          aria-invalid={errors && errors.length > 0 ? true : undefined}
          onChange={(e) => {
            setContent(e.target.value);
            setErrors(null);
          }}
        />
        <p className="field__hint" id="cms-content-hint">
          {t(file.path.endsWith(".md") ? "editor.sizeHintMarkdown" : "editor.sizeHintYaml", { size: (bytes / 1024).toFixed(1), max: maxBytes / 1024 })}
        </p>
      </div>
      <div className="adr__actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void check()}>
          {t("editor.checkErrors")}
        </button>
      </div>
      <div aria-live="polite">
        {errors && errors.length > 0 ? <Problems errors={errors} /> : null}
        {errors && errors.length === 0 ? (
          <div className="notice notice--ok" role="status">
            <p>
              <strong>{t("editor.noProblems")}</strong> {t("editor.crossFileNote")}
            </p>
          </div>
        ) : null}
      </div>

      <h2>{t("editor.submitForReview")}</h2>
      <div className="field">
        <label htmlFor="cms-title">{t("editor.titleOfChange")}</label>
        <input id="cms-title" className="input" value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} placeholder={t("editor.titlePlaceholder")} />
      </div>
      <div className="field">
        <label htmlFor="cms-note">{t("editor.noteForReviewers")}</label>
        <textarea id="cms-note" className="input cms-note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {message ? (
        <div className={`notice notice--${message.kind}`} role="alert">
          <p>{message.text}</p>
        </div>
      ) : null}
      <div className="adr__actions">
        <button type="submit" className="btn btn--primary" disabled={busy || !changed || title.trim().length < 5}>
          {busy ? t("editor.working") : t("editor.openPullRequest")}
        </button>
        {!changed ? <span className="muted small">{t("editor.makeAChange")}</span> : null}
      </div>
    </form>
  );
}

function Submissions({ version, admin }: { version: number; admin: boolean }) {
  const { t } = useI18n();
  const { data, error, reload } = useApi<{ submissions: Submission[] }>("/api/cms/submissions");
  useEffect(() => {
    if (version > 0) reload();
  }, [version, reload]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data || data.submissions.length === 0) return null;
  return (
    <section aria-labelledby="subs-h">
      <h2 id="subs-h">{admin ? t("editor.recentAll") : t("editor.recentMine")}</h2>
      <div className="table-wrap admin-table-wrap">
        <TableScroll>
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">{t("editor.colPullRequest")}</th>
              <th scope="col">{t("editor.colFile")}</th>
              {admin ? <th scope="col">{t("editor.colAuthor")}</th> : null}
              <th scope="col">{t("editor.colOpened")}</th>
            </tr>
          </thead>
          <tbody>
            {data.submissions.map((s) => (
              <tr key={s.id}>
                <td>
                  <a href={s.prUrl} target="_blank" rel="noreferrer">
                    #{s.prNumber} {s.title}
                  </a>
                </td>
                <td>
                  <code>{s.path}</code>
                </td>
                {admin ? <td>{s.author ?? t("editor.deletedAccount")}</td> : null}
                <td>{formatDateTime(s.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table></TableScroll>
      </div>
    </section>
  );
}

export function ContentEditorPage() {
  const { t } = useI18n();
  useTitle(t("editor.title"));
  const { user } = useAuth();
  const staff = user?.role === "faculty" || user?.role === "admin";
  const status = useApi<CmsStatus>(staff ? "/api/cms/status" : null);
  const [file, setFile] = useState<OpenFile | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [done, setDone] = useState<Submission | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (user === null) navigate("/login?next=%2Fcontent-editor", { replace: true });
  }, [user]);

  if (!user) return <div className="page"><Loading /></div>;
  if (!staff) return <div className="page"><NotAllowedState message={t("editor.notAllowed")} /></div>;
  if (status.error) return <div className="page"><ErrorState error={status.error} onRetry={status.reload} /></div>;
  if (!status.data) return <div className="page"><Loading label={t("editor.loadingEditor")} /></div>;
  const s = status.data;

  const open = async (path: string) => {
    setOpening(true);
    setOpenError(null);
    setDone(null);
    try {
      setFile(await api<OpenFile>(`/api/cms/file?path=${encodeURIComponent(path)}`));
    } catch (err) {
      setOpenError(err instanceof ApiError ? err.message : t("editor.openFailed"));
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="page page--narrow">
      <h1>{t("editor.title")}</h1>
      <p className="lede">
        {t("editor.lede")}
      </p>
      {!s.enabled ? (
        <div className="notice notice--warn" role="status">
          <p>
            <strong>{t("editor.turnedOff")}</strong> {s.reason ? translateServerMessage(s.reason) : null}
          </p>
        </div>
      ) : (
        <>
          <p className="muted small">
            {rich("editor.repository", { repository: s.repository ?? "", code })} {t("editor.crossFileNote")}
          </p>
          <FilePicker kinds={s.kinds} onOpen={(p) => void open(p)} busy={opening} />
          {openError ? (
            <div className="notice notice--danger" role="alert">
              <p>{openError}</p>
            </div>
          ) : null}
          {done ? (
            <div className="notice notice--ok" role="status">
              <p>
                {rich("editor.pullRequestOpened", {
                  number: String(done.prNumber),
                  branch: done.branch,
                  b: strong,
                  code,
                  link: (text) => (
                    <a href={done.prUrl} target="_blank" rel="noreferrer">
                      {text}
                    </a>
                  ),
                })}
              </p>
            </div>
          ) : null}
          {file && !done ? (
            <Editor
              key={`${file.path}@${file.sha}`}
              file={file}
              maxBytes={s.maxBytes}
              onSubmitted={(sub) => {
                setDone(sub);
                setFile(null);
                setVersion((v) => v + 1);
              }}
            />
          ) : null}
          <Submissions version={version} admin={user.role === "admin"} />
        </>
      )}
    </div>
  );
}
