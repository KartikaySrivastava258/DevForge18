import type { ApiError } from "../lib/api.ts";
import { rich, useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";

export function Loading({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="skeleton-lines" role="status" aria-live="polite">
      <span className="sr-only">{t("common.loadingWithLabel", { label: label ?? t("common.loading") })}</span>
      <div className="skeleton" style={{ width: "40%", height: "2rem" }} />
      <div className="skeleton" style={{ width: "90%" }} />
      <div className="skeleton" style={{ width: "80%" }} />
      <div className="skeleton" style={{ width: "85%" }} />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const { t } = useI18n();
  if (error.status === 404) return <NotFoundState />;
  return (
    <div className="state" role="alert">
      <h2>{t("common.loadFailed")}</h2>
      <p>{error.message}</p>
      {onRetry ? (
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          {t("common.tryAgain")}
        </button>
      ) : null}
    </div>
  );
}

/** Always the page's main content when shown (unknown route or missing item), so it carries the page's h1. */
export function NotFoundState() {
  const { t } = useI18n();
  return (
    <div className="state">
      <h1>{t("common.pageNotFound")}</h1>
      <p>{t("common.notFoundHint")}</p>
      <p>
        {rich("common.notFoundLinks", {
          tracks: (text) => <Link to="/tracks">{text}</Link>,
          search: (text) => <Link to="/search">{text}</Link>,
        })}
      </p>
    </div>
  );
}

/** Shown to signed-in users whose role does not allow a page (the server enforces the same rule). */
export function NotAllowedState({ message }: { message: string }) {
  const { t } = useI18n();
  return (
    <div className="state" role="alert">
      <h2>{t("common.notAllowed")}</h2>
      <p>{message}</p>
      <p>
        <Link to="/dashboard">{t("common.goToProgress")}</Link>
      </p>
    </div>
  );
}
