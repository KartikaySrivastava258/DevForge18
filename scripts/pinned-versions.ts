/**
 * Every pinned version in the repository, with the files that use it and where to look for newer releases.
 *
 *   npm run maintenance:pins              # Markdown checklist (the body of the monthly review issue)
 *   npm run maintenance:pins -- --json    # the same data as JSON
 *
 * Sources, read precisely rather than guessed:
 *   - container images: references pinned by digest (name:tag@sha256:…), and name:tag on FROM, image:, *IMAGE=,
 *     docker run and docker pull lines; images built inside the repository (docker build -t …) are left out;
 *   - the tools CI downloads (.github/actions/lesson-tools/action.yml, *_VERSION variables);
 *   - GitHub Actions (uses: owner/repo@version);
 *   - npm packages (package.json) and Python packages pinned with == in content.
 *
 * The monthly maintenance workflow opens an issue with this list (.github/workflows/monthly-maintenance.yml); the
 * review procedure is in .github/ISSUE_TEMPLATE/pinned-versions-review.md. Nothing is updated automatically.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dirname, "..");

export interface Pin {
  kind: "image" | "ci-tool" | "action" | "npm" | "python";
  name: string;
  versions: string[];
  files: string[];
  releases: string;
}

/** Official release or version pages for the tools DevForge pins. Anything not listed falls back to its registry page. */
const RELEASE_PAGES: Record<string, string> = {
  node: "https://nodejs.org/en/about/previous-releases",
  postgres: "https://www.postgresql.org/support/versioning/",
  redis: "https://github.com/redis/redis/releases",
  nginx: "https://nginx.org/en/CHANGES",
  python: "https://www.python.org/downloads/",
  alpine: "https://alpinelinux.org/releases/",
  golang: "https://go.dev/doc/devel/release",
  "apache/kafka": "https://kafka.apache.org/downloads",
  "jenkins/jenkins": "https://www.jenkins.io/changelog-stable/",
  "jenkins/inbound-agent": "https://github.com/jenkinsci/docker-agent/releases",
  "n8nio/n8n": "https://github.com/n8n-io/n8n/releases",
  "hashicorp/terraform": "https://github.com/hashicorp/terraform/releases",
  "otel/opentelemetry-collector": "https://github.com/open-telemetry/opentelemetry-collector-releases/releases",
  "otel/opentelemetry-collector-contrib": "https://github.com/open-telemetry/opentelemetry-collector-releases/releases",
  "jaegertracing/jaeger": "https://github.com/jaegertracing/jaeger/releases",
  "quay.io/apicurio/apicurio-registry": "https://github.com/Apicurio/apicurio-registry/releases",
  "ghcr.io/mlflow/mlflow": "https://github.com/mlflow/mlflow/releases",
  "prom/prometheus": "https://github.com/prometheus/prometheus/releases",
  "grafana/grafana": "https://github.com/grafana/grafana/releases",
  "kindest/node": "https://github.com/kubernetes-sigs/kind/releases",
  "anchore/syft": "https://github.com/anchore/syft/releases",
  "rhysd/actionlint": "https://github.com/rhysd/actionlint/releases",
  registry: "https://github.com/distribution/distribution/releases",
  docker: "https://docs.docker.com/engine/release-notes/",
  "apache/airflow": "https://airflow.apache.org/docs/apache-airflow/stable/release_notes.html",
  "prom/alertmanager": "https://github.com/prometheus/alertmanager/releases",
  "gcr.io/distroless/static-debian13": "https://github.com/GoogleContainerTools/distroless",
  "registry.k8s.io/cloud-provider-kind/cloud-controller-manager": "https://github.com/kubernetes-sigs/cloud-provider-kind/releases",
  "registry.k8s.io/etcd": "https://github.com/etcd-io/etcd/releases",
  // CI tools (lesson-tools action)
  TF: "https://github.com/hashicorp/terraform/releases",
  KIND: "https://github.com/kubernetes-sigs/kind/releases",
  KUBECTL: "https://kubernetes.io/releases/",
  PROMETHEUS: "https://github.com/prometheus/prometheus/releases",
  ALERTMANAGER: "https://github.com/prometheus/alertmanager/releases",
  GRAFANA: "https://github.com/grafana/grafana/releases",
  OTELCOL: "https://github.com/open-telemetry/opentelemetry-collector-releases/releases",
  JAEGER: "https://github.com/jaegertracing/jaeger/releases",
};

