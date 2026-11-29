import { useI18n } from "../lib/i18n.tsx";
import { Link } from "../lib/router.tsx";

export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  const { t, contentLang } = useI18n();
  // Interface labels are translated; a label without Devanagari is a content title (a track, lesson…), still English.
  const langOf = (label: string) => (/[\u0900-\u097F]/.test(label) ? undefined : contentLang);
  return (
    <nav className="crumbs" aria-label={t("common.breadcrumb")}>
      <ol>
        {items.map((item, i) => (
          <li key={`${item.label}-${i}`}>
            {item.to ? (
              <Link to={item.to} lang={langOf(item.label)}>
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" lang={langOf(item.label)}>
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
