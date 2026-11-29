import { useState } from "react";
import { LuBookmark, LuBookmarkCheck } from "react-icons/lu";
import { bookmarkKey, useAuth } from "../lib/auth.tsx";
import { useI18n } from "../lib/i18n.tsx";
import { Link, useLocation } from "../lib/router.tsx";
import type { Bookmark } from "../lib/types.ts";

export function BookmarkButton({ type, id }: { type: Bookmark["type"]; id: string }) {
  const { user, bookmarks, toggleBookmark } = useAuth();
  const { pathname } = useLocation();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (user === undefined) return null;
  if (!user) {
    return (
      <Link className="btn btn--small" to={`/login?next=${encodeURIComponent(pathname)}`}>
        <LuBookmark aria-hidden="true" /> {t("common.signInToSave")}
      </Link>
    );
  }
  const saved = bookmarks.has(bookmarkKey(type, id));
  return (
    <button
      type="button"
      className="btn btn--small"
      aria-pressed={saved}
      disabled={busy}
      title={error ? t("common.bookmarkFailed") : undefined}
      onClick={async () => {
        setBusy(true);
        setError(false);
        try {
          await toggleBookmark(type, id);
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      {saved ? <LuBookmarkCheck aria-hidden="true" /> : <LuBookmark aria-hidden="true" />}
      {saved ? t("common.saved") : t("common.save")}
      {error ? <span className="sr-only">{t("common.lastChangeFailed")}</span> : null}
    </button>
  );
}
