# Translations

DevForge 18 is written in English, and the English text is authoritative. Hindi is the first translation (v1.1).
The interface is translated first, then the lessons (REMAINING_WORK.md §10).

## Review status

The Hindi text was drafted by a machine (Claude). No Hindi-speaking reviewer has checked it yet, and learners are told so:

- **Interface:** the footer says the Hindi interface is an unreviewed machine draft and that English is authoritative. The status lives in `web/src/i18n/hi/index.ts` (`status`).
- **Lessons:** each translated lesson says the same at the top and links to the English lesson. The status is in the lesson's front matter (`status`, `reviewed_by`, `reviewed_on`).

A reviewer who has checked the text records their name and the date. The build refuses `reviewed` without both.

## Interface

- **Where the messages live:** `web/src/i18n/en/<namespace>.ts` (the source) and `web/src/i18n/hi/<namespace>.ts`, read through `web/src/lib/i18n.tsx` (`useI18n()`, `t()`, `rich()`). No library is used; see [ADR 0012](adr/0012-in-house-interface-translations.md).
- **Choosing the language:** with the button in the header, which is labelled with the other language's own name. The choice is stored in `localStorage` (`df-lang`), sets `<html lang>` before the first paint (`web/public/theme-init.js`), and is never sent to the server. The default is English: DevForge does not guess from the browser, because English is the reviewed text.
- **English content in the Hindi interface:** content without a Hindi version (track descriptions, quizzes, labs, projects, simulation scenarios and their state descriptions, the glossary) stays in English. Its element is marked `lang="en"`, so screen readers switch voice (WCAG 3.1.2). In components this is `contentLang` from `useI18n()`.
- **Server messages:** the API answers in English, which keeps its logs and API clients in one language. The interface translates the messages it shows, using `web/src/i18n/hi/server-messages.ts`. A message it does not know is shown in English.
- **Checks:** `scripts/lib/i18n.test.ts`, which runs with `npm test`:
  - Hindi has exactly the English keys, with the same `{placeholders}` and `<tags>`, and every message that has words is translated.
  - No interface text is written directly in `web/src`. The scanner, `scripts/lib/i18n-scan.ts`, flags JSX text, text attributes and prose strings. Names and commands are marked with an `i18n-ignore` comment.
  - Every message the server can send has a Hindi entry.
  - The e2e tests (`e2e/i18n.test.ts`) switch the language, check `<html lang>`, persistence and focus, and run the axe audit on Hindi pages.

### Writing messages

- **Placeholders:** `{name}` for values. Plurals are written `{ one, other }` and chosen by `count` (`Intl.PluralRules`). Links and emphasis inside a sentence are written `<tag>text</tag>` and passed to `rich()`. Sentences are never assembled from fragments, because word order differs between languages.
- **Numbers and dates:** use `formatNumber`, `formatDate` and `formatDateTime` from `i18n.tsx`. Hindi uses `hi-IN`, which keeps international (Latin) digits, as Indian government and technical writing usually do.

## Hindi style

- **Register and spelling:** formal आप. Standard spelling per the Central Hindi Directorate (केंद्रीय हिंदी निदेशालय): anusvara for nasal clusters, as in हिंदी, संबंध and अंत. Use the पूर्ण विराम (।) at the end of sentences; `?` and `!` stay as they are.
- **Left in Latin script, unchanged:**
  - product, tool, file, command, flag, key, field and API names (Docker, `git commit`, `kubectl`, `--force`, `Dockerfile`, `HEALTHCHECK`);
  - HTTP methods and status codes;
  - anything the learner types or sees in a terminal.
- **Common IT words:** where Hindi speakers use the English word, it is transliterated, not replaced by a coined Hindi word: सर्वर, कंटेनर, इमेज, कोड, लॉग, क्लस्टर, नेटवर्क, डेटाबेस, क्वेरी, कैश, ब्रांच, कमिट, पाइपलाइन, टोकन.
- **Fixed interface terms**, so that every page uses the same word:

