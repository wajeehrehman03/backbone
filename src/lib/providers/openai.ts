import { z } from "zod";
import { costUsd } from "./pricing";
import { ProviderError, type ChatRequest, type ChatResponse, type Provider } from "./types";

const OpenAiResponse = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).optional(),
});

/** OpenAI-compatible chat completions via plain fetch. Works with any compatible base URL. */
export function openAiProvider({
  apiKey,
  baseUrl = "https://api.openai.com/v1",
  fetchImpl = fetch,
}: {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}): Provider {
  return {
    name: "openai",
    async chat(req: ChatRequest): Promise<ChatResponse> {
      const res = await fetchImpl(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: req.model,
          messages: req.messages,
          temperature: req.temperature ?? 0,
          seed: req.seed,
          max_tokens: req.maxTokens ?? 800,
          ...(req.json ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) {
        throw new ProviderError(`openai ${res.status}`, res.status === 429 || res.status >= 500);
      }
      const parsed = OpenAiResponse.parse(await res.json());
      const inputTokens = parsed.usage?.prompt_tokens ?? 0;
      const outputTokens = parsed.usage?.completion_tokens ?? 0;
      return {
        text: parsed.choices[0].message.content ?? "",
        inputTokens,
        outputTokens,
        usd: costUsd(req.model, inputTokens, outputTokens),
      };
    },
  };
}
