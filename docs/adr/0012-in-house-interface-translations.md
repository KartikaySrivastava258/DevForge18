# ADR 0012: In-house interface translations

- **Status:** accepted
- **Date:** 2026-11-29

## Context

v1.1 adds a Hindi interface, followed by Hindi lessons (REMAINING_WORK.md §10). The interface has about 1,300 strings in 68 files. A new runtime dependency needs an ADR, and the CSP must stay strict.

The options:

1. **An i18n library (i18next with react-i18next, FormatJS/react-intl, Lingui).**
   - Mature, with ICU message syntax, extraction tools and plural rules.
   - Costs a new runtime dependency, often 15–40 KB minified, and its own update and audit cycle.
   - Several (Lingui, FormatJS) work best with a Babel or SWC macro, which our esbuild build doesn't have.
2. **In-house, built on the browser's `Intl`.**
   - `Intl.PluralRules`, `NumberFormat` and `DateTimeFormat` already cover plurals, numbers and dates for `hi-IN`.
   - What remains is a key lookup, `{placeholder}` substitution and `<tag>` markup mapped to React elements: about 200 lines.

## Decision

Option 2: `web/src/lib/i18n.tsx`.

- **Catalogues:** typed TypeScript objects, one file per namespace in `web/src/i18n/<locale>/`. The type system rejects a missing or extra key in a translation.
- **Checks:** a test checks placeholders, tags, that every message is actually translated, and that the server's messages are covered. A source scanner (`scripts/lib/i18n-scan.ts`, using the TypeScript compiler that is already a dev dependency) fails the build on interface text written outside the catalogues.
- **Loading:** non-English catalogues are loaded with `import()` (esbuild code splitting) before the first render, so English visitors download nothing extra and Hindi visitors see no flash of English.
- **Message syntax:** deliberately small: `{name}`, `{ one, other }` plurals chosen by `count`, and non-nested `<tag>…</tag>`. If later languages need gender, selects or nested markup, revisit this ADR; ICU MessageFormat via FormatJS is the likely replacement.

## Consequences

- No new dependency, no CSP change, and no build plugin.
- Translators edit TypeScript files. A typo shows up in `npm run typecheck:web` or `npm test`, not at run time.
- The scanner is heuristic, so a bare lowercase single-word string outside JSX can slip past it. The e2e tests switch the language on the main pages as a second check.
