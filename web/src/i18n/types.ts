/** Types for the message catalogues; kept free of JSX so tests under Node can import the catalogues. */
import type { Catalogue } from "./en/index.ts";

export type Plural = { readonly one: string; readonly other: string };
export type Message = string | Plural;
export type Messages = { readonly [key: string]: Message };
/** A translation of one namespace: the same keys as English, each a string or plural forms. */
export type Translation<T> = { readonly [K in keyof T]: Message };
export type TranslatedCatalogue = { readonly [N in keyof Catalogue]: Translation<Catalogue[N]> };
export type MessageKey = { [N in keyof Catalogue]: `${N & string}.${keyof Catalogue[N] & string}` }[keyof Catalogue];

/** Review status of a translation, shown to learners (docs/translations.md). */
export interface TranslationStatus {
  status: "machine-draft" | "reviewed";
  reviewedBy: string | null;
  reviewedOn: string | null;
}