function registryPage(image: string): string {
  if (RELEASE_PAGES[image]) return RELEASE_PAGES[image];
  const parts = image.split("/");
  if (parts[0] === "docker.io") return registryPage(parts.slice(1).join("/").replace(/^library\//, ""));
  if (parts[0] === "quay.io") return `https://quay.io/repository/${parts.slice(1).join("/")}?tab=tags`;
  if (parts[0] === "ghcr.io") return `https://github.com/${parts[1]}/${parts[2]}/pkgs/container/${parts.slice(2).join("/")}`;
  if (parts[0] === "registry.k8s.io") return "https://kubernetes.io/releases/";
  return parts.length === 1 ? `https://hub.docker.com/_/${image}/tags` : `https://hub.docker.com/r/${image}/tags`;
}

const SKIP_DIRS = new Set(["node_modules", "build", ".git", "data", "test-results"]);
const TEXT = /\.(md|ya?ml|sh|ts|tsx|js|json|conf|Dockerfile|tf|py|txt|env|example)$|Dockerfile$|Jenkinsfile$/;
function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...files(path));
    // Test files hold made-up fixtures, not pins.
    else if (TEXT.test(entry) && !/package-lock\.json$|\.test\.tsx?$/.test(entry)) out.push(path);
  }
  return out;
}

const IMAGE = String.raw`((?:[a-z0-9.-]+(?::[0-9]+)?/)*[a-z0-9][a-z0-9._-]*):([A-Za-z0-9][A-Za-z0-9._-]*)`;
const DIGEST_PINNED = new RegExp(`(?<![\\w/.-])${IMAGE}@sha256:[0-9a-f]{64}`, "g");
const ON_IMAGE_LINE = new RegExp(String.raw`(?:^\s*FROM\s+(?:--platform=\S+\s+)?|\bimage:\s*["']?|\b[A-Z_]*IMAGE=["']?)` + IMAGE, "gm");
/** On docker run/pull lines every word is a candidate: options come first, and some of them look like name:tag. */
const DOCKER_RUN_LINE = /\bdocker\s+(?:run|pull)\b[^\n]*/g;
const WORD_IMAGE = new RegExp(String.raw`(?<=^|[\s"'])` + IMAGE + String.raw`(?=$|[\s"';)])`, "g");

/** Image references in teaching material that are wrong on purpose (a typo or a missing tag the learner diagnoses). */
const DELIBERATELY_BROKEN = new Set(["nginx:1.27-alpne", "nginx:does-not-exist"]);

/** Is name:tag really an image, not a host:port, a restart policy (on-failure:3) or a placeholder (name:tag)? */
function looksLikeImage(name: string, tag: string, before: string): boolean {
  if (!/^[a-z]/.test(name) || name === "name" || name.includes(".example")) return false;
  if (/^\d{4,}$/.test(tag)) return false; // a port, as in kafka:9092
  if (/--restart[\s=]$/.test(before)) return false; // docker run --restart on-failure:3
  return !DELIBERATELY_BROKEN.has(`${name}:${tag}`);
}

