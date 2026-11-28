/**
 * Fetching links politely (scripts/check-links.ts). Sites such as github.com answer a burst of requests from one
 * CI runner with 429 or 503; that is throttling, not a broken link. So: at most PER_HOST requests to one host at a
 * time, and up to RETRIES retries of a throttling status or a network error, waiting Retry-After (capped) or an
 * increasing delay.
 */
export const PER_HOST = 2;
export const RETRIES = 3;
const THROTTLED = new Set([429, 502, 503, 504]);

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
export interface CheckResult {
  status: number | string;
  finalUrl: string;
  attempts: number;
}

/** Seconds from a Retry-After header (seconds or an HTTP date), capped at 60; undefined if absent or invalid. */
export function retryAfterSeconds(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const secs = /^\d+$/.test(value.trim()) ? Number(value) : (Date.parse(value) - now) / 1000;
  return Number.isFinite(secs) && secs >= 0 ? Math.min(secs, 60) : undefined;
}

export async function checkLink(url: string, fetcher: Fetcher, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<CheckResult> {
  let last: CheckResult = { status: "unknown", finalUrl: url, attempts: 0 };
  for (let attempt = 1; attempt <= RETRIES + 1; attempt++) {
    let retryAfter: number | undefined;
    last = { status: "unknown", finalUrl: url, attempts: attempt };
    for (const method of ["HEAD", "GET"]) {
      try {
        const res = await fetcher(url, { method, redirect: "follow", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "DevForge18-link-check" } });
        if (method === "HEAD" && (res.status === 405 || res.status === 403 || THROTTLED.has(res.status))) continue;
        last = { status: res.status, finalUrl: res.url || url, attempts: attempt };
        retryAfter = retryAfterSeconds(res.headers.get("retry-after"));
        break;
      } catch (err) {
        if (method === "GET") last = { status: (err as Error).name, finalUrl: url, attempts: attempt };
      }
    }
    const transient = typeof last.status !== "number" || THROTTLED.has(last.status);
    if (!transient || attempt > RETRIES) return last;
    await sleep((retryAfter ?? 2 ** attempt * 2) * 1000);
  }
  return last;
}

/** Runs `work` over the items with at most `workers` at once and at most PER_HOST per host. */
export async function forEachPolitely<T>(items: T[], hostOf: (item: T) => string, workers: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const active = new Map<string, number>();
  const take = (): T | undefined => {
    const i = queue.findIndex((item) => (active.get(hostOf(item)) ?? 0) < PER_HOST);
    return i < 0 ? undefined : queue.splice(i, 1)[0];
  };
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (queue.length) {
        const item = take();
        if (item === undefined) {
          await new Promise((r) => setTimeout(r, 50)); // every pending item's host is busy
          continue;
        }
        const host = hostOf(item);
        active.set(host, (active.get(host) ?? 0) + 1);
        try {
          await work(item);
        } finally {
          active.set(host, (active.get(host) ?? 1) - 1);
        }
      }
    }),
  );
}
