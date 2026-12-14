import { describe, expect, it } from "vitest";
import { parseLinesWithClaude, CLAUDE_DEFAULT_MODEL } from "./claude";
import { GeminiError } from "./gemini";
import { parseLines } from "./parse";
import { GEMINI_KEY, geminiBody, item } from "./test-fixtures";
import type { AiBinding } from "./types";

const KEY = "sk-ant-test-SECRET";
const lines = ["Dune"];

function claudeReply(items: unknown[]): Response {
  return new Response(JSON.stringify({ content: [{ type: "tool_use", name: "record_items", input: { items } }] }), { status: 200 });
}
function recorder(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => (calls.push({ url, init }), handler(url, init))) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

describe("parseLinesWithClaude", () => {
  it("posts a forced tool call with the key in a header and returns validated items", async () => {
    const r = recorder(() => claudeReply([item({ title: "FromClaude" })]));
    const out = await parseLinesWithClaude({ lines, env: { ANTHROPIC_API_KEY: KEY }, fetchImpl: r.fetchImpl });
    expect(out.items[0]!.title).toBe("FromClaude");
    expect(out.diag).toContain(CLAUDE_DEFAULT_MODEL);
    const { url, init } = r.calls[0]!;
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe(KEY);
    const body = JSON.parse(init.body as string);
    expect(body.tool_choice).toEqual({ type: "tool", name: "record_items" });
    expect(body.model).toBe(CLAUDE_DEFAULT_MODEL);
    expect(init.body as string).not.toContain(KEY);
  });

  it("uses the AI Gateway base URL and model override when set", async () => {
    const r = recorder(() => claudeReply([item()]));
    await parseLinesWithClaude({
      lines,
      env: { ANTHROPIC_API_KEY: KEY, ANTHROPIC_BASE_URL: "https://gateway.ai.cloudflare.com/v1/acct/gw/anthropic/", ANTHROPIC_MODEL: "claude-sonnet-5-5" },
      fetchImpl: r.fetchImpl,
    });
    expect(r.calls[0]!.url).toBe("https://gateway.ai.cloudflare.com/v1/acct/gw/anthropic/v1/messages");
    expect(JSON.parse(r.calls[0]!.init.body as string).model).toBe("claude-sonnet-5-5");
  });

  it("throws a GeminiError with Anthropic's reason on an HTTP error, never the key", async () => {
    const r = recorder(() => new Response(JSON.stringify({ error: { message: "credit balance is too low" } }), { status: 400 }));
    const err = await parseLinesWithClaude({ lines, env: { ANTHROPIC_API_KEY: KEY }, fetchImpl: r.fetchImpl }).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiError);
    expect(err.message).toContain("HTTP 400");
    expect(err.detail).toContain("credit balance");
    expect(JSON.stringify(err.message + err.detail)).not.toContain(KEY);
  });

  it("throws when the reply has no tool result or the request fails", async () => {
    const empty = recorder(() => new Response(JSON.stringify({ content: [{ type: "text", text: "hi" }] }), { status: 200 }));
    await expect(parseLinesWithClaude({ lines, env: { ANTHROPIC_API_KEY: KEY }, fetchImpl: empty.fetchImpl })).rejects.toThrow(/no tool result/);
    const down = recorder(() => {
      throw new Error("network");
    });
    await expect(parseLinesWithClaude({ lines, env: { ANTHROPIC_API_KEY: KEY }, fetchImpl: down.fetchImpl })).rejects.toThrow(/timed out or failed/);
  });

  it("requires a key", async () => {
    await expect(parseLinesWithClaude({ lines, env: {} })).rejects.toThrow(/ANTHROPIC_API_KEY/);
  });
});

describe("parseLines with Claude configured", () => {
  const geminiUrl = "generativelanguage.googleapis.com";
  function router(claude: () => Response) {
    const hosts: string[] = [];
    const fetchImpl = (async (url: string) => {
      hosts.push(new URL(url).host);
      return url.includes(geminiUrl) ? geminiBody([item({ title: "FromGemini" })]) : claude();
    }) as unknown as typeof fetch;
    return { fetchImpl, hosts };
  }

  it("tries Claude first and skips Workers AI and Gemini when it works", async () => {
    let aiCalls = 0;
    const ai = { run: async () => (aiCalls++, { response: { items: [] } }) } as AiBinding;
    const r = router(() => claudeReply([item({ title: "FromClaude" })]));
    const out = await parseLines({ lines, env: { ANTHROPIC_API_KEY: KEY, AI: ai, GEMINI_API_KEY: GEMINI_KEY }, fetchImpl: r.fetchImpl });
    expect(out.items[0]!.title).toBe("FromClaude");
    expect(aiCalls).toBe(0);
    expect(r.hosts).toEqual(["api.anthropic.com"]);
    expect(out.diag).toContain("Claude");
  });

  it("falls back to Gemini on a Claude failure and records the reason in the diag", async () => {
    const r = router(() => new Response(JSON.stringify({ error: { message: "overloaded" } }), { status: 529 }));
    const out = await parseLines({ lines, env: { ANTHROPIC_API_KEY: KEY, GEMINI_API_KEY: GEMINI_KEY }, fetchImpl: r.fetchImpl });
    expect(out.items[0]!.title).toBe("FromGemini");
    expect(out.diag).toContain("Claude request failed: HTTP 529");
  });

  it("falls back when Claude returns no usable items", async () => {
    const r = router(() => claudeReply([]));
    const out = await parseLines({ lines, env: { ANTHROPIC_API_KEY: KEY, GEMINI_API_KEY: GEMINI_KEY }, fetchImpl: r.fetchImpl });
    expect(out.items[0]!.title).toBe("FromGemini");
    expect(out.diag).toContain("returned 0 usable items");
  });

  it("keeps template lines when every model fails and names Claude in the diag", async () => {
    const r = router(() => new Response("{}", { status: 401 }));
    const out = await parseLines({
      lines: ["Dune (Movie, 2021) | Notes: great", "something free form"],
      env: { ANTHROPIC_API_KEY: KEY },
      fetchImpl: r.fetchImpl,
    });
    expect(out.degraded).toBe(true);
    expect(out.items).toHaveLength(1);
    expect(out.diag).toContain("Claude request failed: HTTP 401");
    expect(out.diag).not.toContain(KEY);
  });

  it("does not call Claude without a key", async () => {
    const r = router(() => claudeReply([item()]));
    const out = await parseLines({ lines, env: { GEMINI_API_KEY: GEMINI_KEY }, fetchImpl: r.fetchImpl });
    expect(out.items[0]!.title).toBe("FromGemini");
    expect(r.hosts).toEqual([geminiUrl]);
  });
});
