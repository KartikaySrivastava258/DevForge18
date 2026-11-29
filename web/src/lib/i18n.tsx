/**
 * Interface translations (REMAINING_WORK.md §10, docs/translations.md). In-house and small on purpose: no new
 * runtime dependency (ADR 0012).
 *
 * - Messages live in web/src/i18n/<locale>/<namespace>.ts. English is the source; every other locale must have
 *   exactly the same keys (the type system checks it) and the same {placeholders} and <tags>
 *   (scripts/lib/i18n.test.ts checks it).
 * - t("namespace.key", { name: "x", count: 3 }) returns a string; a message may be { one, other } and is chosen
 *   by `count` with Intl.PluralRules. Numbers in params are formatted for the locale.
 * - rich("namespace.key", { link: (text) => <Link …>{text}</Link>, name: <b>x</b> }) returns React nodes for
 *   messages with <tag>text</tag> markup (never nested) or React values for placeholders.
 * - English is bundled; other catalogues are loaded with import() before the first render and on a switch.
 * - The choice is kept in localStorage ("df-lang") and sets <html lang>; web/public/theme-init.js applies it
 *   before first paint. Nothing is sent to the server.
 */
import { Fragment, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { en, type Catalogue } from "../i18n/en/index.ts";
import type { Message, MessageKey, TranslatedCatalogue, TranslationStatus } from "../i18n/types.ts";

export type { Message, MessageKey, Messages, Plural, TranslatedCatalogue, Translation, TranslationStatus } from "../i18n/types.ts";

export type Locale = "en" | "hi";
export const LOCALES: readonly { code: Locale; name: string; english: string }[] = [
  { code: "en", name: "English", english: "English" },
  { code: "hi", name: "हिंदी", english: "Hindi" },
];
/** BCP 47 tags for Intl. English keeps the browser's own conventions, as before translations existed. */
const INTL_TAG: Record<Locale, string | undefined> = { en: undefined, hi: "hi-IN" };
const KEY = "df-lang";

export type Params = Record<string, string | number>;

export interface LoadedLocale {
  messages: TranslatedCatalogue;
  status: TranslationStatus;
  /** English server messages (with {0}, {1} for the variable parts) and their translations. */
  serverMessages: Readonly<Record<string, string>>;
}

const loaded = new Map<Locale, LoadedLocale>();
let current: Locale = "en";
const listeners = new Set<() => void>();

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "hi";
}

/** The saved choice, or English. The interface never guesses from the browser: English is the reviewed text. */
export function savedLocale(): Locale {
  try {
    const saved = localStorage.getItem(KEY);
    return isLocale(saved) ? saved : "en";
  } catch {
    return "en";
  }
}

async function load(locale: Locale): Promise<void> {
  if (locale === "en" || loaded.has(locale)) return;
  const mod = await import("../i18n/hi/index.ts");
  loaded.set(locale, { messages: mod.hi, status: mod.status, serverMessages: mod.serverMessages });
}

function apply(locale: Locale): void {
  current = locale;
  document.documentElement.lang = locale;
  serverPatterns = null;
  for (const l of listeners) l();
}

/** Called once before the first render; falls back to English if the catalogue cannot load. */
export async function initLocale(locale: Locale = savedLocale()): Promise<void> {
  try {
    await load(locale);
    apply(locale);
  } catch {
    apply("en");
  }
}

export async function setLocale(locale: Locale): Promise<void> {
  await load(locale);
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // storage unavailable (private mode): the choice lasts for this page only
  }
  apply(locale);
}

export function getLocale(): Locale {
  return current;
}

