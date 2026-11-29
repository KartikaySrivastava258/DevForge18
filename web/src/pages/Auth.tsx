import { useState, type FormEvent } from "react";
import { ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link, navigate, safeNext, useLocation } from "../lib/router.tsx";
import { useTitle } from "../lib/useApi.ts";

function useNext(): string {
  return safeNext(useLocation().search.get("next"));
}

export function LoginPage() {
  const { t, rich } = useI18n();
  useTitle(t("common.signIn"));
  const { login } = useAuth();
  const next = useNext();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "unknown", t("auth.signInFailed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="auth">
        <div className="card">
          <h1>{t("common.signIn")}</h1>
          <p className="muted">{t("auth.signInLede")}</p>
          <form onSubmit={submit} noValidate>
            {error && !error.details.length ? (
              <div className="notice notice--danger" role="alert">
                <p>{error.message}</p>
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="email">{t("auth.email")}</label>
              <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(error?.fieldError("email"))} />
              {error?.fieldError("email") ? <span className="field__error">{error.fieldError("email")}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="password">{t("auth.password")}</label>
              <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy} style={{ width: "100%" }}>
              {busy ? t("auth.signingIn") : t("common.signIn")}
            </button>
          </form>
          <p className="small muted" style={{ marginTop: "var(--space-4)", marginBottom: 0 }}>
            {rich("auth.newHere", { link: (text) => <Link to={`/register?next=${encodeURIComponent(next)}`}>{text}</Link> })}
          </p>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { t, rich } = useI18n();
  useTitle(t("auth.createAccountTitle"));
  const { register } = useAuth();
  const next = useNext();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register({ displayName, email, password });
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "unknown", t("auth.registerFailed")));
    } finally {
      setBusy(false);
    }
  };

  const fieldError = (f: string) => error?.fieldError(f);
  return (
    <div className="page">
      <div className="auth">
        <div className="card">
          <h1>{t("auth.createAccountTitle")}</h1>
          <p className="muted">{t("auth.registerLede")}</p>
          <form onSubmit={submit} noValidate>
            {error && !error.details.length ? (
              <div className="notice notice--danger" role="alert">
                <p>
                  {error.message}
                  {error.code === "email_taken" ? (
                    <>
                      {" "}
                      <Link to={`/login?next=${encodeURIComponent(next)}`}>{t("auth.signInInstead")}</Link>
                    </>
                  ) : null}
                </p>
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="name">{t("auth.name")}</label>
              <input id="name" className="input" autoComplete="name" maxLength={80} required value={displayName} onChange={(e) => setDisplayName(e.target.value)} aria-invalid={Boolean(fieldError("displayName"))} aria-describedby={fieldError("displayName") ? "name-err" : undefined} />
              {fieldError("displayName") ? <span id="name-err" className="field__error">{fieldError("displayName")}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="email">{t("auth.email")}</label>
              <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(fieldError("email"))} aria-describedby={fieldError("email") ? "email-err" : undefined} />
              {fieldError("email") ? <span id="email-err" className="field__error">{fieldError("email")}</span> : null}
            </div>
            <div className="field">
              <label htmlFor="password">{t("auth.password")}</label>
              <input id="password" className="input" type="password" autoComplete="new-password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(fieldError("password"))} aria-describedby={fieldError("password") ? "pw-hint pw-err" : "pw-hint"} />
              <span id="pw-hint" className="field__hint">{t("auth.passwordHint")}</span>
              {fieldError("password") ? <span id="pw-err" className="field__error">{fieldError("password")}</span> : null}
            </div>
            <button className="btn btn--primary" type="submit" disabled={busy} style={{ width: "100%" }}>
              {busy ? t("auth.creatingAccount") : t("auth.createAccount")}
            </button>
          </form>
          <p className="small muted" style={{ marginTop: "var(--space-4)", marginBottom: 0 }}>
            {rich("auth.haveAccount", { link: (text) => <Link to={`/login?next=${encodeURIComponent(next)}`}>{text}</Link> })}
          </p>
        </div>
      </div>
    </div>
  );
}
