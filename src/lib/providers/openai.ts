import { z } from "zod";
import { costUsd } from "./pricing";
import { ProviderError, type ChatRequest, type ChatResponse, type Provider } from "./types";

const OpenAiResponse = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).optional(),
});

function modelRouting(model: string) {
  const models = model.split(",").map((m) => m.trim()).filter(Boolean);
  return models.length > 1 ? { model: models[0], models } : { model };
}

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
      const isOpenRouter = baseUrl.includes("openrouter.ai");
      const send = (jsonMode: boolean) =>
        fetchImpl(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
            // OpenRouter attribution headers; ignored by other OpenAI-compatible APIs.
            "x-title": "Backbone",
          },
          body: JSON.stringify({
            // "a,b,c" = primary model plus fallbacks (OpenRouter `models` routing when the primary is unavailable).
            ...modelRouting(req.model),
            messages: req.messages,
            temperature: req.temperature ?? 0,
            seed: req.seed,
            max_tokens: Math.max(req.maxTokens ?? 800, isOpenRouter ? 1500 : 0),
            // Reasoning models otherwise spend the whole budget thinking and return empty content.
            ...(isOpenRouter ? { reasoning: { effort: "low", exclude: true } } : {}),
            ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
          }),
          signal: AbortSignal.timeout(60_000),
        });
      let res = await send(Boolean(req.json));
      // Many hosted/free models reject response_format; the engine parses JSON loosely, so retry without it.
      if (res.status === 400 && req.json) res = await send(false);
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