export function collectPins(paths: string[], read: (p: string) => string = (p) => readFileSync(p, "utf8")): Pin[] {
  const pins = new Map<string, Pin>();
  const add = (kind: Pin["kind"], name: string, version: string, file: string, releases: string) => {
    const key = `${kind}:${name}`;
    const pin = pins.get(key) ?? { kind, name, versions: [], files: [], releases };
    if (!pin.versions.includes(version)) pin.versions.push(version);
    if (!pin.files.includes(file)) pin.files.push(file);
    pins.set(key, pin);
  };
  const texts = paths.map((p) => ({ file: relative(root, p) || p, text: read(p) }));
  // Images the repository builds itself, so their tags are not upstream versions.
  const built = new Set<string>();
  for (const { text } of texts) {
    for (const m of text.matchAll(/(?:\s(?:-t|--tag)[\s=]|docker\s+tag\s+\S+\s+|^\s*build\s+(?:-t\s+)?)["']?([a-z0-9][a-z0-9._/-]*)(?::[\w.-]+)?/gm)) built.add(m[1] as string);
  }
  for (const { file, text } of texts) {
    const found = new Map<string, string>();
    for (const m of text.matchAll(DIGEST_PINNED)) found.set(`${m[1]}:${m[2]}`, m[1] as string);
    for (const m of text.matchAll(ON_IMAGE_LINE)) if (looksLikeImage(m[1] as string, m[2] as string, "")) found.set(`${m[1]}:${m[2]}`, m[1] as string);
    for (const line of text.match(DOCKER_RUN_LINE) ?? []) {
      for (const m of line.matchAll(WORD_IMAGE)) {
        if (looksLikeImage(m[1] as string, m[2] as string, line.slice(0, m.index))) found.set(`${m[1]}:${m[2]}`, m[1] as string);
      }
    }
    for (const [ref, name] of found) {
      if (built.has(name) || name.startsWith("devforge") || name.includes("$")) continue;
      add("image", name.replace(/^docker\.io\/(library\/)?/, ""), ref.slice(name.length + 1), file, registryPage(name));
    }
    if (file.endsWith("lesson-tools/action.yml")) {
      for (const m of text.matchAll(/^\s+([A-Z]+)_VERSION:\s*"([^"]+)"/gm)) add("ci-tool", (m[1] as string).toLowerCase(), m[2] as string, file, RELEASE_PAGES[m[1] as string] ?? "");
    }
    if (file.startsWith(".github/")) {
      for (const m of text.matchAll(/uses:\s*([\w.-]+\/[\w.-]+)(?:\/[\w./-]+)?@([\w.-]+)/g)) add("action", m[1] as string, m[2] as string, file, `https://github.com/${m[1]}/releases`);
    }
    if (file.startsWith("content/")) {
      for (const m of text.matchAll(/(?<![\w\\-])([A-Za-z][A-Za-z0-9_.-]*)==([0-9][0-9A-Za-z.]*)/g)) {
        add("python", (m[1] as string).toLowerCase(), m[2] as string, file, `https://pypi.org/project/${(m[1] as string).toLowerCase()}/#history`);
      }
    }
    if (file === "package.json") {
      const pkg = JSON.parse(text) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
        add("npm", name, version, file, `https://www.npmjs.com/package/${name}?activeTab=versions`);
      }
    }
  }
  const order: Pin["kind"][] = ["ci-tool", "image", "python", "npm", "action"];
  return [...pins.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
}

const HEADINGS: Record<Pin["kind"], string> = {
  "ci-tool": "Tools CI downloads for the lessons (`.github/actions/lesson-tools/action.yml`)",
  image: "Container images",
  python: "Python packages pinned in lessons, labs and projects",
  npm: "npm packages (`package.json`)",
  action: "GitHub Actions",
};

export function markdown(pins: Pin[], today: string): string {
  const lines = [
    `Monthly review of pinned versions, generated on ${today} by \`npm run maintenance:pins\`. Procedure: [.github/ISSUE_TEMPLATE/pinned-versions-review.md](../blob/main/.github/ISSUE_TEMPLATE/pinned-versions-review.md).`,
    "",
    "For each item, open the release page and tick the box when the pin is current, or when an update is planned (link the pull request). A version must be at least two weeks old before it is adopted; security fixes are the exception. After an update, the lessons that use it must pass in a full CI run.",
  ];
  for (const kind of Object.keys(HEADINGS) as Pin["kind"][]) {
    const group = pins.filter((p) => p.kind === kind);
    if (!group.length) continue;
    lines.push("", `### ${HEADINGS[kind]} (${group.length})`, "");
    for (const p of group) {
      const where = p.files.length > 3 ? `${p.files.slice(0, 3).join(", ")} and ${p.files.length - 3} more` : p.files.join(", ");
      lines.push(`- [ ] **${p.name}** ${p.versions.map((v) => `\`${v}\``).join(", ")}: [releases](${p.releases}); used in ${where}`);
    }
  }
  return lines.join("\n");
}

if (import.meta.main) {
  const pins = collectPins(files(root));
  console.log(process.argv.includes("--json") ? JSON.stringify(pins, null, 2) : markdown(pins, new Date().toISOString().slice(0, 10)));
}
