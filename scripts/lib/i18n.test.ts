/**
 * Interface translations (web/src/lib/i18n.tsx, docs/translations.md):
 * - every locale has exactly English's keys, with the same {placeholders} and <tags> in every message;
 * - a translated message is really translated (it contains Devanagari unless it has no words to translate);
 * - no interface text is written directly in web/src (scripts/lib/i18n-scan.ts);
 * - every message the API can send has a Hindi translation, with the same {n} slots.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, test } from "node:test";
import ts from "typescript";
import { en } from "../../web/src/i18n/en/index.ts";
import { hi, serverMessages, status } from "../../web/src/i18n/hi/index.ts";
import { ALLOWED, interfaceFiles, scanSource } from "./i18n-scan.ts";

const root = join(import.meta.dirname, "..", "..");
type Msg = string | { one: string; other: string };
const forms = (m: Msg): string[] => (typeof m === "string" ? [m] : [m.one, m.other]);
const slots = (s: string) => [...s.matchAll(/\{(\w+)\}|<\/?(\w+)>/g)].map((m) => m[0]).sort();
const DEVANAGARI = /[ऀ-ॿ]/;

/** English words left after removing placeholders, tags, quoted examples, code and names. */
function wordsToTranslate(s: string): boolean {
  let rest = s.replace(/\{\w+\}|<\/?\w+>/g, " ").replace(/“[^”]*”|"[^"]*"|`[^`]*`/g, " ");
  for (const name of ALLOWED) rest = rest.replaceAll(name, " ");
  return /[A-Za-z]{2,}/.test(rest);
}

describe("interface catalogues", () => {
  test("Hindi has exactly the English keys in every namespace", () => {
    assert.deepEqual(Object.keys(hi).sort(), Object.keys(en).sort());
    for (const ns of Object.keys(en) as (keyof typeof en)[]) {
      assert.deepEqual(Object.keys(hi[ns]).sort(), Object.keys(en[ns]).sort(), `namespace ${ns}`);
    }
  });

  test("every Hindi message keeps the English placeholders and tags, is not empty and is translated", () => {
    const problems: string[] = [];
    for (const ns of Object.keys(en) as (keyof typeof en)[]) {
      const source = en[ns] as Record<string, Msg>;
      const target = hi[ns] as Record<string, Msg>;
      for (const [key, english] of Object.entries(source)) {
        const hindi = target[key];
        if (hindi === undefined) continue;
        const want = [...new Set(forms(english).flatMap(slots))].sort();
        for (const form of forms(hindi)) {
          if (!form.trim()) problems.push(`${ns}.${key}: empty`);
          const got = [...new Set(slots(form))].sort();
          // A plural form may drop {count} ("one" in Hindi is often written out), never add or rename one.
          const missing = want.filter((s) => !got.includes(s) && s !== "{count}");
          const extra = got.filter((s) => !want.includes(s));
          if (missing.length || extra.length) problems.push(`${ns}.${key}: placeholders/tags differ (missing ${missing.join(" ") || "-"}, extra ${extra.join(" ") || "-"})`);
          if (wordsToTranslate(forms(english).join(" ")) && !DEVANAGARI.test(form)) problems.push(`${ns}.${key}: not translated ("${form}")`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  test("the Hindi interface is labelled as a machine draft until a reviewer is recorded", () => {
    if (status.status === "reviewed") {
      assert.ok(status.reviewedBy && /^\d{4}-\d{2}-\d{2}$/.test(status.reviewedOn ?? ""), "a reviewed translation names its reviewer and date");
    } else {
      assert.equal(status.reviewedBy, null);
    }
  });
});

describe("no interface text outside the catalogues", () => {
  test("the scanner flags text, text attributes and prose strings, and skips code", () => {
    const found = scanSource(
      "x.tsx",
      `const a = "Loading lesson"; const b = "btn btn--ghost"; const c = s === "Not this" ? 1 : 2;
       export const X = () => <div className="tag" aria-label="Close menu" title={\`Switch to \${n} theme\`}>Hello <b>{t("k.x")}</b>
         <span>{"Saved."}</span><span>{busy ? "Saving" : "Save"}</span><span>DevForge</span>
         {/* i18n-ignore: a command */}<code>git status</code></div>;`,
    );
    assert.deepEqual(
      found.map((f) => f.text),
      ["Loading lesson", "Close menu", "Switch to ${x} theme", "Hello", "Saved.", "Saving", "Save"],
    );
  });

  test("web/src has no untranslated interface text", () => {
    const findings = interfaceFiles(root).flatMap((f) => scanSource(relative(root, f), readFileSync(f, "utf8")));
    assert.deepEqual(
      findings.map((f) => `${f.file}:${f.line} ${f.why}: ${f.text}`),
      [],
      "move these into web/src/i18n/en/<namespace>.ts (and hi/), or mark a name or command with an i18n-ignore comment",
    );
  });
});

/**
 * Messages the server sends to browsers: the message of every HttpError, the `message` of error details and of
 * failed checks, and custom messages in request validation. A template's variable parts become {0}, {1}….
 */
export function serverMessageTemplates(): Map<string, string> {
  const found = new Map<string, string>();
  const files: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith(".ts")) files.push(p);
    }
  };
  walk(join(root, "server", "src"));
  const ZOD = new Set(["min", "max", "length", "regex", "email", "url", "refine", "nonempty", "startsWith", "endsWith", "includes", "gte", "lte", "int", "positive"]);
  for (const file of files) {
    const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const template = (node: ts.Node): string | null => {
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
      if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join("");
      if (ts.isConditionalExpression(node)) return null;
      return null;
    };
    const add = (node: ts.Node | undefined) => {
      if (!node) return;
      if (ts.isConditionalExpression(node)) return void (add(node.whenTrue), add(node.whenFalse));
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) return void add(node.right);
      const t = template(node);
      if (t !== null && /[A-Za-z]/.test(t)) found.set(t, `${relative(root, file)}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`);
    };
    const visit = (node: ts.Node) => {
      if (ts.isNewExpression(node) && node.expression.getText(sf) === "HttpError") add(node.arguments?.[2]);
      if (ts.isPropertyAssignment(node) && node.name.getText(sf) === "message" && !ts.isCallExpression(node.parent.parent)) add(node.initializer);
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ZOD.has(node.expression.name.text)) {
        const last = node.arguments[node.arguments.length - 1];
        if (last && node.arguments.length >= 1 && (ts.isStringLiteral(last) || ts.isTemplateExpression(last)) && node.getText(sf).includes("z.")) add(last);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

describe("server messages", () => {
  const templates = serverMessageTemplates();
  const nslots = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort();

  test("the extractor finds the API's messages", () => {
    assert.ok(templates.has("Email or password is incorrect."));
    assert.ok([...templates.keys()].some((k) => k.includes("{0}")), "templates become patterns");
    assert.ok(templates.size > 40, `found ${templates.size}`);
  });

  test("every message the API can send has a Hindi translation with the same slots", () => {
    const missing = [...templates].filter(([t]) => !(t in serverMessages)).map(([t, where]) => `${where}: ${JSON.stringify(t)}`);
    assert.deepEqual(missing, [], "add these to web/src/i18n/hi/server-messages.ts");
    const bad = Object.entries(serverMessages).filter(([from, to]) => nslots(from).join() !== nslots(to).join() || !DEVANAGARI.test(to));
    assert.deepEqual(bad, []);
  });
});