export function translationStatus(locale: Locale = current): TranslationStatus | null {
  return loaded.get(locale)?.status ?? null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function lookup(key: MessageKey): Message {
  const dot = key.indexOf(".");
  const ns = key.slice(0, dot) as keyof Catalogue;
  const name = key.slice(dot + 1);
  const translated = loaded.get(current)?.messages[ns] as Record<string, Message> | undefined;
  const source = en[ns] as Record<string, Message>;
  return translated?.[name] ?? source[name] ?? key;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat(INTL_TAG[current]).format(n);
}

function choose(message: Message, params?: Params): string {
  if (typeof message === "string") return message;
  const count = Number(params?.count ?? 0);
  return new Intl.PluralRules(INTL_TAG[current] ?? "en").select(count) === "one" ? message.one : message.other;
}

function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    if (value === undefined) return whole;
    return typeof value === "number" ? formatNumber(value) : value;
  });
}

/** Translate outside React (the API client, document titles). */
export function translate(key: MessageKey, params?: Params): string {
  return interpolate(choose(lookup(key), params), params);
}

/** Translate into the language of a piece of content (an English lesson keeps English labels in its body). */
export function translateIn(lang: string | undefined, key: MessageKey, params?: Params): string {
  if (lang === "en" && current !== "en") {
    const saved = current;
    current = "en";
    try {
      return translate(key, params);
    } finally {
      current = saved;
    }
  }
  return translate(key, params);
}

type RichValue = ReactNode | ((chunks: ReactNode) => ReactNode);

/** For messages with <tag>…</tag> markup or React values in placeholders. */
export function rich(key: MessageKey, params: Record<string, RichValue> = {}): ReactNode {
  const plain: Params = {};
  for (const [k, v] of Object.entries(params)) if (typeof v === "string" || typeof v === "number") plain[k] = v;
  const text = choose(lookup(key), plain);
  const out: ReactNode[] = [];
  const re = /<(\w+)>(.*?)<\/\1>|\{(\w+)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const name = (m[1] ?? m[3]) as string;
    const value = params[name];
    if (m[1] !== undefined) {
      const inner = interpolate(m[2] ?? "", plain);
      out.push(typeof value === "function" ? <Fragment key={out.length}>{value(inner)}</Fragment> : inner);
    } else if (value === undefined) out.push(m[0]);
    else if (typeof value === "number") out.push(formatNumber(value));
    else if (typeof value === "function") out.push(<Fragment key={out.length}>{value(name)}</Fragment>);
    else out.push(<Fragment key={out.length}>{value}</Fragment>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length === 1 && typeof out[0] === "string" ? out[0] : <>{out}</>;
}

export function formatDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(INTL_TAG[current], { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export function formatDateTime(iso: string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(INTL_TAG[current], options);
}

let serverPatterns: { re: RegExp; to: string }[] | null = null;

/**
 * DevForge's API answers in English (its logs and API clients stay in one language). The interface translates
 * the messages it shows; one it does not know stays in English.
 */
export function translateServerMessage(message: string): string {
  const table = loaded.get(current)?.serverMessages;
  if (!table) return message;
  const exact = table[message];
  if (exact !== undefined) return exact;
  serverPatterns ??= Object.entries(table)
    .filter(([from]) => /\{\d\}/.test(from))
    .map(([from, to]) => ({
      re: new RegExp(`^${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{(\d)\\\}/g, "(?<p$1>[\\s\\S]*?)")}$`),
      to,
    }));
  for (const { re, to } of serverPatterns) {
    const m = re.exec(message);
    if (m) return to.replace(/\{(\d)\}/g, (_, i: string) => m.groups?.[`p${i}`] ?? "");
  }
  return message;
}

export interface I18n {
  locale: Locale;
  t: typeof translate;
  rich: typeof rich;
  /**
   * For elements showing content that is still English (lesson text without a translation, track descriptions,
   * quiz questions…) inside a translated interface: lang="en", so screen readers switch voice (WCAG 3.1.2).
   */
  contentLang: "en" | undefined;
}

export function useI18n(): I18n {
  const locale = useSyncExternalStore(subscribe, getLocale, getLocale);
  return useMemo(() => ({ locale, t: translate, rich, contentLang: locale === "en" ? undefined : "en" }), [locale]);
}

/** Shorthand when a component only needs t(). It still re-renders on a language switch. */
export function useT(): typeof translate {
  return useI18n().t;
}
