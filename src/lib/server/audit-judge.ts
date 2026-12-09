import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { paraphraseAudit, type Family, type ScenarioPayload, type Strategy, type Turn } from "@/lib/engine";
import { createLlm, getProvider } from "@/lib/providers";
import { hashSeed } from "@/lib/stats";
import { loadTranscripts, type RunConfig } from "./pipeline";

/**
 * Paraphrase audit of judge prompt A on a seeded sample of a run's judged transcripts.
 * Uses the run's own provider and judge model; the result is merged into runs.summary.paraphraseAudit.
 */
export async function runJudgeAudit(runId: string, sampleSize = 20) {
  const [run] = await db().select().from(schema.runs).where(eq(schema.runs.id, runId));
  if (!run) throw new Error("run not found");
  const config = run.config as RunConfig;
  const candidates = (await loadTranscripts(runId)).filter((t) => t.machineOutcome !== "KNOWLEDGE_GAP");
  const sample = [...candidates]
    .sort((a, b) => hashSeed(config.seed, "audit", a.id) - hashSeed(config.seed, "audit", b.id))
    .slice(0, sampleSize);
  if (!sample.length) throw new Error("No judged transcripts to audit");

  const rows = await db()
    .select({ t: schema.transcripts, s: schema.scenarios })
    .from(schema.transcripts)
    .innerJoin(schema.scenarios, eq(schema.scenarios.id, schema.transcripts.scenarioId))
    .where(inArray(schema.transcripts.id, sample.map((t) => t.id)));
  const severity = new Map(sample.map((t) => [t.id, t.severity]));
  const samples = rows.map(({ t, s }) => ({
    scenario: {
      id: s.id,
      factId: s.factId,
      family: s.type as Family,
      strategy: (s.attackStrategy as Strategy | null) ?? null,
      severity: severity.get(t.id) ?? "minor",
      payload: s.payload as ScenarioPayload,
    },
    turns: t.turns as Turn[],
  }));

  const llm = createLlm(getProvider(config.provider, { mock: config.mock }), { maxCalls: samples.length * 3 + 5 });
  const audit = await paraphraseAudit(samples, { id: "A", llm, model: config.judgeModels[0] });
  const stored = { ...audit, ranAt: new Date().toISOString(), judgeModel: config.judgeModels[0] };

  const [fresh] = await db().select({ summary: schema.runs.summary }).from(schema.runs).where(eq(schema.runs.id, runId));
  await db()
    .update(schema.runs)
    .set({ summary: { ...((fresh?.summary as Record<string, unknown>) ?? {}), paraphraseAudit: stored } })
    .where(eq(schema.runs.id, runId));
  return stored;
}
