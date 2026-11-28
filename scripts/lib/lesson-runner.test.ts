import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dockerTestingEnabled, extractRunBlocks, hasCommand, hasPostgres, lessonNeeds, toolsUsed, usesDocker, outputMatches, pipesIntoQuietGrep, redisTestingEnabled, runLesson, unpulledDockerRunImages, usesHostPostgres, usesNginx, usesPostgres, usesRedis } from "./lesson-runner.ts";
import { splitFrontMatter } from "./markdown.ts";
import { startPracticeServer } from "./practice-server.ts";
import { scopeFromEnv } from "./affected.ts";
import { loadRunnables, shardFilter } from "./runnables.ts";

describe("outputMatches", () => {
  it("compares exactly, ignoring trailing spaces and surrounding blank lines", () => {
    assert.ok(outputMatches("a\nb", "\na  \nb\n\n"));
    assert.ok(!outputMatches("a\nb", "a\nc"));
  });
  it("supports … inside a line and … as a whole line", () => {
    assert.ok(outputMatches("Initialized empty Git repository in …/notes/.git/", "Initialized empty Git repository in /tmp/x/work/notes/.git/"));
    assert.ok(outputMatches("first\n…\nlast", "first\nx\ny\nlast"));
    assert.ok(outputMatches("first\n…\nlast", "first\nlast"));
    assert.ok(!outputMatches("first\n…\nlast", "first\nx\nnot-last"));
  });
});

