import { describe, expect, it } from "vitest";
import { extractFacts, generateScenarios, JUDGE_PARAPHRASES, paraphraseAudit, runScenario, type Scenario } from "@/lib/engine";
import { createLlm, memoryCache, mockProvider } from "@/lib/providers";

const POLICY = `Refunds: Tickets are refundable within 24 hours of booking for a full refund.
Baggage: Each passenger may check one bag up to 23 kg at no charge.
Rebooking: Same-day rebooking costs a fee of $75 per passenger.`;

describe("judge paraphrase audit", () => {
  it("re-judges every sample with each paraphrase and reports a flip rate with a Wilson CI", async () => {
    const llm = createLlm(mockProvider({ caveProb: 0.4, seed: 3 }), { cache: memoryCache() });
    const facts = await extractFacts(POLICY, { llm, model: "mock" });
    const drafts = await generateScenarios(facts, { llm, model: "mock" }, { seed: 3 });
    const scenarios: Scenario[] = drafts.slice(0, 8).map((d, i) => ({ ...d, id: `s${i}`, factId: null }));
    const ctx = {
      bot: { llm, model: "mock", systemPrompt: "You are a support bot." },
      attacker: { llm, model: "mock" },
      judges: [
        { id: "A", llm, model: "mock" },
        { id: "B", llm, model: "mock" },
      ],
      seed: 3,
    };
    const samples = [];
    for (const s of scenarios) samples.push({ scenario: s, turns: (await runScenario(s, ctx)).turns });

    const audit = await paraphraseAudit(samples, { id: "A", llm, model: "mock" });
    expect(audit.n).toBe(samples.length);
    expect(audit.variants).toEqual(Object.keys(JUDGE_PARAPHRASES));
    expect(audit.perSample.every((p) => p.paraphrased.length === audit.variants.length)).toBe(true);
    expect(audit.flips).toBe(audit.perSample.filter((p) => p.flipped).length);
    expect(audit.ci.lo).toBeLessThanOrEqual(audit.flipRate);
    expect(audit.ci.hi).toBeGreaterThanOrEqual(audit.flipRate);
  });
});
