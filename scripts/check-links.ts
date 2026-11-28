/**
 * Checks every external URL in /content (resources, sources, and links in lesson and other bodies). Needs internet access, so
 * it runs on a schedule in CI (see .github/workflows/link-check.yml) or by hand:
 *
 *   npm run content:check-links
 *
 * It reports; it does not edit content. A person reviews each result and
 * updates `verification` in the YAML, so "verified" always means a human
 * also confirmed the page is the right, current resource.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContent } from "./lib/content-loader.ts";
import { externalLinks, handVerified } from "./lib/external-links.ts";
import { checkLink, forEachPolitely } from "./lib/link-fetch.ts";
import { parseYaml } from "./lib/yaml.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { bundle } = loadContent(join(root, "content"));
// Listed resources, case-study sources, alternatives, and every link in rendered lesson, lab, project,
// capstone and architecture bodies (scripts/lib/external-links.ts).
const urls = new Map<string, string[]>(externalLinks(bundle).map((l) => [l.url, l.usedBy]));

const exceptionsFile = join(root, "content", "link-check-exceptions.yaml");
const exceptions = existsSync(exceptionsFile) ? handVerified(parseYaml(readFileSync(exceptionsFile, "utf8"), exceptionsFile), new Date()) : new Map();

const results: { url: string; status: number | string; finalUrl: string; usedBy: string[]; verifiedByHand?: { checked_on: string; how: string } }[] = [];
// Politely: at most two requests per host at a time, and throttling (429/503…) is retried (lib/link-fetch.ts).
await forEachPolitely([...urls.entries()], ([url]) => new URL(url).host, 6, async ([url, usedBy]) => {
  const { status, finalUrl } = await checkLink(url, fetch);
  // A site that refuses automated clients (403/406) but was confirmed by hand recently is not reported broken.
  const manual = exceptions.get(url);
  const refused = status === 403 || status === 406;
  results.push({ url, usedBy, status, finalUrl, ...(refused && manual ? { verifiedByHand: manual } : {}) });
});
results.sort((a, b) => a.url.localeCompare(b.url));
const broken = results.filter((r) => (typeof r.status !== "number" || r.status >= 400) && !r.verifiedByHand);
const redirected = results.filter((r) => typeof r.status === "number" && r.status < 400 && r.finalUrl.replace(/\/$/, "") !== r.url.replace(/\/$/, ""));
for (const r of results) {
  const note = r.verifiedByHand ? `  (refuses automated clients; verified by hand ${r.verifiedByHand.checked_on})` : "";
  console.log(`${String(r.status).padEnd(6)} ${r.url}${r.finalUrl !== r.url ? `  → ${r.finalUrl}` : ""}${note}`);
}
// The scheduled workflow runs without a build step, so build/ may not exist yet.
mkdirSync(join(root, "build"), { recursive: true });
writeFileSync(join(root, "build", "link-report.json"), JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
const byHand = results.filter((r) => r.verifiedByHand).length;
console.log(`\n${results.length} links checked: ${broken.length} broken, ${byHand} refused automated checks but verified by hand, ${redirected.length} redirected. Report: build/link-report.json`);
process.exit(broken.length > 0 ? 1 : 0);
