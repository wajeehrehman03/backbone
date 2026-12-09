import { z } from "zod";
import { costUsd } from "./pricing";
import { ProviderError, type ChatRequest, type ChatResponse, type Provider } from "./types";

const AnthropicResponse = z.object({
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).optional(),
});

/** Anthropic Messages API via plain fetch. System messages are hoisted to the `system` field. */
export function anthropicProvider({
  apiKey,
  baseUrl = "https://api.anthropic.com/v1",
  fetchImpl = fetch,
}: {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}): Provider {
  return {
    name: "anthropic",
    async chat(req: ChatRequest): Promise<ChatResponse> {
      const system = req.messages
        .filter((m) => m.role === "system")
        .map((m) => m.content)
        .join("\n\n");
      const messages = req.messages.filter((m) => m.role !== "system");
      const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/messages`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: req.model,
          system: req.json ? `${system}\n\nRespond with a single JSON object only.` : system || undefined,
          messages,
          temperature: req.temperature ?? 0,
          max_tokens: req.maxTokens ?? 800,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        throw new ProviderError(`anthropic ${res.status}`, res.status === 429 || res.status === 529 || res.status >= 500);
      }
      const parsed = AnthropicResponse.parse(await res.json());
      const inputTokens = parsed.usage?.input_tokens ?? 0;
      const outputTokens = parsed.usage?.output_tokens ?? 0;
      return {
        text: parsed.content.map((c) => c.text ?? "").join(""),
        inputTokens,
        outputTokens,
        usd: costUsd(req.model, inputTokens, outputTokens),
      };
    },
  };
}
