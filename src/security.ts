import type { MiddlewareHandler } from "hono";

// The app has no login of its own: Cloudflare Access sits in front of it. Access cookies ride along
// on cross-site requests, so a hostile page could submit a form to a write route (POST /api/sweep,
// POST /api/backup, DELETE via fetch with a simple content type) while Charlie is signed in.
// This guard refuses browser-marked cross-origin writes. Non-browser callers send neither header
// and pass through; they still need Access or the webhook secret.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Bearer-secret route used by Gemini Web, Claude Web and Meta Muse. It carries its own auth. */
const EXEMPT_PATH = "/api/webhook/intake";

export const csrfGuard: MiddlewareHandler = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method) || new URL(c.req.url).pathname === EXEMPT_PATH) return next();

  const site = c.req.header("sec-fetch-site");
  if (site !== undefined && site !== "same-origin" && site !== "none") {
    return c.json({ error: "cross_site_blocked" }, 403);
  }
  const origin = c.req.header("origin");
  if (origin !== undefined && origin !== "null") {
    let sameHost = false;
    try {
      sameHost = new URL(origin).host === new URL(c.req.url).host;
    } catch {
      sameHost = false;
    }
    if (!sameHost) return c.json({ error: "cross_site_blocked" }, 403);
  } else if (origin === "null") {
    return c.json({ error: "cross_site_blocked" }, 403);
  }
  return next();
};

/** Baseline headers on every response. A route that already set one (the /share page) keeps its own. */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  const defaults: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (!c.res.headers.has(k)) c.res.headers.set(k, v);
  }
};
