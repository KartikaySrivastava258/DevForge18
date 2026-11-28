import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Content-Security-Policy: only same-origin scripts, styles and connections.
 * The frontend has no inline scripts or styles, so no 'unsafe-inline'.
 * This is the whole policy while no lesson has a video (see contentSecurityPolicy).
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** The one origin video players may be framed from (REMAINING_WORK.md §4.8): YouTube's privacy-enhanced mode. */
export const VIDEO_FRAME_ORIGIN = "https://www.youtube-nocookie.com";

/**
 * The policy for this content. Without videos it is exactly CONTENT_SECURITY_POLICY. With at least one approved
 * video it adds a single directive, frame-src for the video origin; every other directive is unchanged (frames
 * would otherwise fall back to default-src 'self').
 */
export function contentSecurityPolicy(opts: { videos: boolean }): string {
  return opts.videos ? `${CONTENT_SECURITY_POLICY}; frame-src ${VIDEO_FRAME_ORIGIN}` : CONTENT_SECURITY_POLICY;
}

export function applySecurityHeaders(res: ServerResponse, secure: boolean, csp: string = CONTENT_SECURITY_POLICY): void {
  res.setHeader("Content-Security-Policy", csp);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  if (secure) res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
}

export const CSRF_HEADER = "x-devforge-csrf";

/**
 * CSRF defence for cookie-authenticated, state-changing requests:
 *  1. SameSite=Lax session cookie (browsers omit it on cross-site POSTs);
 *  2. a required custom header — cross-site pages cannot add custom headers
 *     without a CORS preflight, and this server grants no CORS;
 *  3. if the browser sends Origin, it must equal the configured public origin.
 * Returns a reason string when the request must be rejected.
 */
export function csrfProblem(req: IncomingMessage, publicOrigin: string): string | null {
  if (req.headers[CSRF_HEADER] !== "1") return "missing CSRF header";
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== publicOrigin) return "cross-origin request";
  const fetchSite = req.headers["sec-fetch-site"];
  if (fetchSite !== undefined && fetchSite !== "same-origin" && fetchSite !== "none") return "cross-site request";
  return null;
}

/**
 * Client IP for rate limiting. Behind a trusted proxy we use the right-most
 * X-Forwarded-For entry: the one appended by our own proxy. Left-most
 * entries are supplied by the client and can be forged.
 */
export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers["x-forwarded-for"];
    const value = Array.isArray(forwarded) ? forwarded.join(",") : forwarded;
    const last = value?.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
    if (last) return last;
  }
  return req.socket.remoteAddress ?? "unknown";
}
