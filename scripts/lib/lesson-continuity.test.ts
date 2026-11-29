/**
 * A lesson that runs on a cluster an earlier lesson created (its prerequisite, which the tests replay first) must not
 * tell the learner it simply "continues" there when a lesson in between deletes that cluster. A learner going in
 * order would find no cluster. Caught in v1.1.1: Kubernetes lessons 4–8 said they continued on the cluster from
 * "Deployments and self-healing", which lessons 2 and 3 delete; they now say how to get it back.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { splitFrontMatter } from "./front-matter.ts";
import { extractRunBlocks } from "./lesson-runner.ts";
import { parseYaml } from "./yaml.ts";

const content = join(import.meta.dirname, "..", "..", "content");

interface Lesson {
  id: string;
  title: string;
  track: string;
  order: number;
  prerequisites: string[];
  startsFresh: boolean;
  body: string;
  code: string;
}

function lessons(): Lesson[] {
  const out: Lesson[] = [];
  for (const track of readdirSync(join(content, "lessons"))) {
    for (const file of readdirSync(join(content, "lessons", track))) {
      const split = splitFrontMatter(readFileSync(join(content, "lessons", track, file), "utf8"));
      if (!split) continue;
      const meta = parseYaml(split.frontMatter) as { id: string; title: string; order: number; prerequisites: string[]; starts_fresh?: boolean };
      out.push({ id: meta.id, title: meta.title, track, order: meta.order, prerequisites: meta.prerequisites, startsFresh: meta.starts_fresh === true, body: split.body, code: extractRunBlocks(split.body).map((b) => b.code).join("\n") });
    }
  }
  return out;
}

const created = (code: string) => [...code.matchAll(/kind create cluster --name (\S+)/g)].map((m) => m[1] as string);
const deleted = (code: string) => [...code.matchAll(/kind delete cluster --name (\S+)/g)].map((m) => m[1] as string);

/** Lessons that use a cluster created by a prerequisite after a lesson in between deleted it, with what is wrong. */
export function continuityProblems(all: Lesson[]): string[] {
  const byId = new Map(all.map((l) => [l.id, l]));
  const problems: string[] = [];
  for (const x of all) {
    if (x.startsFresh || !/\bkubectl\b/.test(x.code)) continue;
    for (const pid of x.prerequisites) {
      const p = byId.get(pid);
      if (!p || p.track !== x.track) continue;
      for (const cluster of created(p.code).filter((c) => !created(x.code).includes(c))) {
        const between = all.filter((l) => l.track === x.track && l.order > p.order && l.order < x.order && deleted(l.code).includes(cluster)).sort((a, b) => a.order - b.order);
        if (!between.length) continue;
        const says = (re: RegExp) => re.test(x.body);
        if (says(/continues? (on|with) the (kind cluster|`?\w+`? cluster)/i)) problems.push(`${x.id}: says it continues on cluster ${cluster} from "${p.title}", but ${between.map((l) => l.id).join(", ")} delete it`);
        if (!says(/`kind get clusters`/) || !x.body.includes(p.title)) problems.push(`${x.id}: must tell the learner to check \`kind get clusters\` and repeat "${p.title}" if ${cluster} is gone`);
      }
    }
  }
  return problems;
}

describe("lessons that build on another lesson's cluster", () => {
  test("say how to get the cluster back when a lesson in between deletes it", () => {
    assert.deepEqual(continuityProblems(lessons()), []);
  });

  test("the check catches the v1.1 wording", () => {
    const all = lessons();
    const old = all.map((l) =>
      l.id === "kubernetes-rbac-and-network-policies"
        ? { ...l, body: "> **Local lab** — continues on the kind cluster from *Deployments, Pods and self-healing* (`kind get clusters` should list `devforge`)." }
        : l,
    );
    assert.deepEqual(continuityProblems(old), [
      'kubernetes-rbac-and-network-policies: says it continues on cluster devforge from "Deployments, Pods and self-healing", but kubernetes-services-and-rollouts, kubernetes-probes-requests-and-limits, kubernetes-configmaps-and-secrets, kubernetes-namespaces-labels-selectors, kubernetes-ingress-and-gateway-api, kubernetes-persistent-volumes-and-statefulsets delete it',
    ]);
  });
});
