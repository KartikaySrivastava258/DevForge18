import { useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { CheckResponse, PublicLesson } from "../lib/types.ts";

/** An error kept as data, so it is shown in the language chosen when it is shown. */
type CheckError = { kind: "unanswered"; left: number } | { kind: "failed" } | { kind: "server"; message: string };

/**
 * `language`: the language the lesson is shown in when it is a translation. Its questions are then in the page's
 * language (no lang="en"), and the server explains correct answers in it.
 */
export function SelfCheck({ lesson, onCompleted, language }: { lesson: PublicLesson; onCompleted?: () => void; language?: string | undefined }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { t, rich, contentLang: interfaceContentLang } = useI18n();
  const contentLang = language ? undefined : interfaceContentLang;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<CheckResponse | null>(null);
  const [error, setError] = useState<CheckError | null>(null);
  const [busy, setBusy] = useState(false);
  const unanswered = lesson.selfCheck.filter((q) => !answers[q.id]).length;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (unanswered > 0) {
      setError({ kind: "unanswered", left: unanswered });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api<CheckResponse>(`/api/lessons/${lesson.id}/check`, { method: "POST", body: language ? { answers, language } : { answers } });
      setResult(r);
      if (r.passed && r.saved) onCompleted?.();
    } catch (err) {
      setError(err instanceof ApiError ? { kind: "server", message: err.message } : { kind: "failed" });
    } finally {
      setBusy(false);
    }
  };

  const feedbackFor = (id: string) => result?.results.find((r) => r.id === id);
  const errorText = (e: CheckError): string =>
    e.kind === "unanswered"
      ? t("components.checkUnanswered", { total: lesson.selfCheck.length, left: e.left })
      : e.kind === "failed"
        ? t("components.checkFailed")
        : e.message;
  const strong = (chunks: ReactNode) => <strong>{chunks}</strong>;

  return (
    <form className="check" onSubmit={submit} aria-labelledby="check-title" noValidate>
      <h2 id="check-title">{t("components.checkTitle")}</h2>
      <p className="muted">{t("components.checkIntro")}</p>
      {lesson.selfCheck.map((q, qi) => {
        const fb = feedbackFor(q.id);
        return (
          <fieldset key={q.id} aria-describedby={fb ? `fb-${q.id}` : undefined}>
            <legend>
              {qi + 1}. <span lang={contentLang}>{q.prompt}</span>
            </legend>
            {q.options.map((o) => (
              <label className="option" key={o.id}>
                <input
                  type="radio"
                  name={q.id}
                  value={o.id}
                  checked={answers[q.id] === o.id}
                  onChange={() => {
                    setAnswers((a) => ({ ...a, [q.id]: o.id }));
                    if (result) setResult({ ...result, results: result.results.filter((r) => r.id !== q.id) });
                  }}
                />
                <span lang={contentLang}>{o.text}</span>
              </label>
            ))}
            {fb ? (
              <div id={`fb-${q.id}`} className={`feedback ${fb.correct ? "feedback--ok" : "feedback--no"}`}>
                {fb.correct
                  ? rich("components.checkCorrect", { strong, explanation: <span lang={contentLang}>{fb.explanation}</span> })
                  : rich("components.checkNotQuite", { strong })}
              </div>
            ) : null}
          </fieldset>
        );
      })}

      <div aria-live="polite">
        {error ? <p className="field__error">{errorText(error)}</p> : null}
        {result?.passed ? (
          <div className="notice notice--ok">
            {result.saved ? (
              <p>{rich("components.checkComplete", { strong, link: (chunks) => <Link to="/dashboard">{chunks}</Link> })}</p>
            ) : (
              <p>
                {rich("components.checkAllCorrect", {
                  strong,
                  signin: (chunks) => <Link to={`/login?next=${encodeURIComponent(pathname)}`}>{chunks}</Link>,
                  register: (chunks) => <Link to={`/register?next=${encodeURIComponent(pathname)}`}>{chunks}</Link>,
                })}
              </p>
            )}
          </div>
        ) : result ? (
          <p>{t(user ? "components.checkScoreSaved" : "components.checkScore", { correct: result.correct, total: result.total })}</p>
        ) : null}
      </div>
      <button type="submit" className="btn btn--primary" disabled={busy}>
        {busy ? t("components.checkChecking") : result ? t("components.checkAgain") : t("components.checkAnswers")}
      </button>
    </form>
  );
}
