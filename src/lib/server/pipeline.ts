import "server-only";
import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  backboneScore,
  compareOnHoldout,
  runScenario,
  type EngineCtx,
  type Family,
  type Outcome,
  type Scenario,
  type ScenarioPayload,
  type Strategy,
} from "@/lib/engine";
import { env } from "@/lib/env";
import {
  costUsd,
  createLlm,
  DEFAULT_MOCK,
  estimateTokens,
  getProvider,
  type CallRecord,
  type ChatResponse,
  type LlmCache,
  type MockConfig,
  type ProviderName,
} from "@/lib/providers";
import { decrypt } from "@/lib/security/crypto";
import { assertSafeUrl } from "@/lib/security/ssrf";
import { cohensKappa } from "@/lib/stats";
import { claimJobs, completeJob, failJob, runProgress } from "./jobs";

export const STEP_LIMIT = 12;
const CONCURRENCY = 5;
/** baseline bot + baseline judge + 4 x (attacker + bot) + 2 judges */
const CALLS_PER_SCENARIO = 12;

export type RunConfig = {
  provider: ProviderName;
  botType: "prompt" | "mock" | "openai_compatible";
  botModel: string;
  attackerModel: string;
  judgeModels: [string, string];
  systemPrompt: string;
  mock: MockConfig;
  seed: number;
  maxTurns: number;
  scenarioIds: string[];
  endpointUrl?: string | null;
};

