import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VideoSchema } from "../../shared/content-schema.ts";
import { CONTENT_SECURITY_POLICY, VIDEO_FRAME_ORIGIN, contentSecurityPolicy } from "../src/http/security.ts";
import { startTestServer } from "./helpers.ts";

const VIDEO = {
  youtube_id: "abcdefghijk",
  title: "A real talk",
  creator: "An official channel",
  url: "https://www.youtube.com/watch?v=abcdefghijk",
  duration: "12:34",
  captions: "human",
  watched_by: "A reviewer",
  watched_on: "2026-11-28",
  summary: "What the video shows, in enough words that a learner who cannot watch it still learns the same points.",
};

describe("videos (REMAINING_WORK.md §4.8)", () => {
  it("leave the CSP exactly as it was while no lesson has a video", () => {
    assert.equal(contentSecurityPolicy({ videos: false }), CONTENT_SECURITY_POLICY);
    assert.equal(
      CONTENT_SECURITY_POLICY,
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });
  it("add only frame-src for youtube-nocookie.com when a lesson has one", () => {
    const csp = contentSecurityPolicy({ videos: true });
    assert.equal(csp, `${CONTENT_SECURITY_POLICY}; frame-src ${VIDEO_FRAME_ORIGIN}`);
    assert.equal(VIDEO_FRAME_ORIGIN, "https://www.youtube-nocookie.com");
    assert.equal(csp.split("; ").filter((d) => d.startsWith("frame-src")).length, 1);
    for (const directive of ["script-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "default-src 'self'"]) assert.ok(csp.includes(directive));
    assert.ok(!/unsafe|\*|youtube\.com(?!-)/.test(csp.replace(VIDEO_FRAME_ORIGIN, "")), "no wildcard, no unsafe-*, no other YouTube host");
  });
  it("are served with the unchanged CSP by a server whose content has none", async () => {
    const app = await startTestServer();
    try {
      const res = await fetch(`${app.url}/api/health`);
      assert.equal(res.headers.get("content-security-policy"), CONTENT_SECURITY_POLICY);
    } finally {
      await app.close();
    }
  });
  it("must record who watched them, when, the captions and a real summary", () => {
    assert.ok(VideoSchema.safeParse(VIDEO).success);
    const without = (key: keyof typeof VIDEO) => Object.fromEntries(Object.entries(VIDEO).filter(([k]) => k !== key));
    for (const key of ["watched_by", "watched_on", "captions", "summary", "duration", "creator"] as const) assert.equal(VideoSchema.safeParse(without(key)).success, false, key);
    assert.equal(VideoSchema.safeParse({ ...VIDEO, summary: "Too short." }).success, false);
    assert.equal(VideoSchema.safeParse({ ...VIDEO, url: "https://www.youtube.com/watch?v=zzzzzzzzzzz" }).success, false, "url and id must match");
    assert.equal(VideoSchema.safeParse({ ...VIDEO, url: "https://evil.example/watch?v=abcdefghijk" }).success, false);
    assert.equal(VideoSchema.safeParse({ ...VIDEO, youtube_id: "abc\"><script" }).success, false);
    assert.equal(VideoSchema.safeParse({ ...VIDEO, captions: "maybe" }).success, false);
  });
});
