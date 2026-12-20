// OpenRouter adapter (server-only). Structured JSON output, timeout, bounded retry, spend guard.
// Fixed instructions live in src/prompts (versioned); user content is passed as data, never as instructions.
import "server-only";
import { config, aiEnabled } from "./config";
import { reserve, CapReached } from "./spend";

type Json = Record<string, unknown>;
const spend = { day: "", usd: 0 };
const hits = new Map<string, number[]>();

export class AiUnavailable extends Error {}

export function rateLimit(ip: string) {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= config.openrouter.perIpPerMinute) return false;
  arr.push(now);
  hits.set(ip, arr);
  return true;
}

function guardSpend(estimateUsd: number) {
  const today = new Date().toISOString().slice(0, 10);
  if (spend.day !== today) { spend.day = today; spend.usd = 0; }
  if (spend.usd + estimateUsd > config.openrouter.dailyCapUsd) throw new AiUnavailable("budget_exhausted");
  spend.usd += estimateUsd; // reserve before the call; settled below from reported usage
  return (actual: number | null) => { if (actual != null) spend.usd += actual - estimateUsd; };
}

export async function structured<T extends Json>(opts: {
  system: string;
  input: Json;
  schemaName: string;
  schema: Json;
  maxTokens?: number;
  estimateUsd?: number;
}): Promise<T> {
  if (!aiEnabled()) throw new AiUnavailable("disabled");
  const fuse = guardSpend(opts.estimateUsd ?? 0.002);
  let ledger: (usd: number | null) => Promise<void>;
  try {
    ledger = await reserve("text", opts.estimateUsd ?? 0.002, config.openrouter.dailyCapUsd);
  } catch (e) {
    fuse(0);
    throw new AiUnavailable(e instanceof CapReached ? e.message : "ledger_error");
  }
  const settle = (usd: number | null) => { fuse(usd); void ledger(usd); };
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${config.openrouter.key}`,
          "Content-Type": "application/json",
          "X-Title": "Slopworld",
        },
        body: JSON.stringify({
          model: config.openrouter.textModel,
          max_tokens: opts.maxTokens ?? 600,
          messages: [
            { role: "system", content: opts.system },
            { role: "user", content: JSON.stringify(opts.input) },
          ],
          response_format: { type: "json_schema", json_schema: { name: opts.schemaName, strict: true, schema: opts.schema } },
          usage: { include: true },
        }),
      });
      if (res.status === 429 || res.status >= 500) { lastErr = new Error(`upstream ${res.status}`); continue; }
      if (!res.ok) throw new AiUnavailable(`upstream ${res.status}`);
      const data = await res.json();
      settle(typeof data?.usage?.cost === "number" ? data.usage.cost : null);
      const text = data?.choices?.[0]?.message?.content;
      return JSON.parse(typeof text === "string" ? text : "{}") as T;
    } catch (e) {
      lastErr = e;
      if (e instanceof AiUnavailable) throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  settle(0);
  throw new AiUnavailable(String(lastErr));
}

/** Images API (POST /api/v1/images). Returns PNG bytes. Caller must have reserved budget. */
export async function generateImage(prompt: string): Promise<{ bytes: Buffer; costUsd: number | null; model: string }> {
  if (!aiEnabled()) throw new AiUnavailable("disabled");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 110_000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/images", {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${config.openrouter.key}`, "Content-Type": "application/json", "X-Title": "Slopworld" },
      body: JSON.stringify({
        model: config.openrouter.imageModel,
        prompt,
        n: 1,
        size: "1024x1024",
        quality: "medium",
        output_format: "png",
        background: "transparent",
        response_format: "b64_json",
      }),
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new AiUnavailable(`image_upstream_${res.status}:${t.slice(0, 160)}`);
    }
    const data = await res.json();
    const item = data?.data?.[0];
    let bytes: Buffer | null = null;
    if (item?.b64_json) bytes = Buffer.from(item.b64_json, "base64");
    else if (item?.url) bytes = Buffer.from(await (await fetch(item.url)).arrayBuffer());
    if (!bytes) throw new AiUnavailable("image_empty");
    const cost = typeof data?.usage?.cost === "number" ? data.usage.cost : null;
    return { bytes, costUsd: cost, model: config.openrouter.imageModel };
  } finally {
    clearTimeout(timer);
  }
}