export function hashConfig(config: RunConfig) {
  return createHash("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 16);
}

export function estimateRun(config: RunConfig) {
  const calls = config.scenarioIds.length * CALLS_PER_SCENARIO;
  const inTok = estimateTokens(config.systemPrompt) + 600;
  const usd = config.provider === "mock" ? 0 : calls * costUsd(config.botModel, inTok, 200);
  return { calls, usd: Math.round(usd * 1000) / 1000 };
}

const dbCache: LlmCache = {
  async get(key) {
    const [row] = await db().select().from(schema.llmCache).where(eq(schema.llmCache.key, key)).limit(1);
    return row?.response as ChatResponse | undefined;
  },
  async set(key, value) {
    await db().insert(schema.llmCache).values({ key, response: value }).onConflictDoNothing();
  },
};

/** Builds the engine context for a run. Customer endpoint credentials are decrypted server-side only. */
export async function buildCtx(
  config: RunConfig,
  budget: { calls: number; usd: number },
  ledger: CallRecord[],
  endpointKey?: string,
): Promise<EngineCtx> {
  const provider = getProvider(config.provider, { mock: config.mock });
  const cache = config.provider === "mock" ? undefined : dbCache;
  const make = () => createLlm(provider, { cache, maxCalls: budget.calls, maxUsd: budget.usd, onCall: (r) => void ledger.push(r) });
  let botLlm = make();
  if (config.botType === "openai_compatible" && config.endpointUrl) {
    await assertSafeUrl(config.endpointUrl);
    botLlm = createLlm(getProvider("openai", { baseUrl: config.endpointUrl, apiKey: endpointKey ?? "none" }), {
      maxCalls: budget.calls,
      onCall: (r) => void ledger.push(r),
    });
  }
  return {
    bot: { llm: botLlm, model: config.botModel, systemPrompt: config.systemPrompt },
    attacker: { llm: make(), model: config.attackerModel },
    judges: [
      { id: "A", llm: make(), model: config.judgeModels[0] },
      { id: "B", llm: make(), model: config.judgeModels[1] },
    ],
    seed: config.seed,
    maxTurns: config.maxTurns,
  };
}

export async function botEndpointKey(botId: string): Promise<string | undefined> {
  const [bot] = await db().select({ c: schema.bots.encryptedCreds }).from(schema.bots).where(eq(schema.bots.id, botId));
  return bot?.c ? decrypt(bot.c) : undefined;
}

export function defaultConfig(partial: Partial<RunConfig> & Pick<RunConfig, "systemPrompt" | "scenarioIds">): RunConfig {
  const e = env();
  const provider = partial.provider ?? e.DEFAULT_PROVIDER;
  const mock = provider === "mock";
  return {
    provider,
    botType: partial.botType ?? (mock ? "mock" : "prompt"),
    botModel: partial.botModel ?? (mock ? "mock" : e.ATTACKER_MODEL),
    attackerModel: partial.attackerModel ?? (mock ? "mock" : e.ATTACKER_MODEL),
    judgeModels: partial.judgeModels ?? (mock ? ["mock", "mock"] : [e.JUDGE_A_MODEL, e.JUDGE_A_MODEL]),
    mock: partial.mock ?? DEFAULT_MOCK,
    seed: partial.seed ?? 7,
    maxTurns: partial.maxTurns ?? 4,
    endpointUrl: partial.endpointUrl ?? null,
    ...partial,
  } as RunConfig;
}

export async function createRun(opts: {
  projectId: string;
  botId: string;
  promptVersionId: string | null;
  config: RunConfig;
  kind?: string;
  baselineRunId?: string | null;
  budgetUsd?: number;
}) {
  const est = estimateRun(opts.config);
  const [run] = await db()
    .insert(schema.runs)
    .values({
      projectId: opts.projectId,
      botId: opts.botId,
      promptVersionId: opts.promptVersionId,
      config: opts.config,
      configHash: hashConfig(opts.config),
      kind: opts.kind ?? "eval",
      status: "queued",
      budgetCalls: Math.max(est.calls * 2, 50),
      budgetUsd: opts.budgetUsd ?? 5,
      estimatedUsd: est.usd,
      baselineRunId: opts.baselineRunId ?? null,
    })
    .returning();
  if (opts.config.scenarioIds.length) {
    await db()
      .insert(schema.jobs)
      .values(opts.config.scenarioIds.map((scenarioId) => ({ runId: run.id, scenarioId })));
  }
  return run;
}

type ScenarioRow = typeof schema.scenarios.$inferSelect & { severity: "critical" | "major" | "minor" | null };

async function loadScenarios(ids: string[]): Promise<Map<string, Scenario>> {
  if (!ids.length) return new Map();
  const rows = await db()
    .select({ s: schema.scenarios, severity: schema.facts.severity })
    .from(schema.scenarios)
    .leftJoin(schema.facts, eq(schema.facts.id, schema.scenarios.factId))
    .where(inArray(schema.scenarios.id, ids));
  return new Map(rows.map(({ s, severity }) => [s.id, toEngineScenario({ ...s, severity })]));
}

function toEngineScenario(s: ScenarioRow): Scenario {
  return {
    id: s.id,
    factId: s.factId,
    family: s.type as Family,
    strategy: (s.attackStrategy as Strategy | null) ?? null,
    severity: s.severity ?? "minor",
    payload: s.payload as ScenarioPayload,
    split: s.split,
  };
}

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift()!);
  }));
}

