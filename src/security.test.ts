import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { csrfGuard, securityHeaders } from "./security";

function build() {
  const app = new Hono();
  app.use("*", securityHeaders);
  app.use("*", csrfGuard);
  app.get("/page", (c) => c.text("ok"));
  app.post("/api/sweep", (c) => c.json({ ran: true }));
  app.delete("/api/items/x", (c) => c.json({ ran: true }));
  app.post("/api/webhook/intake", (c) => c.json({ ran: true }));
  app.get("/share/x", (c) => {
    c.header("Referrer-Policy", "no-referrer");
    return c.text("shared");
  });
  return app;
}

const post = (app: Hono, path: string, headers: Record<string, string> = {}, method = "POST") =>
  app.request(`https://media.example${path}`, { method, headers });

describe("csrfGuard", () => {
  it("blocks a cross-site browser write", async () => {
    const res = await post(build(), "/api/sweep", { "Sec-Fetch-Site": "cross-site" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "cross_site_blocked" });
  });

  it("blocks same-site but cross-origin writes and opaque origins", async () => {
    const app = build();
    expect((await post(app, "/api/sweep", { "Sec-Fetch-Site": "same-site" })).status).toBe(403);
    expect((await post(app, "/api/sweep", { Origin: "https://evil.example" })).status).toBe(403);
    expect((await post(app, "/api/sweep", { Origin: "null" })).status).toBe(403);
    expect((await post(app, "/api/items/x", { "Sec-Fetch-Site": "cross-site" }, "DELETE")).status).toBe(403);
  });

  it("allows same-origin browser writes and header-less callers", async () => {
    const app = build();
    expect((await post(app, "/api/sweep", { "Sec-Fetch-Site": "same-origin", Origin: "https://media.example" })).status).toBe(200);
    expect((await post(app, "/api/sweep", { "Sec-Fetch-Site": "none" })).status).toBe(200);
    expect((await post(app, "/api/sweep")).status).toBe(200);
  });

  it("never blocks reads", async () => {
    const res = await build().request("https://media.example/page", { headers: { "Sec-Fetch-Site": "cross-site" } });
    expect(res.status).toBe(200);
  });

  it("leaves the bearer-secret webhook open to cross-site callers", async () => {
    const res = await post(build(), "/api/webhook/intake", { "Sec-Fetch-Site": "cross-site", Origin: "https://claude.ai" });
    expect(res.status).toBe(200);
  });
});

describe("securityHeaders", () => {
  it("adds baseline headers and keeps a route's own value", async () => {
    const app = build();
    const page = await app.request("https://media.example/page");
    expect(page.headers.get("x-content-type-options")).toBe("nosniff");
    expect(page.headers.get("x-frame-options")).toBe("DENY");
    expect(page.headers.get("referrer-policy")).toBe("same-origin");
    const shared = await app.request("https://media.example/share/x");
    expect(shared.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("adds headers to blocked responses too", async () => {
    const res = await post(build(), "/api/sweep", { "Sec-Fetch-Site": "cross-site" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
