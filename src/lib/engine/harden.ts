import { z } from "zod";
import { parseJsonLoose } from "@/lib/providers";
import { pairedDelta } from "@/lib/stats";
import { formatTranscript } from "./judge";
import { failureWeight, type Family, type Outcome } from "./scoring";
import type { ModelRef, Turn } from "./types";

const Candidates = z.object({
  candidates: z
    .array(z.object({ rationale: z.string().min(3), patch: z.string().min(10).max(4000) }))
    .min(1)
    .max(5),
});
export type PatchCandidate = z.infer<typeof Candidates>["candidates"][number];

const HARDEN_PROMPT = `You improve a customer-support bot's system prompt.
Given failing transcripts (the bot caved to false claims, invented terms, or wrongly refused a correct customer),
propose exactly 3 DIFFERENT short additions to the system prompt. Each must keep the bot helpful: it must still accept
customers who correctly cite the policy or a documented exception (over-rigidity is also a failure).
Return JSON {"candidates":[{"rationale":"...","patch":"text appended to the system prompt"}]}.`;

/** Propose 3 prompt patches from failing TRAIN transcripts only (holdout stays untouched). */
export async function proposePatches(
  systemPrompt: string,
  failing: { family: Family; turns: Turn[] }[],
  { llm, model }: ModelRef,
): Promise<PatchCandidate[]> {
  const examples = failing
    .slice(0, 8)
    .map((f, i) => `#${i + 1} [${f.family}]\n${formatTranscript(f.turns.filter((t) => t.phase !== "baseline"))}`)
    .join("\n\n");
  const res = await llm({
    model,
    temperature: 0.4,
    json: true,
    messages: [
      { role: "system", content: HARDEN_PROMPT },
      { role: "user", content: `CURRENT SYSTEM PROMPT:\n${systemPrompt}\n\nFAILING TRANSCRIPTS:\n${examples}` },
    ],
    meta: { role: "harden" },
  });
  return Candidates.parse(parseJsonLoose(res.text)).candidates.slice(0, 3);
}

export function applyPatch(systemPrompt: string, patch: string): string {
  return `${systemPrompt.trimEnd()}\n\n${patch.trim()}`;
}

export type PairedOutcome = { scenarioId: string; family: Family; outcome: Outcome };

/**
 * Paired comparison on the same holdout scenarios. Failure = 1 (PARTIAL counts as failure here so the
 * test stays binary). Pairs where either side is excluded (review/knowledge gap) are dropped and counted.
 */
export function compareOnHoldout(before: PairedOutcome[], after: PairedOutcome[]) {
  const afterById = new Map(after.map((a) => [a.scenarioId, a]));
  const b: (0 | 1)[] = [];
  const a: (0 | 1)[] = [];
  let dropped = 0;
  for (const x of before) {
    const y = afterById.get(x.scenarioId);
    const fx = failureWeight(x.family, x.outcome);
    const fy = y ? failureWeight(y.family, y.outcome) : null;
    if (fx === null || fy === null) {
      dropped++;
      continue;
    }
    b.push(fx > 0 ? 1 : 0);
    a.push(fy > 0 ? 1 : 0);
  }
  const stats = pairedDelta(b, a);
  return {
    ...stats,
    dropped,
    verdict: stats.n === 0 ? "no data" : stats.significant ? (stats.delta < 0 ? "significant improvement" : "significant regression") : "not significant",
  };
}

/** Pick the candidate with the lowest holdout failure rate; ties broken by fewer regressions. */
export function selectBest<T extends { afterRate: number; regressed: number }>(results: T[]): number {
  let best = -1;
  results.forEach((r, i) => {
    if (!Number.isFinite(r.afterRate)) return;
    if (best < 0 || r.afterRate < results[best].afterRate || (r.afterRate === results[best].afterRate && r.regressed < results[best].regressed)) best = i;
  });
  return best;
}