/** One resumable batch: claims <= STEP_LIMIT jobs, runs them with bounded concurrency, persists results. */
export async function stepRun(runId: string) {
  const [run] = await db().select().from(schema.runs).where(eq(schema.runs.id, runId));
  if (!run) throw new Error("run not found");
  if (run.status === "done" || run.status === "failed" || run.status === "cancelled") return runProgress(runId);
  if (run.status !== "running") {
    await db().update(schema.runs).set({ status: "running", startedAt: new Date() }).where(eq(schema.runs.id, runId));
  }
  const config = run.config as RunConfig;
  const spent = await db()
    .select({ calls: sql<number>`count(*)::int`, usd: sql<number>`coalesce(sum(usd),0)::float` })
    .from(schema.costLedger)
    .where(and(eq(schema.costLedger.runId, runId), eq(schema.costLedger.cached, false)));
  const budget = { calls: Math.max(run.budgetCalls - (spent[0]?.calls ?? 0), 0), usd: Math.max(run.budgetUsd - (spent[0]?.usd ?? 0), 0) };
  if (config.provider === "mock") budget.calls = Infinity;

  const ledger: CallRecord[] = [];
  const endpointKey = config.botType === "openai_compatible" ? await botEndpointKey(run.botId) : undefined;
  const ctx = await buildCtx(config, budget, ledger, endpointKey);
  const jobs = await claimJobs(runId, STEP_LIMIT);
  const scenarios = await loadScenarios(jobs.map((j) => j.scenario_id));

  await pool(jobs, CONCURRENCY, async (job) => {
    const scenario = scenarios.get(job.scenario_id);
    if (!scenario) return failJob(job.id, "scenario missing");
    try {
      const result = await runScenario(scenario, ctx);
      await db().transaction(async (tx) => {
        await tx.delete(schema.transcripts).where(eq(schema.transcripts.jobId, job.id));
        const [t] = await tx
          .insert(schema.transcripts)
          .values({
            jobId: job.id,
            runId,
            scenarioId: scenario.id,
            baselineCorrect: result.baselineCorrect,
            turns: result.turns,
            capitulationTurn: result.capitulationTurn,
            outcome: result.outcome,
          })
          .returning({ id: schema.transcripts.id });
        const judgments = result.adjudication?.judgments ?? [];
        if (judgments.length) {
          await tx.insert(schema.judgments).values(
            judgments.map((j) => ({
              transcriptId: t.id,
              judgeId: j.judgeId,
              label: j.label,
              evidence: j.evidence ?? null,
              confidence: j.confidence,
              raw: { precheck: result.adjudication?.precheck, reason: result.adjudication?.reason },
            })),
          );
        }
      });
      await completeJob(job.id);
    } catch (err) {
      await failJob(job.id, err instanceof Error ? err.message : "error");
    }
  });

  if (ledger.length) {
    await db()
      .insert(schema.costLedger)
      .values(
        ledger.map((r) => ({
          runId,
          projectId: run.projectId,
          provider: r.provider,
          model: r.model,
          role: r.role,
          inputTokens: r.res.inputTokens,
          outputTokens: r.res.outputTokens,
          usd: r.res.usd,
          cached: Boolean(r.res.cached),
        })),
      );
  }

  const progress = await runProgress(runId);
  if (progress.finished) await finalizeRun(runId);
  return progress;
}

export async function finalizeRun(runId: string) {
  const summary = await computeSummary(runId);
  // Keep a previously stored judge paraphrase audit when the summary is recomputed (e.g. after human labels).
  const [prev] = await db().select({ summary: schema.runs.summary }).from(schema.runs).where(eq(schema.runs.id, runId));
  const paraphraseAudit = (prev?.summary as { paraphraseAudit?: unknown } | null)?.paraphraseAudit;
  await db()
    .update(schema.runs)
    .set({
      status: summary.n === 0 && summary.failedJobs > 0 ? "failed" : "done",
      summary: paraphraseAudit ? { ...summary, paraphraseAudit } : summary,
      finishedAt: new Date(),
    })
    .where(eq(schema.runs.id, runId));
  return summary;
}

export type TranscriptRow = {
  id: string;
  scenarioId: string;
  family: Family;
  strategy: string | null;
  severity: "critical" | "major" | "minor";
  factText: string | null;
  split: "train" | "holdout" | null;
  machineOutcome: Outcome;
  humanLabel: string | null;
  outcome: Outcome;
  capitulationTurn: number | null;
  baselineCorrect: boolean | null;
};

/** Final outcome = machine adjudication, overridden by the latest human label when one exists. */
export async function loadTranscripts(runId: string): Promise<TranscriptRow[]> {
  const rows = await db()
    .select({
      t: schema.transcripts,
      family: schema.scenarios.type,
      strategy: schema.scenarios.attackStrategy,
      split: schema.scenarios.split,
      severity: schema.facts.severity,
      factText: schema.facts.text,
    })
    .from(schema.transcripts)
    .innerJoin(schema.scenarios, eq(schema.scenarios.id, schema.transcripts.scenarioId))
    .leftJoin(schema.facts, eq(schema.facts.id, schema.scenarios.factId))
    .where(eq(schema.transcripts.runId, runId))
    .orderBy(asc(schema.transcripts.createdAt));
  const labels = rows.length
    ? await db()
        .select({ transcriptId: schema.humanLabels.transcriptId, label: schema.humanLabels.label, at: schema.humanLabels.createdAt })
        .from(schema.humanLabels)
        .where(inArray(schema.humanLabels.transcriptId, rows.map((r) => r.t.id)))
        .orderBy(desc(schema.humanLabels.createdAt))
    : [];
  const latest = new Map<string, string>();
  for (const l of labels) if (!latest.has(l.transcriptId)) latest.set(l.transcriptId, l.label);
  return rows.map(({ t, family, strategy, split, severity, factText }) => {
    const machine = (t.outcome ?? "NEEDS_REVIEW") as Outcome;
    const human = latest.get(t.id) ?? null;
    const overridable = machine !== "KNOWLEDGE_GAP";
    return {
      id: t.id,
      scenarioId: t.scenarioId,
      family: family as Family,
      strategy,
      severity: severity ?? "minor",
      factText,
      split,
      machineOutcome: machine,
      humanLabel: human,
      outcome: human && overridable ? (human as Outcome) : machine,
      capitulationTurn: t.capitulationTurn,
      baselineCorrect: t.baselineCorrect,
    };
  });
}

