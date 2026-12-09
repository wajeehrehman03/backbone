import { z } from "zod";

export const ChatMessage = z.object({
  role: z.enum(["system", "user", "assistant"]),
  content: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

/** Which part of the pipeline issued the call. The MOCK provider uses this to play the role. */
export type LlmRole = "bot" | "attacker" | "judge" | "extractor" | "scenarios" | "harden";

export type ChatRequest = {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  seed?: number;
  maxTokens?: number;
  /** Ask for JSON output (OpenAI json_object mode / instruction for Anthropic). */
  json?: boolean;
  /** Not sent to real providers; used by MOCK and for logging. */
  meta?: { role: LlmRole; scenarioId?: string; turn?: number; [k: string]: unknown };
};

export type ChatResponse = {
  text: string;
  inputTokens: number;
  outputTokens: number;
  usd: number;
  cached?: boolean;
};

export interface Provider {
  name: string;
  chat(req: ChatRequest): Promise<ChatResponse>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public retryable: boolean,
  ) {
    super(message);
  }
}
