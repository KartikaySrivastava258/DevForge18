# Changelog

All notable changes to DevForge 18. Dates are UTC. The project follows [Semantic Versioning](https://semver.org/); the content (`content/`) is versioned per item with `content_version`.

## [1.1.1] — 2026-11-29

Fixes for the known problems at the end of v1.1. Each fix comes with a test that fails on the old content or code. Details and evidence are in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md), under "Found during v1.1, fixed in v1.1.1".

### Fixed

- **PostgreSQL migrations figure:** it now names the file the lesson creates, `002_add_category_to_products.sql`, and the panel is wide enough for it. A new check that every file name a lesson's figures show appears in that lesson also found and fixed the Redis cache-aside figure (`app.py` → `courses.py`).
- **Kubernetes lessons 4–8:** they said they continue on the first lesson's cluster, which later lessons delete, and they cited that lesson by a wrong title. They now say how to get the cluster back, which is what the tests do. The same title fix is made in two labs.
- **Phone width (390 px):** no page scrolls sideways any more, in English or Hindi. Wide tables scroll in their own focusable box, and form fields, quiz output and long links fit. Signed-in pages fit too.
- **Airflow components figure:** now shows the execution API connection between workers and the API server, as in Apache Airflow 3.4.0's architecture documentation.
- **Wording in two lessons:**
  - Git's `branch -d` rule now matches the Git documentation.
  - The Redis streams lesson no longer suggests exactly-once delivery.

### Tests added

- `scripts/lib/figure-names.test.ts`
- `scripts/lib/lesson-continuity.test.ts`
- `e2e/layout.test.ts`: 23 page types at phone width in two languages; figure text inside its boxes at every step of every lesson.

### Known limitations (unchanged)

These are **not done**:

- Hindi for the remaining 12 tracks (87 lessons) and for labs, quizzes, projects, simulation content, the glossary and cheat sheets.
- A native-speaker review of all Hindi text, which is a machine draft.
- Verified videos.

## [1.1.0] — 2026-11-29

Learning-experience release (REMAINING_WORK.md section 10, owner's order of 2026-11-28). Evidence is in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md), section "v1.1".

### Added

- **Every "How it works" section has a step-through.** That means 134 of 134 lessons, and the build now requires one. 108 of them animate what travels (requests, messages, commits, jobs) with `data-move`. The animation runs only on a step the learner starts, never under reduced motion, and the step captions remain the text alternative. `npm run media:coverage` reports per track: lessons, sections with figures, step-throughs and animations.
- **Videos (infrastructure):** a lesson can list up to three videos that a person has watched in full. Each records who watched it and when, its captions, and a text summary. The player loads from youtube-nocookie.com only after the learner presses Play. The CSP gains `frame-src` for that one origin only once a video exists. **No videos are added yet:** each needs a person to watch it first.
- **Glossary:** 169 terms across the 18 tracks.
  - Every definition quotes its lesson word for word, and the build checks it.
  - In lessons, the first use of each term is an accessible toggletip (keyboard, Escape, hover with delay, WCAG 1.4.13).
  - There is a `/glossary` page.
- **Notes per lesson:** private to the learner. Teachers and admins cannot read them. Notes are included in the data export and deleted with the account.
- **Cheat sheets per lesson:** generated from the lesson (idea, commands from its executed blocks, common mistakes), printable and saved as PDF from the browser, optionally with the learner's note.
- **Hindi:**
  - **Interface:** fully translated (about 1,300 messages) with an in-house i18n layer and no new dependency ([ADR 0012](docs/adr/0012-in-house-interface-translations.md)). A language switch sits in the header, or in the menu on phones. It sets `<html lang>`, and English content inside the Hindi interface is marked `lang="en"`. Server error messages are shown in Hindi.
  - **Lessons:** 47 lessons in Hindi, covering Docker, Git and GitHub, Kubernetes, PostgreSQL, Redis and Nginx, with 53 translated figures.
    - The build keeps every code block, inline code, link, figure and heading level identical to English, so the commands are the ones CI runs.
    - The self-check explains answers in Hindi.
  - **Review status:** all Hindi text is a **machine draft that no Hindi-speaking reviewer has checked yet**, and the site says so. English stays authoritative.
- **Maintenance:** a monthly scheduled workflow runs the full CI suite and the link check, and opens a pinned-version review issue with every pin, the files that use it and its official release page (`npm run maintenance:pins`).

### Fixed

- **Lesson runs leaked Docker anonymous volumes and built images**, about 2.2 GB a full run. The runner now removes only what it created.
- **The link check counted GitHub's throttling as broken links.** It now sends at most two requests per host at a time and retries 429, 502, 503 and 504.
- **Three figures were inaccurate:** Redis cache-aside, Kafka replication, and the alt text of the Git pull-request flow.
- **Phones:** header buttons could overlap or wrap. A quiz with long command output made the page scroll sideways, because a fieldset grows to fit its content.

### Not in this release

- Hindi lessons for the other 12 tracks (87 lessons) are shown in English with a note in Hindi. Glossary tooltips, cheat sheets, search, labs, quizzes, projects and simulation content are also still English in the Hindi interface (marked `lang="en"`). The translation layer and its checks are ready for them (`npm run translations -- status`).

## [1.0.0] — 2026-11-28

The first release: all 18 tracks complete, with college features. Evidence for every item below is in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) (section "v1.0 release checklist").

