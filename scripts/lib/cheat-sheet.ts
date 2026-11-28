/**
 * Printable cheat sheets (v1.1), generated from the lesson alone, so they can never say anything the lesson does
 * not: its one-sentence idea, its common mistakes, and the commands it runs (from its executed blocks, unchanged).
 * Setup lines (cd, mkdir, echo/cat into files, loops, waits, variable assignments) and heredoc bodies are left out;
 * the sheet says how many lines that was.
 */
import type { RunBlock } from "./lesson-runner.ts";
import { sectionText } from "./sections.ts";

export const MAX_COMMANDS = 20;

/** Lines that set up or glue a lab together rather than show the tool being taught. */
const SETUP = /^(?:cd|mkdir|echo|printf|sleep|for|while|until|do|done|if|then|else|elif|fi|case|esac|set|local|return|true|false|wait|rm|cp|mv|touch|chmod|ls|wc|sort|uniq|head|tail|cut|tr|grep|sed|awk|jq|seq|test|\[|\[\[|\{|\}|\(|\)|source|\.|export|unset|trap|exit|read|tee|diff|python3?\s+-c|node\s+-e)(?:\s|$|;)/;

export interface CheatCommands {
  kind: "bash" | "sql" | "redis";
  lines: string[];
}

/** The line without a trailing "# comment" (a "#" starting a word outside quotes), so apostrophes in it do not count. */
function withoutComment(line: string): string {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i] as string;
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "#" && (i === 0 || /\s/.test(line[i - 1] as string))) return line.slice(0, i).trimEnd();
  }
  return line;
}

/** The quote ("'" or '"') still open at the end of this line, given the one open at its start ("" for none). */
function openQuote(line: string, open: string): string {
  let quote = open;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && quote !== "'") i++;
    else if (!quote && (c === "'" || c === '"')) quote = c;
    else if (c === quote) quote = "";
  }
  return quote;
}

/**
 * The commands a lesson's run blocks execute, in order, unchanged and de-duplicated. A command is one line of
 * bash, or one statement of SQL (up to its ";") or Redis. Left out: setup lines, variable assignments, the
 * lesson's own helper functions (their bodies and the calls to them), heredoc bodies, commands whose quoted
 * argument spans several lines (an inline script), and lab check scripts.
 */
export function cheatSheetCommands(blocks: RunBlock[]): { groups: CheatCommands[]; omitted: number } {
  const helpers = new Set<string>();
  for (const b of blocks) for (const m of b.code.matchAll(/^\s*([A-Za-z_][\w-]*)\s*\(\)\s*\{/gm)) helpers.add(m[1] as string);
  const seen = new Set<string>();
  const groups: CheatCommands[] = [];
  let kept = 0;
  let omitted = 0;
  const keep = (kind: CheatCommands["kind"], text: string) => {
    if (seen.has(text)) return;
    if (kept >= MAX_COMMANDS) {
      omitted++;
      return;
    }
    seen.add(text);
    kept++;
    const last = groups[groups.length - 1];
    if (last && last.kind === kind) last.lines.push(text);
    else groups.push({ kind, lines: [text] });
  };
  for (const b of blocks) {
    if (b.check) continue; // a lab's check script verifies the work; it is not a command to learn
    if (b.kind !== "bash") {
      // SQL statements end with ";"; Redis commands are one per line.
      let statement: string[] = [];
      for (const raw of b.code.split("\n")) {
        const line = raw.trimEnd();
        if (!line.trim() || (!statement.length && /^\s*(--|#)/.test(line))) continue;
        statement.push(line);
        if (b.kind === "redis" || /;\s*$/.test(line)) {
          keep(b.kind, statement.join("\n"));
          statement = [];
        }
      }
      if (statement.length) keep(b.kind, statement.join("\n"));
      continue;
    }
    let heredoc: string | null = null;
    let inQuote = "";
    let inHelper = false;
    for (const raw of b.code.split("\n")) {
      const line = raw.trimEnd();
      const text = line.trim();
      const code = withoutComment(line);
      if (heredoc !== null) {
        if (text === heredoc) heredoc = null;
        continue;
      }
      if (inQuote) {
        inQuote = openQuote(line, inQuote); // inside the quoted script, a "#" is not a shell comment
        continue;
      }
      if (inHelper) {
        if (/^\}/.test(text)) inHelper = false;
        continue;
      }
      if (!text || text.startsWith("#")) continue;
      const doc = /<<-?\s*['"]?([A-Za-z_]+)['"]?/.exec(code);
      if (doc) heredoc = doc[1] as string;
      if (openQuote(code, "")) {
        inQuote = openQuote(code, ""); // an inline script in quotes over several lines: leave the whole command out
        omitted++;
        continue;
      }
      if (/^[A-Za-z_][\w-]*\s*\(\)\s*\{/.test(text)) {
        if (!/\}\s*;?\s*$/.test(code.trim())) inHelper = true;
        omitted++;
        continue;
      }
      const first = text.split(/\s+/)[0] ?? "";
      if (SETUP.test(text) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(text) || /^(?:cat|tee)\b.*(?:>|<<)/.test(text) || doc !== null || helpers.has(first)) {
        omitted++;
        continue;
      }
      keep("bash", text);
    }
  }
  return { groups, omitted };
}

/** The Markdown of the two prose sections a sheet shows. */
export function cheatSheetSections(body: string): { idea: string; mistakes: string } {
  return { idea: sectionText(body, "The idea in one sentence").trim(), mistakes: sectionText(body, "Common mistakes").trim() };
}
