import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LuLogOut, LuMenu, LuMoon, LuSearch, LuSun, LuX } from "react-icons/lu";
import { useAuth } from "../lib/auth.tsx";
import { formatDate, LOCALES, setLocale, translationStatus, useI18n } from "../lib/i18n.tsx";
import { Link, navigate, useLocation } from "../lib/router.tsx";
import { currentTheme, setTheme, type Theme } from "../lib/theme.ts";

function Logo() {
  // Two offset frames: a container inside a system. Drawn for DevForge; not derived from any product mark.
  return (
    <svg className="brand__mark" viewBox="0 0 26 26" aria-hidden="true" focusable="false">
      <rect x="1.5" y="1.5" width="15" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.55" />
      <rect x="9.5" y="9.5" width="15" height="15" rx="3" fill="var(--accent)" />
    </svg>
  );
}

function ThemeToggle() {
  const { t } = useI18n();
  const [theme, setLocal] = useState<Theme>(() => currentTheme());
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="btn btn--ghost btn--icon"
      aria-label={next === "dark" ? t("common.switchToDark") : t("common.switchToLight")}
      title={next === "dark" ? t("common.switchToDark") : t("common.switchToLight")}
      onClick={() => {
        setTheme(next);
        setLocal(next);
      }}
    >
      {theme === "dark" ? <LuSun aria-hidden="true" /> : <LuMoon aria-hidden="true" />}
    </button>
  );
}

/**
 * Switches the interface between English and Hindi. The button is labelled with the other language's own name,
 * marked with its lang so screen readers pronounce it correctly, and keeps focus after the switch. It sits in the
 * header on wide screens and in the menu on phones; CSS shows exactly one of the two.
 */
function LanguageSwitch({ place }: { place: "header" | "menu" }) {
  const { locale, t } = useI18n();
  const other = LOCALES.find((l) => l.code !== locale) ?? LOCALES[0];
  if (!other) return null;
  return (
    <button
      type="button"
      className={`btn btn--ghost btn--small lang-switch lang-switch--${place}`}
      lang={other.code}
      aria-label={other.name}
      title={t("common.switchLanguage", { language: other.name })}
      onClick={() => {
        void setLocale(other.code);
      }}
    >
      {other.name}
    </button>
  );
}

export function HeaderSearch({ large = false, autoFocus = false, initial = "" }: { large?: boolean; autoFocus?: boolean; initial?: string }) {
  const { t } = useI18n();
  const [q, setQ] = useState(initial);
  useEffect(() => setQ(initial), [initial]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  };
  return (
    <form role="search" onSubmit={submit} className={large ? "" : "header-search"}>
      <div className={`search-input${large ? " search-input--large" : ""}`}>
        <LuSearch aria-hidden="true" />
        <label className="sr-only" htmlFor={large ? "search-main" : "search-header"}>
          {t("common.searchLabel")}
        </label>
        <input
          id={large ? "search-main" : "search-header"}
          className="input"
          type="search"
          value={q}
          autoFocus={autoFocus}
          placeholder={large ? t("common.searchPlaceholderLarge") : t("common.searchPlaceholder")}
          onChange={(e) => setQ(e.target.value)}
          maxLength={200}
        />
      </div>
    </form>
  );
}

function AccountArea() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  if (user === undefined) return <span className="small faint" aria-hidden="true" />;
  if (!user) {
    return (
      <Link className="btn btn--small" to={`/login?next=${encodeURIComponent(pathname)}`}>
        {t("common.signIn")}
      </Link>
    );
  }
  return (
    <>
      {/* On phones the menu's "My progress" link goes to the same page, so the name is hidden there (CSS). */}
      <Link to="/dashboard" className="btn btn--ghost btn--small account-name" title={user.email}>
        {user.displayName}
      </Link>
      <button
        type="button"
        className="btn btn--ghost btn--icon"
        aria-label={t("common.signOut")}
        title={t("common.signOut")}
        onClick={async () => {
          await logout().catch(() => undefined);
          navigate("/");
        }}
      >
        <LuLogOut aria-hidden="true" />
      </button>
    </>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const translated = locale !== "en" ? translationStatus(locale) : null;
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);

  const section = (prefix: string) => (pathname === prefix || pathname.startsWith(`${prefix}/`) ? "page" : undefined);

  return (
    <>
      <a className="skip-link" href="#main">
        {t("common.skipToContent")}
      </a>
      <header className="site-header">
        <div className="site-header__inner">
          <Link to="/" className="brand" aria-label={t("common.homeLabel")} aria-current={undefined}>
            <Logo />
            <span>
              DevForge <span className="brand__num">18</span>
            </span>
          </Link>
          <nav
            className="nav"
            id="primary-nav"
            aria-label={t("common.primaryNav")}
            data-open={menuOpen}
            onClick={(e) => {
              // Close immediately on tap, rather than after the route change re-renders the page.
              if ((e.target as HTMLElement).closest("a")) setMenuOpen(false);
            }}
          >
            <Link to="/tracks" aria-current={section("/tracks")}>
              {t("common.navTracks")}
            </Link>
            <Link to="/paths" aria-current={section("/paths")}>
              {t("common.navPaths")}
            </Link>
            <Link to="/capstones" aria-current={section("/capstones")}>
              {t("common.navCapstones")}
            </Link>
            {user ? (
              <Link to="/cohorts" aria-current={section("/cohorts")}>
                {t("common.navCohorts")}
              </Link>
            ) : null}
            {user ? (
              <Link to="/dashboard" aria-current={section("/dashboard")}>
                {t("common.navProgress")}
              </Link>
            ) : null}
            {user?.role === "faculty" || user?.role === "admin" ? (
              <Link to="/content-editor" aria-current={section("/content-editor")}>
                {t("common.navEditContent")}
              </Link>
            ) : null}
            {user?.role === "admin" ? (
              <Link to="/admin" aria-current={section("/admin")}>
                {t("common.navAdmin")}
              </Link>
            ) : null}
            {/* On phones the header has no room for it, so the switch moves into the menu (CSS shows one of the two). */}
            <LanguageSwitch place="menu" />
          </nav>
          {pathname !== "/search" ? <HeaderSearch /> : null}
          <div className="header-actions">
            <LanguageSwitch place="header" />
            <ThemeToggle />
            <AccountArea />
            <button
              type="button"
              className="btn btn--ghost btn--icon menu-button"
              aria-expanded={menuOpen}
              aria-controls="primary-nav"
              aria-label={menuOpen ? t("common.closeMenu") : t("common.openMenu")}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <LuX aria-hidden="true" /> : <LuMenu aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="site-footer__inner">
          {translated ? (
            <p className="translation-note">
              {translated.status === "reviewed" && translated.reviewedBy && translated.reviewedOn
                ? t("common.translationReviewed", { name: translated.reviewedBy, date: formatDate(translated.reviewedOn) })
                : t("common.translationDraft")}
            </p>
          ) : null}
          <p>{t("common.footerAbout")}</p>
          <p>
            <Link to="/glossary">{t("common.footerGlossary")}</Link>
          </p>
          <p>{t("common.footerTrademarks")}</p>
        </div>
      </footer>
    </>
  );
}
