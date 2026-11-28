import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cheatSheetCommands, cheatSheetSections, MAX_COMMANDS } from "./cheat-sheet.ts";
import { extractRunBlocks } from "./lesson-runner.ts";

const commands = (md: string) => cheatSheetCommands(extractRunBlocks(md));
const bash = (code: string) => "```bash run\n" + code + "\n```\n";

describe("cheat-sheet commands", () => {
  it("keep the tool's commands unchanged, in order, without duplicates", () => {
    const r = commands(bash("git init\ngit status") + bash("git add README.md\ngit status"));
    assert.deepEqual(r.groups, [{ kind: "bash", lines: ["git init", "git status", "git add README.md"] }]);
  });
  it("leave out setup lines, assignments, heredoc bodies, comments and the lesson's helper functions", () => {
    const r = commands(
      bash(
        [
          "mkdir lab && cd lab",
          "IMAGE=redis:7",
          "cat > app.py <<'EOF'",
          "print('hello')",
          "EOF",
          "# a comment",
          "api() {   # call the API (it's a helper)",
          "  curl -s http://x/$1",
          "}",
          "api /health",
          "for i in $(seq 1 3); do sleep 1; done",
          'docker run -d --name r "$IMAGE"',
        ].join("\n"),
      ),
    );
    assert.deepEqual(r.groups, [{ kind: "bash", lines: ['docker run -d --name r "$IMAGE"'] }]);
    assert.ok(r.omitted >= 6);
  });
  it("leave out a command whose quoted script spans several lines", () => {
    const r = commands(bash(["kubectl get pods", "node -e '", "  const x = 1;", "  console.log(x);", "'", "kubectl get svc"].join("\n")));
    assert.deepEqual(r.groups[0]?.lines, ["kubectl get pods", "kubectl get svc"]);
    const d = commands(bash(['docker exec app sh -c "', "  echo inside", '"', "docker ps"].join("\n")));
    assert.deepEqual(d.groups[0]?.lines, ["docker ps"]);
  });
  it("treat a SQL statement as one command, and never include a lab's check script", () => {
    const r = commands("```sql run\nCREATE TABLE t (\n  id int\n);\nSELECT 1;\n```\n" + "```bash run check\npsql -c 'select 1'\n```\n");
    assert.deepEqual(r.groups, [{ kind: "sql", lines: ["CREATE TABLE t (\n  id int\n);", "SELECT 1;"] }]);
  });
  it(`stop at ${MAX_COMMANDS} commands and count the rest`, () => {
    const r = commands(bash(Array.from({ length: MAX_COMMANDS + 5 }, (_, i) => `git tag v${i}`).join("\n")));
    assert.equal(r.groups[0]?.lines.length, MAX_COMMANDS);
    assert.equal(r.omitted, 5);
  });
});

describe("cheat-sheet sections", () => {
  it("take the idea and the common mistakes from the lesson", () => {
    const s = cheatSheetSections("## The idea in one sentence\n\nA **commit** is a snapshot.\n\n## Common mistakes\n\n- Committing secrets.\n\n## Where this fits in a real system\n\nCI.");
    assert.equal(s.idea, "A **commit** is a snapshot.");
    assert.equal(s.mistakes, "- Committing secrets.");
  });
});