| English | Hindi | English | Hindi |
|---|---|---|---|
| track | ट्रैक | lesson | पाठ |
| lab | लैब | quiz | क्विज़ |
| project | प्रोजेक्ट | capstone | कैपस्टोन |
| simulation | सिमुलेशन | challenge (simulation) | चुनौती |
| learning path | सीखने का पथ | cohort | कोहॉर्ट |
| assignment | असाइनमेंट | review (peer) | समीक्षा |
| rubric | रूब्रिक | certificate | प्रमाणपत्र |
| portfolio | पोर्टफ़ोलियो | dashboard / my progress | मेरी प्रगति |
| glossary | शब्दावली | cheat sheet | चीट शीट |
| bookmark / save | बुकमार्क / सहेजें | notes | नोट्स |
| sign in / sign out | साइन इन करें / साइन आउट करें | account | अकाउंट |
| student / learner | विद्यार्थी | teacher (faculty) | शिक्षक |
| administrator | एडमिन | content editor | सामग्री संपादक |
| step-through | चरण-दर-चरण | step / next / previous | चरण / अगला / पिछला |
| play / pause / reset | चलाएँ / रोकें / रीसेट करें | beginner / intermediate / advanced | शुरुआती / मध्यम / उन्नत |
| prerequisites | पूर्व-आवश्यकताएँ | learning objectives | सीखने के उद्देश्य |
| self-check | स्वयं जाँचें | resources | संसाधन |
| expected output | अपेक्षित आउटपुट | try again | फिर से कोशिश करें |
| loading | लोड हो रहा है | error | त्रुटि |

## Lessons

- **Files:**
  - `content/translations/<language>/lessons/<track>/<lesson>.md` holds the lesson in that language.
  - `content/translations/<language>/media/<track>/<name>.yaml` holds a figure's alt text, caption and, for a step-through, its title and step captions.
  - Text inside the SVGs stays English. These are mostly names and short labels, and the translated alt text and step captions are the text alternative.
- **Front matter:**
  - The translation record: `lesson`, `track`, `language`, `status` (`machine-draft` or `reviewed`), `translated_by`, `translated_on`, `reviewed_by` and `reviewed_on`. The reviewer fields are required for `reviewed` and forbidden otherwise.
  - `translates_version`: the English `content_version` the translation was made from.
  - The translated `title`, `learning_objectives` (as many as in English) and `self_check`, which keeps the English question ids and option ids in order. Answers are not repeated: grading uses the English answer key.
- **The same rules as English, plus exact copies** (`scripts/lib/translations.ts`; the build fails otherwise). The translation must keep the following exactly as in English:
  - every code block, including run blocks and expected output, so the commands are still the ones CI executes;
  - every inline code span, in any order;
  - every link target, in any order;
  - every figure, step-through and simulation, in order;
  - the heading levels and the tables' shapes.

  Headings get the English ids, so `#how-it-works` works in both languages. Prompts, explanations, objectives, the title, figure alt text and captions must be in the target script.
- **When the English lesson changes:**
  - A translation that still matches its structure is shown marked out of date, with a link to the English lesson.
  - One that no longer matches is left out with a warning, and learners see the English lesson.
  - English edits are never blocked by a translation.
  - A figure translation records a `source_hash` of the English words. When they change, the figure shows its English words again (marked `lang="en"`) until the translation is updated.
- **In the build's HTML:** a translated lesson's copy buttons, "Expected output", figure and simulation chrome are in its language (`scripts/lib/render-labels.ts`). Code is marked `lang="en"`.
- **Not translated yet** (the English versions are shown, marked `lang="en"`):
  - glossary toggletips: definitions quote the English lessons word for word;
  - cheat sheets: generated from the English lesson;
  - search;
  - labs, quizzes, projects and simulations.
- **API:**
  - `GET /api/lessons/:id` lists `translations` (language, status, out of date).
  - `GET /api/lessons/:id/translations/:language` returns the translated lesson, without answers.
  - `POST /api/lessons/:id/check` takes `language` and explains correct answers in it.
- **Tools:**
  - `npm run translations -- status` prints coverage per track.
  - `npm run translations -- figure <track>/<name>` prints a figure's English words and the `source_hash` to record.