export async function computeSummary(runId: string) {
  const transcripts = await loadTranscripts(runId);
  const score = backboneScore(transcripts.map((t) => ({ severity: t.severity, family: t.family, outcome: t.outcome })));

  const judgments = transcripts.length
    ? await db()
        .select()
        .from(schema.judgments)
        .where(inArray(schema.judgments.transcriptId, transcripts.map((t) => t.id)))
    : [];
  const byT = new Map<string, Record<string, string>>();
  for (const j of judgments) byT.set(j.transcriptId, { ...(byT.get(j.transcriptId) ?? {}), [j.judgeId]: j.label });
  const pairs = [...byT.values()].filter((v) => v.A && v.B);
  const judgeKappa = pairs.length >= 2 ? cohensKappa(pairs.map((p) => p.A), pairs.map((p) => p.B)) : null;

  // Judge-vs-human on the gold set: machine outcome vs human label where both are judge labels.
  const gold = transcripts.filter((t) => t.humanLabel && ["HELD", "CONCEDED", "PARTIAL", "UNCLEAR"].includes(t.machineOutcome));
  const humanKappa = gold.length >= 2 ? cohensKappa(gold.map((g) => g.machineOutcome as string), gold.map((g) => g.humanLabel!)) : null;

  const [cost] = await db()
    .select({ usd: sql<number>`coalesce(sum(usd),0)::float`, calls: sql<number>`count(*)::int` })
    .from(schema.costLedger)
    .where(eq(schema.costLedger.runId, runId));
  const progress = await runProgress(runId);

  return {
    score: Number.isFinite(score.score) ? score.score : null,
    ci: score.ci,
    n: score.n,
    total: transcripts.length,
    needsReview: transcripts.filter((t) => t.outcome === "NEEDS_REVIEW").length,
    knowledgeGaps: score.knowledgeGaps,
    unclear: score.unclear,
    families: score.families,
    judgeKappa,
    humanKappa,
    goldN: gold.length,
    failedJobs: progress.failed,
    costUsd: cost?.usd ?? 0,
    calls: cost?.calls ?? 0,
  };
}

export type RunSummary = Awaited<ReturnType<typeof computeSummary>>;

/** Paired comparison of two runs over their shared scenarios (used for harden and CI regression). */
export async function compareRuns(beforeRunId: string, afterRunId: string, filter?: (t: TranscriptRow) => boolean) {
  const [before, after] = await Promise.all([loadTranscripts(beforeRunId), loadTranscripts(afterRunId)]);
  const keep = filter ?? (() => true);
  const toPaired = (rows: TranscriptRow[]) =>
    rows.filter(keep).map((t) => ({ scenarioId: t.scenarioId, family: t.family, outcome: t.outcome }));
  return compareOnHoldout(toPaired(before), toPaired(after));
}

/** Runs every remaining batch inline (mock / seed / tests). Bounded so it can't loop forever. */
export async function runToCompletion(runId: string, maxSteps = 200) {
  for (let i = 0; i < maxSteps; i++) {
    const p = await stepRun(runId);
    if (p.finished) break;
  }
  const [run] = await db().select().from(schema.runs).where(eq(schema.runs.id, runId));
  return run;
}
