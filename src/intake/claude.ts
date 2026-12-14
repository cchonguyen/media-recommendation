import type { SubrequestBudget } from "../google/api";
import { buildPrompt, GeminiError, readErrorDetail, validateGeminiItems, type ParsedItem } from "./gemini";
import type { IntakeEnv } from "./types";
import { normalizeShape, toJsonSchema } from "./workers-ai";

export const CLAUDE_DEFAULT_MODEL = "claude-haiku-5-5";
export const CLAUDE_DEFAULT_BASE_URL = "https://api.anthropic.com";
export const CLAUDE_TIMEOUT_MS = 20_000;
const TOOL = "record_items";

const SYSTEM =
  "You extract media titles from a personal inbox. Always answer by calling the record_items tool. Lines that name a film, show, book, game or podcast always yield an item.";

function errorBody(res: Response): Promise<string> {
  // Anthropic errors are { error: { message } }, the same shape readErrorDetail reads.
  return readErrorDetail(res);
}

/**
 * Anthropic Messages API with a forced tool call, so the reply is schema-shaped JSON.
 * ANTHROPIC_BASE_URL may point at a Cloudflare AI Gateway (`.../v1/<account>/<gateway>/anthropic`),
 * which records every request, latency and error. The key travels in a header only.
 * Failures throw GeminiError so callers handle one error type.
 */
export async function parseLinesWithClaude(input: {
  lines: string[];
  env: IntakeEnv;
  fetchImpl?: typeof fetch;
  budget?: SubrequestBudget;
}): Promise<{ items: ParsedItem[]; rejected: number; diag: string }> {
  const key = input.env.ANTHROPIC_API_KEY;
  if (!key) throw new GeminiError("Missing ANTHROPIC_API_KEY", 0);
  const model = input.env.ANTHROPIC_MODEL || CLAUDE_DEFAULT_MODEL;
  const base = (input.env.ANTHROPIC_BASE_URL || CLAUDE_DEFAULT_BASE_URL).replace(/\/+$/, "");
  input.budget?.take();
  let res: Response;
  try {
    res = await (input.fetchImpl ?? fetch)(`${base}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0,
        system: SYSTEM,
        tools: [{ name: TOOL, description: "Record the media items found in the numbered lines.", input_schema: toJsonSchema() }],
        tool_choice: { type: "tool", name: TOOL },
        messages: [{ role: "user", content: buildPrompt(input.lines) }],
      }),
      signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS),
    });
  } catch {
    throw new GeminiError("Claude request timed out or failed", 504);
  }
  if (!res.ok) {
    const detail = await errorBody(res);
    throw new GeminiError(`Claude request failed: HTTP ${res.status}${detail ? ` (${detail})` : ""}`, res.status, detail);
  }
  let parsed: unknown;
  try {
    const payload = (await res.json()) as { content?: { type?: string; name?: string; input?: unknown }[] };
    const block = payload.content?.find((b) => b.type === "tool_use" && b.name === TOOL);
    if (!block) throw new Error("no tool_use");
    parsed = block.input;
  } catch {
    throw new GeminiError("Claude response had no tool result", res.status);
  }
  const result = validateGeminiItems(normalizeShape(parsed, input.lines.length), input.lines.length);
  const diag =
    `Claude ${model} returned ${result.items.length} usable items, ${result.rejected} rejected` +
    (result.reasons.length ? ` (${result.reasons.slice(0, 3).join("; ")})` : "");
  return { items: result.items, rejected: result.rejected, diag };
}
