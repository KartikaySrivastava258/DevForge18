/**
 * Finds interface text written directly in web/src instead of going through the message catalogues
 * (web/src/lib/i18n.tsx), so a translated interface cannot silently keep English strings.
 *
 * Flags:
 * - JSX text with letters (`<p>Loading</p>`);
 * - letters in a string or template literal given to a text attribute (aria-label, title, placeholder, alt,
 *   label, message…);
 * - any other string or template literal that reads like prose: two or more words with a capitalised word, or
 *   text ending in . ! ? : or … (not class names, keys, URLs, comparisons or developer errors).
 *
 * Text that is the same in every language (product and tool names, commands, units) is listed in ALLOWED or
 * marked on the line with an `i18n-ignore` comment saying why.
 *
 *   node --disable-warning=ExperimentalWarning scripts/lib/i18n-scan.ts [file …]   # default: all of web/src
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

/** Exact strings that are names, not language: they are written the same in a Hindi interface. */
export const ALLOWED = new Set([
  "DevForge",
  "DevForge 18",
  "GitHub",
  "YouTube",
  "English",
  "हिंदी",
]);

const TEXT_ATTRS = new Set([
  "aria-label",
  "aria-description",
  "aria-roledescription",
  "aria-valuetext",
  "aria-placeholder",
  "title",
  "placeholder",
  "alt",
  "label",
  "message",
  "caption",
  "summary",
  "description",
  "hint",
  "legend",
  "heading",
  "empty",
  "emptyText",
  "confirmText",
]);
const CODE_ATTRS = new Set(["className", "key", "to", "href", "id", "htmlFor", "type", "role", "name", "autoComplete", "inputMode", "lang", "rel", "target", "method", "pattern", "accept", "style", "src", "data-testid"]);
const QUIET_CALLS = new Set(["t", "rich", "translate", "useApi", "api", "navigate", "matchPath", "querySelector", "querySelectorAll", "closest", "getElementById", "addEventListener", "removeEventListener", "setAttribute", "removeAttribute", "getAttribute", "require", "import", "Error", "TypeError", "RangeError", "assert", "log", "warn", "error", "info", "debug", "useTitle"]);

export interface Finding {
  file: string;
  line: number;
  text: string;
  why: string;
}

const hasLetters = (s: string) => /[A-Za-z]/.test(s);
function looksLikeProse(s: string): boolean {
  const text = s.replace(/\$\{[^}]*\}/g, " x ").trim();
  if (!hasLetters(text)) return false;
  const words = text.split(/\s+/).filter(Boolean);
  // CSS classes, ids, keys, paths and URLs.
  if (words.every((w) => /^[a-z0-9_:/.#@?=&%-]*$/.test(w) || /^--?[a-z]/.test(w))) return false;
  if (/^(https?:|\/|#|\.\/|mailto:)/.test(text)) return false;
  const capitalised = words.some((w) => /^[A-Z][a-z]/.test(w));
  return (words.length >= 2 && capitalised) || (/[a-z]{2}[.!?:…]$/.test(text) && words.length >= 2);
}

function calleeName(node: ts.CallExpression | ts.NewExpression): string {
  const e = node.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return "";
}

export function scanSource(file: string, source: string): Finding[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = source.split("\n");
  const findings: Finding[] = [];
  const ignored = (node: ts.Node) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    // On the same line, or on the line before when that line is only the comment.
    const previous = (lines[line - 1] ?? "").trim();
    return /i18n-ignore/.test(lines[line] ?? "") || (/i18n-ignore/.test(previous) && /^(\/\/|\{?\/\*)/.test(previous));
  };
  const report = (node: ts.Node, text: string, why: string) => {
    if (ALLOWED.has(text.trim()) || ignored(node)) return;
    findings.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, text: text.trim().slice(0, 80), why });
  };
  const literalText = (node: ts.Node): string | null => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s) => "${x}" + s.literal.text).join("");
    return null;
  };

  /** A literal rendered as an element's child, directly or through ?:, &&, || or ??: `{busy ? "Saving" : "Save"}`. */
  function isJsxChild(node: ts.Node): boolean {
    let p = node.parent;
    while (p && (ts.isConditionalExpression(p) || ts.isParenthesizedExpression(p) || (ts.isBinaryExpression(p) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(p.operatorToken.kind)))) {
      if (ts.isConditionalExpression(p) && p.condition === node) return false;
      node = p;
      p = p.parent;
    }
    return !!p && ts.isJsxExpression(p) && (ts.isJsxElement(p.parent) || ts.isJsxFragment(p.parent));
  }

  /** The context a literal sits in decides whether it is code or text. */
  function context(node: ts.Node): "attr-text" | "code" | "other" {
    if (isJsxChild(node)) return "attr-text";
    let child: ts.Node = node;
    for (let p = node.parent; p; child = p, p = p.parent) {
      if (ts.isJsxAttribute(p)) {
        const name = p.name.getText(sf);
        if (TEXT_ATTRS.has(name)) return "attr-text";
        if (CODE_ATTRS.has(name) || name.startsWith("data-") || name.startsWith("on")) return "code";
        return "other";
      }
      if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isTypeNode(p) || ts.isLiteralTypeNode(p)) return "code";
      if (ts.isPropertyAssignment(p) && p.name === child) return "code";
      if (ts.isElementAccessExpression(p) && p.argumentExpression === child) return "code";
      if (ts.isCaseClause(p) && p.expression === child) return "code";
      if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.InKeyword].includes(p.operatorToken.kind)) return "code";
      if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression !== child && QUIET_CALLS.has(calleeName(p))) return "code";
      if (ts.isTaggedTemplateExpression(p)) return "code";
      if (ts.isJsxExpression(p) || ts.isBlock(p) || ts.isSourceFile(p)) return "other";
    }
    return "other";
  }

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      const text = node.text.replace(/\s+/g, " ").trim();
      if (hasLetters(text)) report(node, text, "JSX text");
    } else {
      const text = literalText(node);
      if (text !== null) {
        const where = context(node);
        if (where === "attr-text" && hasLetters(text)) report(node, text, "text attribute");
        else if (where === "other" && looksLikeProse(text)) report(node, text, "string that reads like prose");
        if (ts.isTemplateExpression(node)) node.templateSpans.forEach((s) => visit(s.expression));
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return findings;
}

export function interfaceFiles(root: string): string[] {
  const dir = join(root, "web", "src");
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) {
        if (name !== "i18n") walk(p);
      } else if (/\.tsx?$/.test(name) && !name.endsWith(".test.ts")) out.push(p);
    }
  };
  walk(dir);
  return out;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, "..", "..");
  const files = process.argv.length > 2 ? process.argv.slice(2) : interfaceFiles(root);
  let total = 0;
  for (const f of files) {
    for (const x of scanSource(relative(root, f) || f, readFileSync(f, "utf8"))) {
      total++;
      console.log(`${x.file}:${x.line}  ${x.why}: ${JSON.stringify(x.text)}`);
    }
  }
  console.log(`${total} untranslated string(s) in ${files.length} file(s)`);
  process.exit(total ? 1 : 0);
}
