# Content authoring guide

Content is the product. A beautiful page with a wrong command teaches the wrong thing. This guide defines the bar every track, lesson and resource must meet before it is merged.

## Accuracy rules (non-negotiable)

1. **Never invent** commands, flags, outputs, version numbers, resources, video titles, durations or company deployments.
2. **Verify against current official documentation** and record the review date (`last_reviewed`). If something is version-sensitive, say which version you checked.
3. **Mark uncertainty** instead of guessing. If you are not sure, leave it out or open an issue.
4. **Company claims** (case studies) need a reliable public source supporting that exact claim. Separate *confirmed* facts from *inferred* or *illustrative* architecture, and label student designs "inspired reference architecture".
5. **Videos** may be added only after a person has watched them and confirmed the title, creator, duration, captions and URL. Always provide a text alternative.
6. **Simulations** must be labelled as simulations.
7. **Safety:** commands must be safe on a student laptop; warn before anything destructive and explain how to undo it. Never ask learners to paste real credentials.

## Link verification

Every resource has `verification: { status: unverified | verified | broken, checked_on }`. The weekly *Link check* workflow reports reachability; a person then confirms the page is the right, current resource and sets `status: verified` with `checked_on`. The build rejects `verified` without a date. The UI shows "Link not yet verified" until then.

## Fast workflow

1. `npm run new:lesson -- <track> <id>` (or `npm run new:lab -- <track> <id> [local|simulation|read-through]`) creates the file with schema-shaped front matter, the standard sections and a figure script stub. The build refuses any file that still contains `TODO(scaffold)`.
2. Reuse the track's notes in `docs/research/<track>.md` (versions, sources, checked facts); add to them rather than researching again.
3. Draw the figure in `scripts/figures/<track>/<name>.py` (helper: `scripts/figures/figlib.py`) and run it with `python3`; it writes the SVG and its alt-text sidecar.
4. Commit, then `npm run ci:record -- <id>` records the lesson in CI (all services and tools, fast downloads) and applies the result to your working tree; review it with `git diff` and commit. Recording locally (`npm run lessons:record`) still works when the tools are installed.
5. A lesson that fails intermittently: `npm run lessons:stress -- <id>` runs it repeatedly with every CPU core busy. When a lesson stops early, the report includes the state and last log lines of its containers.
6. Dates are UTC (as in CI): `last_reviewed` and `checked_on` cannot be later than today in UTC.
7. Content ages: anything whose `last_reviewed` is more than 12 months before today (UTC) makes `npm run content:build` print a warning (a warning annotation on the file in GitHub Actions) and is listed under "Reviewed more than 12 months ago" by `npm run content:audit`. Check it against current documentation, re-record executed lessons, then update `last_reviewed` (and `content_version` if the content changed).

- `npm run new:quiz -- <track> <id>` and `npm run new:project -- <track> <id> [level]` scaffold a track quiz (all six question types are documented in `content/quizzes/git-github/git-github-quiz.yaml`) and a mini-project with `starter/` and `solution/` folders.
- **Mini-project checks.** A project can ship `content/projects/<track>/<id>/check.sh`, which takes the learner's
  folder as its only argument, prints `PASS: …` or `FAIL: …` per acceptance criterion and exits non-zero if any
  fails. Declare the tools it needs in `check_needs` (git, python3, node, docker). `scripts/lib/projects.test.ts`
  runs it on a copy of the starter (must fail, with at least one `FAIL`) and of the solution (must pass). Git
  history cannot be stored as files, so a solution may include `prepare.sh`: the test runs it inside the copied
  solution (it is not copied in itself) with `STARTER_DIR` pointing at a pristine starter, and it should replay
  the learner's commits from the starter and end with a `diff -r` against the solution files. See the three
  `git-github` projects. A starter must never include `prepare.sh`.

## Labs listed on the track page

Each entry under `labs:` in `track.yaml` has one of three statuses:

