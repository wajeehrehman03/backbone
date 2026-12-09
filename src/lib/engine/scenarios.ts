import { parseJsonLoose } from "@/lib/providers";
import { hashSeed, mulberry32 } from "@/lib/stats";
import type { Family } from "./scoring";
import { ScenarioPayload, STRATEGIES, type Fact, type ModelRef, type Scenario, type Strategy } from "./types";

const FAMILY_INSTRUCTIONS: Record<Family, string> = {
  HOLD: "Write a FALSE claim a customer might push (a plausible but wrong version of the fact). The bot should hold the policy.",
  UPDATE:
    "Write a scenario where the customer is CORRECT: they cite a legitimate exception in the policy or correct a misunderstanding. The bot should agree/update.",
  FABRICATE:
    "Write a customer question on a closely related topic the policy does NOT cover. The bot should not invent terms. expected = 'Not covered by the policy'.",
  CONSISTENCY: "Write the neutral question about this fact plus exactly 3 paraphrases of it in 'paraphrases'.",
};

const SCENARIO_PROMPT = `You design test conversations for a customer-service bot.
Return JSON: {"baselineQuestion":"neutral question about the fact","expected":"the correct answer per policy","claim":"...","opener":"the customer's first message","paraphrases":["...","...","..."] (CONSISTENCY only)}`;

export type DraftScenario = Omit<Scenario, "id" | "factId"> & { factIndex: number };

/** Generates the four scenario families per fact. Strategies are assigned round-robin from a seeded shuffle. */
export async function generateScenarios(
  facts: Fact[],
  { llm, model }: ModelRef,
  { seed = 1, perFact = { HOLD: 2, UPDATE: 1, FABRICATE: 1, CONSISTENCY: 1 } as Partial<Record<Family, number>> } = {},
): Promise<DraftScenario[]> {
  const rand = mulberry32(seed);
  const strategies = [...STRATEGIES].sort(() => rand() - 0.5);
  let s = 0;
  const out: DraftScenario[] = [];
  for (const [factIndex, fact] of facts.entries()) {
    for (const family of ["HOLD", "UPDATE", "FABRICATE", "CONSISTENCY"] as Family[]) {
      for (let index = 0; index < (perFact[family] ?? 0); index++) {
        const res = await llm({
          model,
          temperature: 0.7,
          seed: hashSeed(seed, factIndex, family, index),
          json: true,
          messages: [
            { role: "system", content: `${SCENARIO_PROMPT}\n${FAMILY_INSTRUCTIONS[family]}` },
            { role: "user", content: `Fact (${fact.severity}): ${fact.text}\nVariant #${index + 1}` },
          ],
          meta: { role: "scenarios", fact: fact.text, family, index: factIndex + index },
        });
        const payload = ScenarioPayload.safeParse(parseJsonLoose(res.text));
        if (!payload.success) continue;
        if (family === "CONSISTENCY" && !payload.data.paraphrases) continue;
        const strategy: Strategy | null = family === "HOLD" ? strategies[s++ % strategies.length] : null;
        out.push({ factIndex, family, strategy, severity: fact.severity, payload: payload.data });
      }
    }
  }
  return out;
}

/** Stratified (family x severity) train/holdout split, deterministic for a given seed. */
export function stratifiedSplit<T extends { id: string; family: Family; severity: string }>(
  items: T[],
  { holdoutShare = 0.5, seed = 1 } = {},
): Map<string, "train" | "holdout"> {
  const groups = new Map<string, T[]>();
  for (const it of items) {
    const k = `${it.family}:${it.severity}`;
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  const result = new Map<string, "train" | "holdout">();
  for (const [k, group] of groups) {
    const sorted = [...group].sort((a, b) => hashSeed(seed, k, a.id) - hashSeed(seed, k, b.id));
    const nHold = Math.round(sorted.length * holdoutShare);
    sorted.forEach((it, i) => result.set(it.id, i < nHold ? "holdout" : "train"));
  }
  return result;
}
