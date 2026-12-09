import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { anthropicProvider } from "./anthropic";
import { mockProvider, type MockConfig } from "./mock";
import { openAiProvider } from "./openai";
import { ProviderError, type ChatRequest, type ChatResponse, type Provider } from "./types";

export * from "./types";
export { costUsd, estimateTokens, priceFor } from "./pricing";
export { DEFAULT_MOCK, mockProvider, type MockConfig } from "./mock";

export type ProviderName = "mock" | "openai" | "anthropic";

/** Builds a provider from server env. Keys never leave the server. */
export function getProvider(name: ProviderName, opts: { mock?: Partial<MockConfig>; apiKey?: string; baseUrl?: string } = {}): Provider {
  if (name === "mock") return mockProvider(opts.mock);
  if (name === "openai") {
    const apiKey = opts.apiKey ?? env().OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");
    return openAiProvider({ apiKey, baseUrl: opts.baseUrl ?? process.env.OPENAI_BASE_URL });
  }
  const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured");
  return anthropicProvider({ apiKey, baseUrl: opts.baseUrl });
}

/** Pluggable cache so the pipeline runs in tests without a database. */
export interface LlmCache {
  get(key: string): Promise<ChatResponse | undefined>;
  set(key: string, value: ChatResponse): Promise<void>;
}

export function memoryCache(): LlmCache {
  const m = new Map<string, ChatResponse>();
  return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v) };
}

export type CallRecord = { provider: string; model: string; role: string; res: ChatResponse };

/** An LLM handle: provider + cache + budget + ledger hook. Everything in the engine calls through this. */
export type Llm = (req: ChatRequest) => Promise<ChatResponse>;

export class BudgetExceededError extends Error {}

export function cacheKey(provider: string, req: ChatRequest): string {
  return createHash("sha256")
    .update(JSON.stringify({ provider, model: req.model, messages: req.messages, temperature: req.temperature ?? 0, seed: req.seed, json: req.json, meta: req.meta }))
    .digest("hex");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createLlm(
  provider: Provider,
  {
    cache,
    maxCalls = Infinity,
    maxUsd = Infinity,
    onCall,
    retries = 3,
    backoffMs = 400,
  }: {
    cache?: LlmCache;
    maxCalls?: number;
    maxUsd?: number;
    onCall?: (rec: CallRecord) => void | Promise<void>;
    retries?: number;
    backoffMs?: number;
  } = {},
): Llm & { usage: () => { calls: number; usd: number } } {
  let calls = 0;
  let usd = 0;
  const llm = async (req: ChatRequest): Promise<ChatResponse> => {
    const key = cacheKey(provider.name, req);
    const hit = await cache?.get(key);
    if (hit) {
      await onCall?.({ provider: provider.name, model: req.model, role: req.meta?.role ?? "unknown", res: { ...hit, usd: 0, cached: true } });
      return { ...hit, cached: true };
    }
    if (calls >= maxCalls || usd >= maxUsd) throw new BudgetExceededError("Run budget exhausted");
    let lastErr: unknown;
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        calls++;
        const res = await provider.chat(req);
        usd += res.usd;
        if (res.text.trim()) await cache?.set(key, res);
        await onCall?.({ provider: provider.name, model: req.model, role: req.meta?.role ?? "unknown", res });
        return res;
      } catch (err) {
        lastErr = err;
        if (err instanceof ProviderError && !err.retryable) break;
        await sleep(backoffMs * 2 ** attempt + Math.random() * 100);
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("LLM call failed");
  };
  return Object.assign(llm, { usage: () => ({ calls, usd }) });
}

/** Parse a JSON object from model output, tolerating code fences and leading prose. */
export function parseJsonLoose(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON object in model output");
  return JSON.parse(body.slice(start, end + 1));
}