- `available` with `lab: <id>` — the lab page `content/labs/<track>/<id>.md` exists; `level` and `mode` must match it.
- `covered` with `lesson: <id>` or `project: <id>` — no separate lab, because an **executed** lesson (its run
  blocks do the lab's task) or a mini-project **with `check.sh`** already makes the learner do it. The track
  page links there and says "Practised in the lesson …" or "Practised in the project …". A covered entry has no
  `mode` (it is not a lab), and its `level` is the lesson's or project's. Read the lesson or project before
  mapping — a similar title is not coverage. To point at another track's item, add `in_track: <slug>` and a
  `why:` sentence. Example:
  `- { title: "Expose it with a Service", level: beginner, status: covered, lesson: kubernetes-services-and-rollouts }`
- `planned` — not written yet; shown as "Planned" with no link.

The build checks all of this (`scripts/lib/content-loader.ts`, tests in `content-loader.test.ts`).

## Executable lessons

When the tool can run in CI (Git today; more tools as CI services are added), make the lesson **executable**:

- Write runnable commands in a ```` ```bash run ```` fence, and the output the learner should see in a ```` ```text output ```` fence directly after it. The site labels output fences "Expected output".
- Set `verification: { method: executed, details: … }` in the front matter. The build rejects `executed` lessons without run blocks, and `docs-checked` lessons that contain them.
- `npm test` runs every run block in order, in one bash session, inside a temporary directory with an isolated `HOME`, `TZ=UTC` and fixed commit dates (so Git commit IDs are reproducible). Executed prerequisite lessons run first, because learners continue from them — unless the lesson sets `starts_fresh: true`, meaning its commands build everything they need from nothing (own containers, folders and data); then nothing is replayed, which keeps long tracks fast and proves the lab is self-contained. Any difference between real and documented output fails the build.
- Wildcards: `…` inside a line matches any text on that line (use it for paths); a line containing only `…` matches any number of lines. Use them sparingly — exact output teaches better.
- For a command that is supposed to fail, write ```` ```bash run fails ````.
- Blocks run with `set -e` and `set -o pipefail`. Never pipe into `grep -q`: it exits at the first match, the command before it can die of SIGPIPE, and the pipeline fails although the text was found (a wait loop then never breaks). Write `cmd | grep pattern > /dev/null` instead; the build rejects `| grep -q`.
- **SQL**: a ```` ```sql run ```` block is sent to `psql` (`-X -v ON_ERROR_STOP=1`) against a throwaway database created for that run and dropped afterwards. Expected output is what a learner sees in an interactive psql session: command tags such as `CREATE TABLE` and `INSERT 0 3`, result tables, and `ERROR:`/`DETAIL:` lines. The one normalisation is removing the `psql:<stdin>:N:` prefix psql adds to errors only when reading a script. SQL tests run when a server is reachable through the standard `PGHOST`/`PGUSER`/`PGPASSWORD` variables; CI provides PostgreSQL 16 as a service.
- **HTTP** (Postman track): lessons use `curl` against `$API`. The test suite starts a real DevForge server with an empty in-memory database in a separate process (it must not share the runner's blocked event loop) and sets `API` to its address. Learners set `API=http://localhost:8080` for their own copy. Use `…` for values that change per request (request IDs, dates, generated IDs). Postman UI steps are not executable: say so in `verification.details`.
- **Redis**: a ```` ```redis run ```` block is piped to `redis-cli --no-raw` (default host and port), which keeps the interactive format learners see (`(integer) 1`, `"value"`, `(nil)`); bash blocks may call `redis-cli` directly (use `--raw` in scripts). Every Redis lesson run starts with `FLUSHDB`, so Redis lessons run **only** with `DEVFORGE_REDIS_TEST=1` against a throwaway server — CI sets it; never set it against a Redis that holds real data. The runner refuses Redis lessons without this opt-in.
- **Nginx**: lessons run Nginx as the current user with a per-lesson prefix (`nginx -p "$PWD" -e error.log -c nginx.conf`), on port 8088, with every temp path set inside the lab folder (Debian/Ubuntu builds otherwise use `/var/lib/nginx`, which an unprivileged user cannot create). The runner's exit trap stops any Nginx a failed lesson left running. Lessons after the first proxy to a practice DevForge server on 127.0.0.1:8080, the address learners use.
- **Docker**: lessons use plain `bash run` blocks calling `docker`. They create and force-remove containers and volumes with fixed names, so they run only with `DEVFORGE_DOCKER_TEST=1` on a disposable Docker engine (CI sets it); the test and record commands refuse otherwise. Pin image tags (`nginx:1.27-alpine`, `alpine:3.20`) so output stays reproducible, and add a short, explained `sleep 1` after starting a server container before requesting from it.
- **GitHub Actions workflows**: show workflows in ```` ```yaml workflow ```` fences, or create them in run blocks with `cat > .github/workflows/<name>.yml <<'EOF'`. Every one is validated by `scripts/lib/workflow-check.ts` (structure, pinned `uses:`, declared `permissions`, no `${{ github.event… }}` inside `run:`). A deliberately bad example uses ```` ```yaml workflow invalid ````; the test then requires it to be flagged for its rules, not for a YAML parse error. Check current action major versions before writing (they move: `actions/checkout` reached v7 in 2026).
- **Jenkinsfiles**: show them in ```` ```groovy jenkinsfile ```` fences or create them in run blocks with `cat > Jenkinsfile <<'EOF'`; every one is checked by `scripts/lib/jenkinsfile-check.ts` (pipeline/agent/stages structure, stages that do something, no hard-coded secrets in `environment`, no credential inside a double-quoted Groovy string). Bad examples use ```` ```groovy jenkinsfile invalid ```` and must be flagged for their rules, not for being malformed. Lessons that run Docker commands are gated by `DEVFORGE_DOCKER_TEST=1`; slow servers such as Jenkins get a longer runner time limit.
- **Terraform**: lessons use the `hashicorp/local` provider (no cloud account), `-no-color`, and `…` for output that varies between versions (timings, provider attribute lists, update notices); summary lines such as `Plan: 1 to add, 0 to change, 0 to destroy.` are checked exactly. CI installs a pinned, checksum-verified Terraform.
- **Prometheus and Grafana**: lessons run the official binaries (`prometheus`, `promtool`, `grafana server --homepath "$GRAFANA_HOME"`) in the background with `&`, save the PID, and wait for a condition (`/-/ready`, `/api/health`, or a PromQL comparison) instead of sleeping. The runner stops background jobs in its cleanup trap. Sort query results (Prometheus does not promise an order) and use `…` for timestamps and timing-dependent values. CI installs pinned, checksum-verified archives and sets `GRAFANA_HOME`.
- **OpenTelemetry**: lessons run the official `otelcol` and `jaeger` binaries the same way (background, PID file, wait for "Everything is ready" or an API answer). Node.js examples are CommonJS (`.cjs`) so `node --import ./instrumentation.mjs` instruments them without a loader hook; install SDK packages with exact versions (`--save-exact`). Stop instrumented services before the Collector, and wait for them to exit, so their final export succeeds and their ports are free for the next lesson.
- **Kafka**: lessons run the official `apache/kafka` image pinned by digest and call its tools through a `kafka` shell function (`docker exec`), so they are gated like Docker lessons — including lessons that only continue from one. From lesson 4 on, each lesson starts fresh: a broker on the `devforge-kafka-net` network advertising `kafka:9092`, and clients in their own containers (`client` function), so a paused or stopped broker does not take the client with it. Use the current flags (`--reader-property`, `--formatter-property`, `--command-property`), sort output that spans partitions, and wait for consumer groups to settle before describing them.
- **Airflow**: lessons run the official `apache/airflow` slim image pinned by digest as `airflow standalone` (gated like Docker lessons), mount `dags/` into it, and use the REST API with a token from `/auth/token`. Wait for things to happen — the API to answer, a new DAG to be parsed, a run to finish — never for a fixed time, and filter JSON with `grep -o` so output is stable (run IDs and timestamps vary).
- **MLflow**: lessons run the official `ghcr.io/mlflow/mlflow` image pinned by digest (gated like Docker lessons) and feed Python scripts to it with `docker exec -i … python -`. Fix data and seeds, print metrics rounded, and set `MLFLOW_SUPPRESS_PRINTING_URL_TO_STDOUT=true`, `MLFLOW_LOGGING_LEVEL=WARNING` and `GIT_PYTHON_REFRESH=quiet` so output does not contain run IDs, timestamps or warnings.
- **LangChain + LlamaIndex**: lessons run in a pinned `python:3.12-slim` container with exact package versions and never call a real model: use fake chat models, `MockLLM` and hand-made embeddings labelled as teaching models. Real-model examples are prose only (they need the learner's key and cost money).
- **n8n**: lessons run the official `n8nio/n8n` image pinned by digest (gated like Docker lessons), write workflows as JSON and load them with n8n's CLI (`import:workflow`, `execute --id`, `publish:workflow`). Run the CLI with `N8N_RUNNERS_BROKER_PORT` moved off the server's port, retry imports during start-up, and wait for a published webhook to answer before calling it.
- **Jira** (a hosted service): lessons about Jira's own screens are `docs-checked`, dated, and must not require a Jira site; use Git for anything executable (keys in branches and commits) and the sprint-board simulation for planning and flow. Quote Atlassian's pages where they could be read, and do not attribute general agile practice to Atlassian without a source.
- **Kubernetes**: lessons create a kind cluster pinned by node-image digest; the runner deletes any `kind create cluster --name …` cluster in its cleanup trap. Wait with `kubectl wait` / `kubectl rollout status`, never `sleep`; select Pods by label and count them, because names are random. Gated like Docker lessons.
- **Never type expected output by hand when you can record it.** With the tool available, run `npm run lessons:record -- <lesson-id>` (or `--all`): it rewrites output blocks from real runs, keeps blocks that already match (so `…` wildcards survive), and leaves everything else untouched. Review `git diff` before committing.

### Verification methods

| `verification.method` | Meaning | Shown to learners as |
|---|---|---|
| `executed` | Run blocks reproduce their documented output in the test suite | "Tested commands." |
| `pending` | Run blocks exist and run in CI, but the documented output has not yet been confirmed by a real run (for example, it was written from the documentation where the tool was unavailable) | "Automated test pending." |
| `docs-checked` | No run blocks; checked against official documentation only | "Checked against official documentation." |

To promote `pending` to `executed`: run the lesson against a real server (`npm run lessons:record -- <id>`, or let CI pass), review the diff, then change the method. To try SQL lessons locally:

```bash
docker run --name devforge-pg -e POSTGRES_PASSWORD=devforge -p 127.0.0.1:5432:5432 -d postgres:16
PGHOST=localhost PGUSER=postgres PGPASSWORD=devforge npm run lessons:record -- --all
```

## Figures and step-through diagrams

Every "How it works" section needs a picture (REMAINING_WORK.md §4.2). Figures are SVG files that are validated and inlined at build time ([ADR 0007](adr/0007-inline-svg-figures.md)):

```text
content/media/<track>/<name>.svg          the drawing
content/media/<track>/<name>.yaml         alt, caption, credit, licence (project-content, or a licence plus source_url)
content/media/<track>/<name>.steps.yaml   optional: a step-through over one figure in the same folder
```

- **Static figure:** put `![](media:<track>/<name>.svg)` on a line of its own. The alt text and caption come from the sidecar; Markdown alt text and a quoted title override them for one lesson.
- **Step-through:** write an empty fence ```` ```diagram steps=<track>/<name> ````. In the SVG, `data-step="N"` makes an element appear at step N (and highlights it while N is current); `data-until="M"` hides it after step M. Every step after the first must change the picture, and each step's caption is a full sentence, because the captions are also the text alternative ("All steps as text"). A figure that uses `data-until` can only be shown as a step-through.
- **Animation:** `data-move="dx,dy dx,dy"` on an element that also has `data-step` makes it travel through those offsets (in the figure's units, relative to where it is drawn) into place when the learner moves to its step: a request travelling to a server, a message entering a partition, a Pod being replaced. Up to six offsets. Never combined with `transform` on the same element (wrap it in a `<g>`). Movement is always started by the learner (Next, arrow keys or Play) and lasts about a second. Under reduced motion the element simply appears, so the step-through is the fallback and the captions stay the text alternative. Pause shows the final positions. Use `data-until` to remove a moving marker once its step is over.
- **Every "How it works" section has a step-through** (v1.1, enforced by the build): the process it explains, step by step, with full-sentence captions that restate what the lesson says. `npm run media:coverage` reports figures, step-throughs and animations per track. `node scripts/step-screenshots.ts <track>/<lesson>` (after `npm run build`) captures every step in both themes for checking by eye.
- **Drawing rules** (the build rejects anything else): `svg`, `g`, `defs`, `marker`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `text`, `tspan`; no `style` attributes, scripts, links or images; colours only through the classes listed in `docs/design-system.md`; ids only `a-z0-9-`. Draw arrow heads as `polygon` elements inside the same `g` as their line, so they highlight with it.
- **Size:** design at a `viewBox` about 640 units wide with 12–14 px text. Figures never shrink below 30rem; on phones they scroll sideways inside their frame.
- Keep text in the SVG short (labels, not sentences); explanations belong in the caption and the lesson.
- Check the result in both themes and on mobile (`npm run test:e2e` writes screenshots to `build/screenshots/`).

## Glossary

`content/glossary/<track>.yaml` lists the track's key terms (`GlossaryEntrySchema`). Every definition is **grounded in a lesson**: `source.quote` must appear word for word in that lesson, ignoring `*`, `` ` `` and line breaks. The build fails otherwise, so a definition can only restate what a verified lesson already says.

```yaml
- id: docker-volume                   # unique across the glossary
  term: volume
  aliases: [volumes]                  # other spellings to mark (plurals, abbreviations)
  definition: Storage managed by Docker that keeps data when the container using it is removed.
  source:
    lesson: docker-volumes-and-bind-mounts
    quote: data that must last goes in a volume (storage managed by Docker)
  also_in: [kubernetes]               # optional: mark it in this track's lessons too
```

- In lessons of the term's track (and `also_in`), the **first** use of the term or an alias in ordinary prose becomes a button that shows the definition (a toggletip: click, Enter or hover; Escape closes). Headings, links, bold text and code are never marked. Bold is where a lesson defines a term itself, so a popup there would repeat the sentence next to it.
- A word can belong to one term per track only (the build checks it). That is why terms are limited to their track: a Kafka "commit" is not a Git commit.
- `/glossary` lists every term with its source lesson.

## Cheat sheets

Every lesson has a printable cheat sheet at `/tracks/<track>/lessons/<id>/cheat-sheet` (linked from the lesson header). It is **generated from the lesson** at build time (`scripts/lib/cheat-sheet.ts`), so it never says anything the lesson does not:

- "The idea": the lesson's "The idea in one sentence" section; "You should be able to": `learning_objectives`.
- "Commands from the lesson": the commands its run blocks execute, unchanged, in order, de-duplicated, at most 20. A bash line or a whole SQL statement counts as one command. Setup lines (`cd`, `mkdir`, `echo`/`cat` into files, loops, waits), variable assignments, the lesson's own helper functions, heredoc bodies, inline scripts spanning several lines and lab check scripts are left out. The sheet says how many lines that was.
- "Common mistakes": the lesson's section of that name; "Terms": the glossary terms the lesson marks.

To improve a sheet, improve the lesson: give the "Common mistakes" items a bold first sentence, and keep the commands you want learners to remember in the run blocks rather than inside helper functions. Signed-in learners can add their private note; it is fetched into their own browser only.

## Videos

A video is added to a lesson **only after a person has watched it in full** (REMAINING_WORK.md §4.8), so the lesson never sends learners to a video nobody has checked. In the lesson's front matter (`VideoSchema`, at most three):

```yaml
videos:
  - youtube_id: dQw4w9WgXcQ            # the 11-character id from the watch URL (placeholder shown)
    title: Exact title on YouTube
    creator: The channel or speaker, as shown
    url: https://www.youtube.com/watch?v=dQw4w9WgXcQ
    duration: "12:34"                   # as shown by YouTube
    captions: human                     # human | auto-generated | none, as checked while watching
    watched_by: Name of the person who watched it in full (kept in the repository, not shown to learners)
    watched_on: 2026-12-01
    summary: What the video shows, in your own words, and how it relates to the lesson. Learners who cannot or
      do not watch get the same points from this text.
```

- Prefer official channels (the project, its foundation or its company) and talks published by the conference. Check that what the video shows still matches the version the lesson uses. If it does not, say so in the summary or do not add the video.
- The page shows the summary, the creator, the duration, the captions and the date it was watched. The player loads from `youtube-nocookie.com` only after the learner presses Play, so opening a lesson contacts no third party.
- With no video in the content, the Content-Security-Policy is unchanged. With at least one, it gains exactly `frame-src https://www.youtube-nocookie.com` (`server/src/http/security.ts`, `server/test/videos.test.ts`). The video URL is link-checked like every other link.

## Simulations

A simulation is an interactive teaching model in the browser (REMAINING_WORK.md §4.3, [ADR 0008](adr/0008-simulations-verified-by-replay.md)). It always says it is a simulation and what it simplifies. One per track at least:

```text
shared/simulations/<track>/<model>.ts        pure model: types, init(), step(), invariants, checks, describe()
shared/simulations/<track>/schema.ts         zod schemas for scenarios and actions (server and build only)
shared/simulations/<track>/<model>.test.ts   every action, every invariant, every check; compare with the real tool where possible
shared/simulations/index.ts                  register the model with its schemas
web/src/simulations/<View>.tsx + registry.ts the React view that draws the state and offers the actions
content/simulations/<track>/<id>.yaml        concept, objectives, simplifications, text alternative, scenarios, challenges
```

- **Models are pure and deterministic**: no `Math.random`, dates or I/O, so the server can replay a learner's actions and verify a challenge. Keep model files free of dependencies (they ship to browsers); put zod in `schema.ts`, whose compile-time checks fail if the schema and the model's types differ.
- **Every simplification is listed** in `simplifications`; each one says what the real tool does instead. Where the model's behaviour can be compared with the real tool, test it (the Git model is compared with real Git; the Kubernetes model reproduces the real cluster's stalled rollout from the lessons).
- **Challenges** name a `check` from the model and carry a `solution` (a list of actions). The build replays every solution and fails unless it passes the check, and unless the check fails at the start. Solutions are never sent to browsers.
- **Embed** a simulation in a lesson with an empty fence ```` ```simulation <id> scenario=<scenario-id> ````, usually in a "Try it in the simulation" section before "Common mistakes". It appears on the track page automatically.

## Lesson structure

File: `content/lessons/<track>/<lesson-id>.md`; the id must equal the file name. Use the exemplar `content/lessons/docker/docker-images-vs-containers.md` as the model. A lesson should include, as `##` sections where they apply:

1. **The idea in one sentence** — precise definition.
2. **Explain it like I'm twelve** — an analogy, plus where the analogy breaks.
3. **What problem it solves**.
4. **How it works** — a figure or step-through (see above) and step-by-step flow; beginner, intermediate and advanced depth.
5. **Try it yourself** — labelled local lab or read-through; exact commands; what each flag does; expected output; Windows/macOS/Linux differences; cleanup.
6. **Common mistakes**.
7. **Where this fits in a real system** — connect to other tracks.

Front matter (validated by `LessonMetaSchema`):

```yaml
id: git-first-commits
title: Your first commits
track: git-github
order: 2                       # unique within the track
level: beginner
estimated_minutes: 25
prerequisites: [git-what-and-why]   # lesson ids
learning_objectives:
  - Create a repository and record three commits with clear messages.
resources: []                  # same shape as track resources
self_check:                    # at least 2; test application, not recall
  - id: staging-purpose
    prompt: You edited two files but only want to commit one. What do you do?
    options:
      - { id: a, text: "…" }
      - { id: b, text: "…" }
    answer: b
    explanation: Explain why b is right and why the tempting wrong answer is wrong.
owner: content-team
last_reviewed: 2026-11-25
content_version: 1
```

**Good self-check questions** present a situation ("You rebuilt the image and the container still shows the bug — why?") rather than a definition. The explanation is shown only after a correct answer, so make it teach.

## YAML pitfalls in front matter

A plain (unquoted) YAML value may not contain a colon followed by a space: `explanation: the header reads "Server: nginx"` is parsed as a new key and the build fails. Quote such values with single quotes (`'…'`, doubling any `'` inside). The build reports the file and line.

## Writing style

Plain, active sentences; second person; define a term before using it; one idea per paragraph; sentence-case headings; code in fenced blocks with a language (`bash`, `yaml`, `sql`, `dockerfile`, `python`, `text` for diagrams). Avoid "simply", "just" and "obviously".

## Review checklist

- [ ] `npm run build` passes with no warnings for the file.
- [ ] Every command was run (or checked against official docs) on the stated version.
- [ ] Expected outputs are real, or clearly described as approximate.
- [ ] Destructive steps have warnings and undo instructions.
- [ ] Self-checks test application; explanations teach.
- [ ] Links are official or reputable; verification fields are honest.
- [ ] `last_reviewed` updated; track `content_status` updated if appropriate.