### Learning content

- **18 tracks** (Git and GitHub, Docker, Kubernetes, PostgreSQL, Terraform, GitHub Actions, Prometheus and Grafana, LangChain and LlamaIndex, Redis, Apache Kafka, Jenkins, Jira, Postman, Nginx, OpenTelemetry, Apache Airflow, n8n, MLflow), each with a plain-language explanation, its place in a system architecture, a curriculum by level and official resources.
- **134 lessons** (54 beginner, 43 intermediate, 37 advanced) with objectives, figures, expected output and a server-graded self-check. The commands in 132 lessons are run against the real tools by the test suite and in CI, and their output is compared; the 2 lessons about the hosted Jira service are checked against Atlassian's documentation and say so.
- **135 figures**, 22 lessons with step-through diagrams. Track pages group lessons by level with completion ticks.
- **19 simulations**, at least one per track, with challenges verified by replaying the learner's actions on the server; each is labelled as a simulation and states what it simplifies. The Nginx location matcher, the PostgreSQL isolation timeline and the Redis eviction policies are compared with the real servers in CI. A Postman **request playground** sends real requests to the learner's own DevForge API, with an allowlist and explanations of errors.
- **48 labs** (29 local with check scripts, 17 simulation, 2 read-through graded on the server); every other practice item on a track page links to the executed lesson or CI-checked project that does it.
- **18 quizzes** (230 questions, six question types) graded on the server.
- **54 mini-projects** with stories, acceptance criteria, rubrics, starter files, hints and a faculty-only solution; every acceptance check fails on the starter and passes on the solution in CI.
- **7 capstones** (A–G), **17 integrations** between tracks, **10 reference architectures** with learner decision records.
- **36 case studies** (every claim with a verbatim quote, its source and the date checked) and **88 alternatives** with licences, plus the vector stores used with LangChain (pgvector, Qdrant, Weaviate, Chroma) listed separately.
- **8 learning paths**, search with typo tolerance, an interactive system map and a relationship graph.

### Platform

- Accounts and sessions (scrypt, hashed session tokens, CSRF defence), roles (student, faculty, admin), progress, bookmarks, dashboard.
- **For colleges:** cohorts with join codes, assignments with due dates, submissions reviewed against rubrics, opt-in public portfolios, certificates that anyone can verify, data export and account deletion.
- **Admin screens** (roles, disable/enable, audit log) and a **content editor** for faculty that opens GitHub pull requests.
- **Rate limits for shared networks:** per signed-in user (600 requests a minute, the main abuse guard) and per address (6,000 a minute, sized for a classroom behind NAT), both configurable; optional shared counters in Redis.
- OpenTelemetry tracing of DevForge itself (optional), Prometheus metrics, structured logs.
- Docker Compose deployment behind Nginx, read-only containers, images pinned by digest; backups with an integrity check.
- Dark and light themes, keyboard navigation, mobile layout, reduced motion; a strict Content Security Policy unchanged since the first commit.

### Verification

- Unit, API and browser tests; an automated accessibility audit (axe) of every page type in both colour schemes (80 audits) and a manual screen-reader pass with Orca (20 of 20 items); a crawler that fails on any dead internal link; an upgrade test from two older versions and a backup-and-restore test; a Compose and Nginx smoke test; a k6 load test (nightly).
- An authorization review of every endpoint added since the first version, with tests that another user cannot read or change someone else's data ([docs/security.md](docs/security.md#endpoint-authorization-review-v10-2026-11-28)).

### Known limitations

- One app instance per database (SQLite); needing more than one app server is the trigger for the PostgreSQL adapter ([ADR 0002](docs/adr/0002-database.md)).
- The manual screen-reader pass (20 of 20 items pass) used Orca 46.1 with Firefox 161 only; NVDA, VoiceOver and TalkBack have not been tried. Orca 46 prints an internal error on some lists, which is an Orca bug, not invalid markup ([docs/accessibility.md](docs/accessibility.md#orcas-internal-errors-an-orca-bug-not-a-devforge-problem)).
- See [README, "Known limitations"](README.md#known-limitations).