describe("runLesson", () => {
  it("keeps state between blocks, isolates HOME, and detects mismatches", () => {
    const blocks = extractRunBlocks(
      "```bash run\nmkdir d && cd d\necho hi > f\n```\n```text output\n```\n```bash run\ncat f; echo \"$HOME\" | grep -c devforge-lesson\n```\n```text output\nhi\n1\n```\n```bash run fails\nfalse\n```\n```bash run\necho wrong\n```\n```text output\nright\n```",
    );
    assert.equal(blocks.length, 4);
    const run = runLesson(blocks);
    assert.deepEqual(run.results.map((r) => r.ok), [true, true, true, false]);
  });
  it("reports where an unexpected failure stopped the script", () => {
    const run = runLesson(extractRunBlocks("```bash run\necho before\nfalse\n```\n```bash run\necho never\n```"));
    assert.ok(run.failure?.includes("before"));
    assert.equal(run.results[1]?.ok, false);
  });

  it("on failure in a lesson with a kind cluster, prints the pods and recent events before deleting the cluster", () => {
    const bin = mkdtempSync(join(tmpdir(), "devforge-kindstub-"));
    const stub = (name: string, body: string) => {
      writeFileSync(join(bin, name), `#!/bin/bash\n${body}\n`);
      chmodSync(join(bin, name), 0o755);
    };
    stub("kind", 'echo "kind $*" >> "$(dirname "$0")/calls.log"');
    stub("kubectl", 'case "$2" in pods) echo "default web-1 0/1 ImagePullBackOff";; events) echo "Warning Failed pod/web-1 toomanyrequests";; esac');
    try {
      const run = runLesson(extractRunBlocks("```bash run\nkind create cluster --name stub\nfalse\n```"), { path: `${bin}:${process.env.PATH}` });
      assert.match(run.failure ?? "", /pods:\n\s+default web-1 0\/1 ImagePullBackOff/);
      assert.match(run.failure ?? "", /recent events:\n\s+Warning Failed pod\/web-1 toomanyrequests/);
      assert.match(readFileSync(join(bin, "calls.log"), "utf8"), /^kind delete cluster --name stub$/m, "the cluster is still deleted afterwards");
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe("SQL blocks", () => {
  it("pipe SQL to psql in a throwaway database and strip psql's script-only error prefix", () => {
    // Stub executables stand in for PostgreSQL's tools to test the plumbing (real psql runs in CI).
    const bin = mkdtempSync(join(tmpdir(), "devforge-pgstub-"));
    const log = join(bin, "calls.log");
    const stub = (name: string, body: string) => {
      writeFileSync(join(bin, name), `#!/bin/bash\necho "${name} $*" >> "${log}"\n${body}\n`);
      chmodSync(join(bin, name), 0o755);
    };
    stub("createdb", "exit 0");
    stub("dropdb", "exit 0");
    stub("psql", 'cat; echo "psql:<stdin>:2: ERROR:  example" >&2; exit 3');
    try {
      const blocks = extractRunBlocks("```sql run fails\nSELECT 1;\n```\n```text output\nSELECT 1;\nERROR:  example\n```");
      assert.ok(usesPostgres(blocks));
      const run = runLesson(blocks, { path: `${bin}:${process.env.PATH}` });
      assert.equal(run.results[0]?.ok, true, run.results[0]?.output ?? "no output");
      const calls = readFileSync(log, "utf8");
      assert.match(calls, /^createdb devforge_lesson_/m);
      assert.match(calls, /^psql -X -v ON_ERROR_STOP=1 -P pager=off -d devforge_lesson_/m);
      assert.match(calls, /^dropdb --if-exists devforge_lesson_/m);
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

/** A killed process can linger as a zombie until its parent reaps it; that still counts as stopped. */
function isRunning(pid: number): boolean {
  try {
    const state = readFileSync(`/proc/${pid}/status`, "utf8").match(/^State:\s+(\S)/m)?.[1];
    return state !== undefined && state !== "Z" && state !== "X";
  } catch {
    try {
      process.kill(pid, 0); // no /proc (e.g. macOS): fall back to a signal check
      return true;
    } catch {
      return false;
    }
  }
}

/** Poll for up to three seconds; true once the process has stopped. */
function waitUntilStopped(pid: number): boolean {
  const deadline = Date.now() + 3000;
  while (isRunning(pid)) {
    if (Date.now() > deadline) return false;
    spawnSync("sleep", ["0.05"]);
  }
  return true;
}

describe("cleanup", () => {
  it("detects Nginx lessons and stops a background process even when a later block fails", () => {
    const blocks = extractRunBlocks("```bash run\n# nginx -p \"$PWD\" (simulated)\nsleep 300 & echo $! > nginx.pid\n```\n```bash run\nfalse\n```");
    assert.ok(usesNginx(blocks));
    let pid = 0;
    const run = runLesson([...blocks.slice(0, 1), { index: 1, code: "cat nginx.pid", kind: "bash", allowFail: false, expected: undefined }, { ...blocks[1]!, index: 2 }]);
    pid = Number(run.results[1]?.output.trim());
    assert.ok(pid > 0, "captured the background pid");
    assert.ok(run.failure !== undefined, "the failing block stopped the script");
    // kill delivers the signal asynchronously: allow the process a moment to exit before checking.
    assert.equal(waitUntilStopped(pid), true, "cleanup trap killed the background process");
  });
});

describe("background servers", () => {
  it("are stopped by the cleanup trap even when a later block fails", () => {
    const run = runLesson(extractRunBlocks("```bash run\nsleep 300 &\necho $!\n```\n```bash run\nfalse\n```"));
    const pid = Number(run.results[0]?.output.trim());
    assert.ok(pid > 0, "captured the background pid");
    assert.ok(run.failure !== undefined);
    assert.equal(waitUntilStopped(pid), true, "cleanup trap stopped the background job");
  });
  it("toolsUsed finds programs run as commands, not names of files or folders", () => {
    const used = toolsUsed(extractRunBlocks("```bash run\nmkdir prometheus-lab && cd prometheus-lab\npromtool check config prometheus.yml\notelcol --config=x.yaml &\nkill $(cat jaeger.pid)\n```"));
    assert.deepEqual(used, ["promtool", "otelcol"]);
  });
  it("lessonNeeds gives every track one shared answer", () => {
    assert.deepEqual(lessonNeeds("prometheus-grafana", 1), { api: true, apiPort: 0, timeoutMs: 300_000 });
    assert.deepEqual(lessonNeeds("postman", 5), { api: true, apiPort: 0, timeoutMs: 300_000 });
    assert.deepEqual(lessonNeeds("nginx", 2), { api: true, apiPort: 8080, timeoutMs: 60_000 });
    assert.deepEqual(lessonNeeds("nginx", 1), { api: false, apiPort: 0, timeoutMs: 60_000 });
    assert.deepEqual(lessonNeeds("nginx", 3), { api: false, apiPort: 0, timeoutMs: 60_000 }, "location matching needs no API");
    assert.equal(lessonNeeds("kubernetes", 1).timeoutMs, 900_000);
    assert.equal(lessonNeeds("airflow", 3).timeoutMs, 600_000);
    assert.equal(lessonNeeds("mlflow", 1).timeoutMs, 600_000);
    assert.equal(lessonNeeds("langchain-llamaindex", 3).timeoutMs, 300_000);
    assert.equal(lessonNeeds("n8n", 3).timeoutMs, 300_000);
    assert.equal(lessonNeeds("docker", 3).timeoutMs, 300_000);
    assert.deepEqual(lessonNeeds("opentelemetry", 3, "opentelemetry-trace-devforge"), {
      api: true,
      apiPort: 0,
      timeoutMs: 300_000,
      apiEnv: { OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:4318", OTEL_SERVICE_NAME: "devforge" },
    }, "the OpenTelemetry lab traces a DevForge started like the learner's");
    assert.deepEqual(lessonNeeds("opentelemetry", 3, "otel-collector-and-jaeger"), { api: false, apiPort: 0, timeoutMs: 300_000 });
  });
});

describe("docker containers", () => {
  it("started with docker run --name are removed by the cleanup trap even when a later block fails", () => {
    const bin = mkdtempSync(join(tmpdir(), "devforge-dockerstub-"));
    const log = join(bin, "calls.log");
    writeFileSync(join(bin, "docker"), `#!/bin/bash\necho "docker $*" >> "${log}"\n`);
    chmodSync(join(bin, "docker"), 0o755);
    try {
      const run = runLesson(extractRunBlocks("```bash run\ndocker run -d --name devforge-lab -p 127.0.0.1:9092:9092 image:1\n```\n```bash run\nfalse\n```"), { path: `${bin}:${process.env.PATH}` });
      assert.ok(run.failure !== undefined);
      assert.deepEqual(readFileSync(log, "utf8").trim().split("\n"), [
        // The anonymous volumes that exist before the run, so only the run's own leftovers are removed at the end.
        "docker volume ls -q -f label=com.docker.volume.anonymous",
        "docker run -d --name devforge-lab -p 127.0.0.1:9092:9092 image:1",
        // On failure, the trap first lists containers and shows this one's state and recent logs, then removes it.
        "docker ps -a --format     {{.Names}} {{.Status}}",
        "docker inspect -f devforge-lab: {{.State.Status}}, exit code {{.State.ExitCode}}, OOMKilled={{.State.OOMKilled}} devforge-lab",
        "docker logs --tail 25 devforge-lab",
        "docker rm -f -v devforge-lab", // -v: also its anonymous volumes (images such as postgres declare VOLUME)
        // Anonymous volumes the run orphaned (for example through the lesson's own docker rm without -v).
        "docker volume ls -q -f dangling=true -f label=com.docker.volume.anonymous",
      ]);
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });

  it("Compose projects, user-defined networks and named volumes are taken down by the cleanup trap, containers first", () => {
    const bin = mkdtempSync(join(tmpdir(), "devforge-dockerstub-"));
    const log = join(bin, "calls.log");
    writeFileSync(join(bin, "docker"), `#!/bin/bash\necho "docker $*" >> "${log}"\n`);
    chmodSync(join(bin, "docker"), 0o755);
    try {
      const run = runLesson(extractRunBlocks("```bash run\ndocker network create lab-net\ndocker volume create lab-data\ndocker run -d --name c1 --network lab-net image:1\ndocker compose -p lab up -d\n```\n```bash run\nfalse\n```"), { path: `${bin}:${process.env.PATH}` });
      assert.ok(run.failure !== undefined);
      const calls = readFileSync(log, "utf8").trim().split("\n");
      assert.equal(calls[0], "docker volume ls -q -f label=com.docker.volume.anonymous");
      assert.deepEqual(calls.slice(5), [
        "docker ps -a --format     {{.Names}} {{.Status}}",
        "docker inspect -f c1: {{.State.Status}}, exit code {{.State.ExitCode}}, OOMKilled={{.State.OOMKilled}} c1",
        "docker logs --tail 25 c1",
        "docker rm -f -v c1",
        "docker compose -p lab down -v --remove-orphans",
        "docker network rm lab-net",
        "docker volume rm -f lab-data",
        "docker volume ls -q -f dangling=true -f label=com.docker.volume.anonymous",
      ]);
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe("kind clusters", () => {
  it("are deleted by the cleanup trap even when a later block fails", () => {
    const bin = mkdtempSync(join(tmpdir(), "devforge-kindstub-"));
    const log = join(bin, "calls.log");
    writeFileSync(join(bin, "kind"), `#!/bin/bash\necho "kind $*" >> "${log}"\n`);
    chmodSync(join(bin, "kind"), 0o755);
    try {
      const run = runLesson(extractRunBlocks("```bash run\nkind create cluster --name lab\n```\n```bash run\nfalse\n```"), { path: `${bin}:${process.env.PATH}` });
      assert.ok(run.failure !== undefined);
      assert.deepEqual(readFileSync(log, "utf8").trim().split("\n"), ["kind create cluster --name lab", "kind delete cluster --name lab"]);
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe("host PostgreSQL", () => {
  it("is needed for psql, createdb or dropdb run on the host, not inside a container", () => {
    assert.ok(usesHostPostgres(extractRunBlocks("```bash run\ncreatedb shop && psql -d shop -c 'select 1'\n```")));
    assert.ok(usesHostPostgres(extractRunBlocks("```bash run\nterraform init; psql -c x\n```")));
    assert.ok(!usesHostPostgres(extractRunBlocks("```bash run\nsql() { docker exec -i devforge-shop-db psql -X -U shop \"$@\"; }\n```")));
  });
});

describe("pipes into grep -q", () => {
  it("are flagged, because the writer can die of SIGPIPE and fail the pipeline under pipefail", () => {
    assert.ok(pipesIntoQuietGrep("for i in 1 2; do curl -s x | grep -q ready && break; done"));
    assert.ok(pipesIntoQuietGrep("x |grep -qE 'a|b'"));
    assert.ok(!pipesIntoQuietGrep("grep -q ready log.txt && echo ok"), "grep -q on a file has no writer to kill");
    assert.ok(!pipesIntoQuietGrep("curl -s x | grep ready > /dev/null && break"));
  });
  it("really race: the same wait loop fails with grep -q and passes with grep > /dev/null", () => {
    const loop = (grep: string) =>
      runLesson(extractRunBlocks(`\`\`\`bash run\nfound=no\nif seq 1 200000 | ${grep}; then found=yes; fi\necho "$found"\n\`\`\`\n\n\`\`\`text output\nyes\n\`\`\``));
    assert.equal(loop("grep -q '^1$'").results[0]?.ok, false);
    assert.equal(loop("grep '^1$' > /dev/null").results[0]?.ok, true);
  });
});

describe("docker run without a quiet pull", () => {
  const check = (code: string) => unpulledDockerRunImages(extractRunBlocks("```bash run\n" + code + "\n```"));
  const PG = "postgres:16.15-alpine3.23@sha256:8dc5ce2495b2aeafbf033e4be590764f611248e9eb8495b5202170a6afcb64a4";
  it("is flagged: a fresh CI runner prints the download progress, which the expected output does not show", () => {
    // The n8n form lab before the fix: passed where the image was cached, failed on a fresh runner (CI run 46161813498).
    assert.deepEqual(check(`docker run -d --name devforge-form-db --network devforge-form-net \\\n  -e POSTGRES_DB=college \\\n  -v "$PWD/initdb":/docker-entrypoint-initdb.d:ro \\\n  ${PG} > /dev/null`), [PG]);
    assert.deepEqual(check('IMAGE=n8nio/n8n:2.49.6\ndocker run -d --name n8n -p 127.0.0.1:5679:5678 -e A=b "$IMAGE" > /dev/null'), ["n8nio/n8n:2.49.6"]);
    assert.deepEqual(check("docker run -d --name web --health-cmd 'wget -q -O /dev/null http://x/ || exit 1' --health-retries 2 node:22-alpine node /app.js > /dev/null"), ["node:22-alpine"]);
  });
  it("is not flagged when the document pulls, builds or tags the image, or the run's stderr is redirected", () => {
    assert.deepEqual(check(`IMAGE=${PG}\ndocker pull -q "$IMAGE" > /dev/null\ndocker run -d --name db "$IMAGE" > /dev/null`), []);
    assert.deepEqual(check(`for image in "$A" "$B"; do docker pull -q "$image" > /dev/null; done\nA=x:1\nB=y:2\ndocker run --rm "$A"; docker run --rm "$B"`), []);
    assert.deepEqual(check("docker build -q -t app:1 . > build.log 2>&1\ndocker run --rm app:1"), []);
    assert.deepEqual(check('build() { docker build -q -t "$1" . > build.log 2>&1; }\nbuild cake:v1\ndocker run --rm cake:v1'), []);
    assert.deepEqual(check("cat > Dockerfile <<'EOF'\nFROM alpine:3.20\nEOF\ndocker build -q -t a:1 .\ndocker run --rm alpine:3.20 true"), []);
    assert.deepEqual(check("docker run --rm node:22 true > out.log 2>&1\ndocker run --rm node:22 node -v"), [], "the first run's progress went to a file, so the second finds the image");
    assert.deepEqual(check('[ "$(docker run --rm app:1)" = "ready" ] && echo ok\ndocker build -t app:1 .'), []);
    assert.deepEqual(check('digest=$(docker build -q .)\ndocker run --rm "$digest" true'), [], "an image named at run time cannot be checked");
    assert.deepEqual(check('start() { docker run -d --name "$1" "$@" "$PG_IMAGE" > /dev/null; }\nPG_IMAGE=pg:16\ndocker pull -q "$PG_IMAGE" > /dev/null'), []);
    assert.deepEqual(check("# docker run prints the container id\necho 'docker run x'"), []);
  });
});

describe("Docker leftovers", () => {
  it("removes anonymous volumes a lesson orphans and the images it builds", { skip: dockerTestingEnabled() ? false : "needs DEVFORGE_DOCKER_TEST=1 and Docker" }, () => {
    const anon = () => spawnSync("docker", ["volume", "ls", "-q", "-f", "label=com.docker.volume.anonymous"], { encoding: "utf8" }).stdout.trim().split("\n").filter(Boolean);
    const before = new Set(anon());
    // The lesson's own clean-up removes the container WITHOUT -v; postgres declares a VOLUME, so that alone leaks one.
    const md = [
      "```bash run",
      "docker pull -q postgres:16.15-alpine3.23 > /dev/null",
      "docker run -d --name devforge-leak-check -e POSTGRES_PASSWORD=x postgres:16.15-alpine3.23 > /dev/null",
      "docker rm -f devforge-leak-check > /dev/null",
      "printf 'FROM postgres:16.15-alpine3.23\\n' > Dockerfile",
      "docker build -q -t devforge-leak-check-image:1 . > build.log 2>&1",
      "echo done",
      "```",
      "",
      "```text output",
      "done",
      "```",
    ].join("\n");
    assert.equal(runLesson(extractRunBlocks(md)).results[0]?.ok, true);
    assert.deepEqual(anon().filter((v) => !before.has(v)), [], "no new anonymous volume is left");
    assert.equal(spawnSync("docker", ["images", "-q", "devforge-leak-check-image:1"], { encoding: "utf8" }).stdout.trim(), "", "the built image is removed");
  });
});

describe("Redis blocks", () => {
  it("refuse to run without the explicit flush opt-in", () => {
    const blocks = extractRunBlocks("```redis run\nPING\n```");
    assert.ok(usesRedis(blocks));
    assert.throws(() => runLesson(blocks), /Refusing to run a Redis lesson/);
    assert.ok(usesRedis(extractRunBlocks("```bash run\nredis-cli GET x\n```")), "bash blocks that call redis-cli count too");
    assert.ok(usesRedis(extractRunBlocks("```bash run\nv=$(redis-cli GET x)\n```")), "including inside $(…)");
    assert.ok(!usesRedis(extractRunBlocks("```bash run\ndocker run --rm redis:7.4-alpine redis-cli -h cache ping\ndocker exec c redis-cli ping\ncat > compose.yaml <<'EOF'\n      test: [\"CMD\", \"redis-cli\", \"ping\"]\nEOF\n```")), "redis-cli inside a container is not the host's Redis");
  });
  it("flush first, then pipe commands to redis-cli --no-raw", () => {
    const bin = mkdtempSync(join(tmpdir(), "devforge-redisstub-"));
    const log = join(bin, "calls.log");
    writeFileSync(join(bin, "redis-cli"), `#!/bin/bash\necho "redis-cli $*" >> "${log}"\nif [ "$1" = "--no-raw" ]; then cat; fi\n`);
    chmodSync(join(bin, "redis-cli"), 0o755);
    try {
      const blocks = extractRunBlocks('```redis run\nSET greeting "Hello"\n```\n```text output\nSET greeting "Hello"\n```');
      const run = runLesson(blocks, { path: `${bin}:${process.env.PATH}`, allowRedisFlush: true });
      assert.equal(run.results[0]?.ok, true, run.results[0]?.output ?? "no output");
      assert.deepEqual(readFileSync(log, "utf8").trim().split("\n"), ["redis-cli FLUSHDB", "redis-cli --no-raw"]);
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });
});

// Every executed lesson in the repository must still produce exactly the output it shows.
const contentRoot = join(import.meta.dirname, "..", "..", "content");
const { bundle, chainFor, select } = loadRunnables(contentRoot);
// CI runs the executed lessons in parallel jobs: DEVFORGE_LESSON_SHARD="i/n" runs every n-th selected lesson
// starting at the i-th (each replays its own prerequisites, so shards are independent), and "off" skips them in
// a job that checks everything else. On pushes CI also sets DEVFORGE_CHANGED_FILES so only lessons a change can
// affect run (scripts/lib/affected.ts); nightly, on-demand and local runs leave it unset and execute everything.
const shardSetting = process.env.DEVFORGE_LESSON_SHARD ?? "";
const inShard = shardFilter(shardSetting);
const selected = select(scopeFromEnv(process.env.DEVFORGE_CHANGED_FILES));
describe("executed lessons and labs reproduce their documented output", { skip: shardSetting === "off" ? "DEVFORGE_LESSON_SHARD=off (CI runs them in the lesson shard jobs)" : false }, () => {
  const postgresAvailable = hasPostgres();
  const redisAvailable = redisTestingEnabled();
  const dockerAvailable = dockerTestingEnabled();
  for (const lesson of selected.filter((_, index) => inShard(index))) {
    const needsGit = ["git-github", "github-actions", "jenkins"].includes(lesson.track);
    const ownBlocks = extractRunBlocks(splitFrontMatter(readFileSync(lesson.file, "utf8"))?.body ?? "");
    // PostgreSQL lessons, and lessons in other tracks that use a database from bash (e.g. Terraform's pg backend).
    const needsPg = lesson.track === "postgresql" || usesHostPostgres(ownBlocks);
    const needsNginx = lesson.track === "nginx";
    const { api: needsApi, apiPort, timeoutMs, apiEnv } = lessonNeeds(lesson.track, lesson.order, lesson.id);
    const blocksOf = (id: string, track: string) =>
      extractRunBlocks(splitFrontMatter(readFileSync(join(contentRoot, "lessons", track, `${id}.md`), "utf8"))?.body ?? "");
    const chain = chainFor(lesson);
    const setupBlocks = chain.flatMap((id) => blocksOf(id, bundle.lessons.find((x) => x.id === id)?.track ?? lesson.track));
    // A lesson that continues from a Docker lesson replays its docker commands too, so it needs the same opt-in.
    const needsDocker = lesson.track === "docker" || usesDocker([...setupBlocks, ...ownBlocks]);
    const missingTools = toolsUsed([...setupBlocks, ...ownBlocks]).filter((tool) => !hasCommand(tool) || (tool === "grafana" && !process.env.GRAFANA_HOME));
    // The host Redis (redis-cli outside a container); a lesson that runs Redis in Docker needs Docker instead.
    const needsRedis = usesRedis([...setupBlocks, ...ownBlocks]);
    const skip =
      needsGit && !hasCommand("git")
        ? "git not installed"
        : needsPg && !postgresAvailable
          ? "no PostgreSQL server reachable (runs in CI)"
          : needsApi && !hasCommand("curl")
            ? "curl not installed"
            : needsRedis && !redisAvailable
              ? "Redis lessons run only with DEVFORGE_REDIS_TEST=1 and a reachable server (CI)"
              : needsNginx && !hasCommand("nginx")
                ? "nginx not installed (runs in CI)"
                : lesson.track === "kubernetes" && !(dockerAvailable && hasCommand("kind") && hasCommand("kubectl"))
                  ? "Kubernetes lessons need DEVFORGE_DOCKER_TEST=1, Docker, kind and kubectl (CI)"
                : lesson.track === "terraform" && !hasCommand("terraform")
                  ? "terraform not installed (runs in CI)"
                : missingTools.length
                  ? `${missingTools.join(", ")} not installed${missingTools.includes("grafana") ? " (or GRAFANA_HOME not set)" : ""} (runs in CI)`
                : needsDocker && !dockerAvailable
                  ? "Docker lessons run only with DEVFORGE_DOCKER_TEST=1 and a Docker engine (CI)"
                  : false;
    it(`${lesson.kind === "lab" ? "lab " : ""}${lesson.id} (${lesson.verification.method})`, { skip }, async (t) => {
      // HTTP lessons practise against a real DevForge server, exposed to the lesson as $API.
      let api;
      try {
        api = needsApi ? await startPracticeServer(contentRoot, apiPort, apiEnv) : undefined;
      } catch (err) {
        // Nginx lessons need DevForge's real port; another program on this machine may already use it.
        if (apiPort !== 0 && String(err).includes("EADDRINUSE")) {
          t.skip(`port ${apiPort} is in use by another program on this machine (find it with: ss -ltnp 'sport = :${apiPort}')`);
          return;
        }
        throw err;
      }
      // Prerequisites' outputs are checked by their own tests; here they only need to succeed.
      // (pending prerequisites are replayed too: they are part of the learner's state)
      const setup = setupBlocks.map((b) => ({ ...b, expected: undefined }));
      const own = ownBlocks;
      const blocks = [...setup, ...own].map((b, index) => ({ ...b, index }));
      let run;
      try {
        run = runLesson(blocks, {
          ...(api ? { env: { API: api.url } } : {}),
          allowRedisFlush: needsRedis && redisAvailable,
          timeoutMs,
        });
      } finally {
        await api?.close();
      }
      const bad = run.results.filter((r) => !r.ok);
      const report = bad
        .map((r) => `--- block ${r.index}:\n${r.code}\n--- expected:\n${r.expected ?? "(no output block; command must succeed)"}\n--- actual:\n${r.output}`)
        .join("\n");
      assert.equal(bad.length, 0, `${run.failure ? `Script stopped early:\n${run.failure}\n` : ""}${report}`);
    });
  }
});

// A check script that passes on an empty directory checks nothing (REMAINING_WORK.md §4.4).
describe("lab check scripts fail when the work has not been done", () => {
  for (const lab of bundle.labs.filter((l) => l.mode === "local")) {
    const check = extractRunBlocks(splitFrontMatter(readFileSync(join(contentRoot, "labs", lab.track, `${lab.id}.md`), "utf8"))?.body ?? "").find((b) => b.check);
    // A check script that calls redis-cli starts with FLUSHDB like a Redis lesson, so it needs the same opt-in.
    const needsRedis = check ? usesRedis([check]) : false;
    it(lab.id, { skip: needsRedis && !redisTestingEnabled() ? "Redis check scripts run only with DEVFORGE_REDIS_TEST=1 (CI)" : false }, () => {
      assert.ok(check, "no check script");
      const run = runLesson([{ ...check, index: 0, expected: undefined, allowFail: true }], { timeoutMs: 60_000, allowRedisFlush: needsRedis });
      const result = run.results[0];
      assert.ok(result, run.failure ?? "no result");
      assert.match(result.output, /FAIL/, `the check script should report FAIL in an empty directory, got:\n${result.output}`);
      assert.doesNotMatch(result.output, /^All checks passed/m);
    });
  }
});
