import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectPins, markdown } from "../pinned-versions.ts";

const fake = (files: Record<string, string>) => collectPins(Object.keys(files), (p) => files[p] ?? "");

describe("pinned-version inventory", () => {
  it("finds images pinned by digest, on FROM, image: and IMAGE= lines, and in docker run", () => {
    const pins = fake({
      "content/lessons/a.md": [
        "IMAGE=n8nio/n8n:2.49.6@sha256:" + "a".repeat(64),
        "FROM node:22.23.5-alpine AS build",
        "    image: postgres:16.15-alpine3.23",
        "docker run -d --name r -p 127.0.0.1:6379:6379 redis:7 > /dev/null",
      ].join("\n"),
    });
    const images = Object.fromEntries(pins.filter((p) => p.kind === "image").map((p) => [p.name, p.versions]));
    assert.deepEqual(images, { "n8nio/n8n": ["2.49.6"], node: ["22.23.5-alpine"], postgres: ["16.15-alpine3.23"], redis: ["7"] });
  });
  it("leaves out ports, restart policies, placeholders, images built here and deliberate mistakes", () => {
    const pins = fake({
      "content/lessons/b.md": [
        "docker run -d -p 8081:80 --restart on-failure:3 nginx:1.27-alpine",
        "docker build -t courses-api:1 . && docker run courses-api:1",
        "build cake:v1\ndocker run --rm cake:v1",
        "kafka-topics --bootstrap-server kafka:9092",
        "docker pull name:tag",
        "image: nginx:1.27-alpne # the typo the learner finds",
      ].join("\n"),
    });
    assert.deepEqual(pins.filter((p) => p.kind === "image").map((p) => `${p.name}:${p.versions.join(",")}`), ["nginx:1.27-alpine"]);
  });
  it("reads CI tool versions, actions, Python == pins in content and package.json", () => {
    const pins = fake({
      ".github/actions/lesson-tools/action.yml": '        KIND_VERSION: "v0.32.0"\n',
      ".github/workflows/ci.yml": "      - uses: actions/checkout@v7\n",
      "content/labs/c.md": 'pip install -q "pypdf==7.0.1" llama-index-core==0.14.26\nprintf "x\\nrequests==2.32.5"',
      "package.json": JSON.stringify({ dependencies: { zod: "^4.6.7" } }),
    });
    const by = (kind: string) => pins.filter((p) => p.kind === kind).map((p) => `${p.name}@${p.versions.join(",")}`);
    assert.deepEqual(by("ci-tool"), ["kind@v0.32.0"]);
    assert.deepEqual(by("action"), ["actions/checkout@v7"]);
    assert.deepEqual(by("python"), ["llama-index-core@0.14.26", "pypdf@7.0.1"], "\\nrequests inside a quoted string is not a pin");
    assert.deepEqual(by("npm"), ["zod@^4.6.7"]);
  });
  it("renders one checkbox per pin with its release page and where it is used", () => {
    const md = markdown(fake({ "content/x.md": "FROM golang:1.27.3-alpine3.24" }), "2026-12-01");
    assert.match(md, /^- \[ \] \*\*golang\*\* `1\.27\.3-alpine3\.24`: \[releases\]\(https:\/\/go\.dev\/doc\/devel\/release\); used in content\/x\.md$/m);
  });
});
