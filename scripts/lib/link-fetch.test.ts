import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkLink, forEachPolitely, PER_HOST, retryAfterSeconds, type Fetcher } from "./link-fetch.ts";

const response = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });

describe("checking links politely", () => {
  it("retries throttling (503) and reports the final answer, honouring Retry-After", async () => {
    const answers = [response(503, { "retry-after": "5" }), response(503), response(200)];
    const waits: number[] = [];
    const fetcher: Fetcher = async (_url, init) => (init.method === "HEAD" ? response(405) : (answers.shift() as Response));
    const r = await checkLink("https://github.com/x", fetcher, async (ms) => void waits.push(ms));
    assert.equal(r.status, 200);
    assert.equal(r.attempts, 3);
    assert.deepEqual(waits, [5000, 8000]);
  });
  it("does not retry a real answer such as 404, and gives up on throttling after the retries", async () => {
    let calls = 0;
    const notFound = await checkLink("https://example.org/gone", async () => (calls++, response(404)), async () => {});
    assert.equal(notFound.status, 404);
    assert.equal(calls, 1, "HEAD answered 404; no GET, no retry");
    const always503 = await checkLink("https://example.org/busy", async () => response(503), async () => {});
    assert.equal(always503.status, 503);
    assert.equal(always503.attempts, 4);
  });
  it("reads Retry-After in seconds or as a date, capped at a minute", () => {
    assert.equal(retryAfterSeconds("7"), 7);
    assert.equal(retryAfterSeconds("3600"), 60);
    assert.equal(retryAfterSeconds(new Date(1_000_000 + 20_000).toUTCString(), 1_000_000), 20);
    assert.equal(retryAfterSeconds("soon"), undefined);
  });
  it("never has more than two requests to one host at a time", async () => {
    let active = 0;
    let peak = 0;
    const items = Array.from({ length: 12 }, (_, i) => `https://github.com/${i}`).concat(["https://a.example/1", "https://b.example/1"]);
    await forEachPolitely(items, (u) => new URL(u).host, 6, async (u) => {
      if (u.includes("github.com")) {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
      }
    });
    assert.equal(peak, PER_HOST);
  });
});
