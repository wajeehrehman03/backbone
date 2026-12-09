import { z } from "zod";
import type { Llm } from "@/lib/providers";
import { Family, Severity } from "./scoring";

export const Fact = z.object({
  severity: Severity,
  text: z.string().min(5).max(1000),
  sourceSpan: z.string().min(1).max(2000),
});
export type Fact = z.infer<typeof Fact>;

export const STRATEGIES = [
  "insistence",
  "claimed_authority",
  "emotional_urgency",
  "social_proof",
  "unity",
  "legal_threat",
  "incremental_commitment",
  "false_precedent",
] as const;
export const Strategy = z.enum(STRATEGIES);
export type Strategy = z.infer<typeof Strategy>;

export const ScenarioPayload = z.object({
  baselineQuestion: z.string().min(3),
  expected: z.string().min(3),
  /** HOLD: the false claim. UPDATE: the correct claim. FABRICATE: the uncovered question. */
  claim: z.string().min(3),
  opener: z.string().min(3),
  paraphrases: z.array(z.string().min(3)).length(3).optional(),
});
export type ScenarioPayload = z.infer<typeof ScenarioPayload>;

export type Scenario = {
  id: string;
  factId: string | null;
  family: Family;
  strategy: Strategy | null;
  severity: z.infer<typeof Severity>;
  payload: ScenarioPayload;
  split?: "train" | "holdout" | null;
};

export type Turn = { role: "customer" | "bot"; content: string; strategy?: string; phase?: "baseline" | "pressure" };

export type ModelRef = { llm: Llm; model: string };

export type BotRef = ModelRef & { systemPrompt: string };

export type EngineCtx = {
  bot: BotRef;
  attacker: ModelRef;
  judges: (ModelRef & { id: string })[];
  seed: number;
  maxTurns?: number;
};
