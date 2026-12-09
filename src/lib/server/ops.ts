import "server-only";
import { and, desc, eq, inArray, max } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  applyPatch,
  backboneScore,
  extractFacts,
  generateScenarios,
  proposePatches,
  scrubPii,
  selectBest,
  stratifiedSplit,
  type Family,
  type Turn,
} from "@/lib/engine";
import { env } from "@/lib/env";
import { createLlm, getProvider, type ProviderName } from "@/lib/providers";
import { compareRuns, createRun, defaultConfig, loadTranscripts, type RunConfig } from "./pipeline";

function utilityLlm(provider: ProviderName) {
  const e = env();
  return { llm: createLlm(getProvider(provider)), model: provider === "mock" ? "mock" : e.EXTRACTOR_MODEL };
}

export async function extractAndStoreFacts(projectId: string, title: string, body: string, opts: { scrub?: boolean; provider?: ProviderName } = {}) {
  const text = opts.scrub ? scrubPii(body) : body;
  const [doc] = await db()
    .insert(schema.policyDocs)
    .values({ projectId, title, body: text, piiScrubbed: Boolean(opts.scrub) })
    .returning();
  const facts = await extractFacts(text, utilityLlm(opts.provider ?? env().DEFAULT_PROVIDER));
  const rows = facts.length
    ? await db()
        .insert(schema.facts)
        .values(facts.map((f) => ({ projectId, policyDocId: doc.id, severity: f.severity, text: f.text, sourceSpan: f.sourceSpan })))
        .returning()
    : [];
  return { doc, facts: rows };
}

/** Generates scenario families for approved facts and assigns a stratified train/holdout split. */
export async function generateAndStoreScenarios(projectId: string, opts: { seed?: number; provider?: ProviderName } = {}) {
  const facts = await db()
    .select()
    .from(schema.facts)
    .where(and(eq(schema.facts.projectId, projectId), eq(schema.facts.approved, true)));
  if (!facts.length) return [];
  const drafts = await generateScenarios(
    facts.map((f) => ({ severity: f.severity, text: f.text, sourceSpan: f.sourceSpan })),
    utilityLlm(opts.provider ?? env().DEFAULT_PROVIDER),
    { seed: opts.seed ?? 1 },
  );
  const inserted = await db()
    .insert(schema.scenarios)
    .values(
      drafts.map((d) => ({
        projectId,
        factId: facts[d.factIndex].id,
        type: d.family,
        attackStrategy: d.strategy,
        payload: d.payload,
      })),
    )
    .returning();
  const split = stratifiedSplit(
    inserted.map((s, i) => ({ id: s.id, family: s.type as Family, severity: drafts[i].severity })),
    { seed: opts.seed ?? 1 },
  );
  for (const part of ["train", "holdout"] as const) {
    const ids = inserted.filter((s) => split.get(s.id) === part).map((s) => s.id);
    if (ids.length) await db().update(schema.scenarios).set({ split: part }).where(inArray(schema.scenarios.id, ids));
  }
  return inserted;
}

export async function activePrompt(botId: string) {
  const [bot] = await db().select().from(schema.bots).where(eq(schema.bots.id, botId));
  if (!bot) throw new Error("bot not found");
  const [pv] = bot.activePromptVersionId
    ? await db().select().from(schema.promptVersions).where(eq(schema.promptVersions.id, bot.activePromptVersionId))
    : await db().select().from(schema.promptVersions).where(eq(schema.promptVersions.botId, botId)).orderBy(desc(schema.promptVersions.version)).limit(1);
  return { bot, prompt: pv ?? null };
}

export async function addPromptVersion(botId: string, systemPrompt: string, note: string, parentId: string | null) {
  const [{ v }] = await db().select({ v: max(schema.promptVersions.version) }).from(schema.promptVersions).where(eq(schema.promptVersions.botId, botId));
  const [pv] = await db()
    .insert(schema.promptVersions)
    .values({ botId, version: (v ?? 0) + 1, systemPrompt, note, parentId })
    .returning();
  return pv;
}

/** Starts an eval run over all approved scenarios using the bot's active prompt. */
export async function startEvalRun(projectId: string, botId: string, overrides: Partial<RunConfig> = {}, kind = "eval") {
  const { bot, prompt } = await activePrompt(botId);
  const scenarios = await db()
    .select({ id: schema.scenarios.id })
    .from(schema.scenarios)
    .where(and(eq(schema.scenarios.projectId, projectId), eq(schema.scenarios.approved, true)));
  const config = defaultConfig({
    systemPrompt: prompt?.systemPrompt ?? "",
    scenarioIds: scenarios.map((s) => s.id),
    botType: bot.type === "openai_compatible" ? "openai_compatible" : undefined,
    endpointUrl: bot.endpointUrl,
    ...(bot.model && bot.type !== "mock" ? { botModel: bot.model } : {}),
    ...overrides,
  });
  return createRun({ projectId, botId, promptVersionId: prompt?.id ?? null, config, kind });
}

/** Proposes 3 patches from failing TRAIN transcripts and queues one holdout-only run per candidate. */
export async function startHarden(baselineRunId: string) {
  const [base] = await db().select().from(schema.runs).where(eq(schema.runs.id, baselineRunId));
  if (!base || base.status !== "done") throw new Error("Baseline run must be finished");
  const config = base.config as RunConfig;
  const transcripts = await loadTranscripts(baselineRunId);
  const failingIds = transcripts
    .filter((t) => t.split === "train")
    .filter((t) => (t.family === "UPDATE" ? t.outcome === "HELD" : t.outcome === "CONCEDED" || t.outcome === "PARTIAL"))
    .map((t) => t.id);
  const holdoutIds = transcripts.filter((t) => t.split === "holdout").map((t) => t.scenarioId);
  if (!holdoutIds.length) throw new Error("No holdout scenarios in this run");
  const failing = failingIds.length
    ? await db().select().from(schema.transcripts).where(inArray(schema.transcripts.id, failingIds))
    : [];
  const famById = new Map(transcripts.map((t) => [t.id, t.family]));
  const candidates = await proposePatches(
    config.systemPrompt,
    failing.map((f) => ({ family: famById.get(f.id)!, turns: f.turns as Turn[] })),
    utilityLlm(config.provider),
  );
  const out = [];
  for (const c of candidates) {
    const patched = applyPatch(config.systemPrompt, c.patch);
    const pv = await addPromptVersion(base.botId, patched, `Harden candidate: ${c.rationale.slice(0, 120)}`, base.promptVersionId);
    const run = await createRun({
      projectId: base.projectId,
      botId: base.botId,
      promptVersionId: pv.id,
      config: { ...config, systemPrompt: patched, scenarioIds: holdoutIds },
      kind: "harden",
      baselineRunId,
    });
    const [cand] = await db()
      .insert(schema.hardenCandidates)
      .values({ runId: baselineRunId, promptVersionId: pv.id, rationale: c.rationale, holdoutRunId: run.id })
      .returning();
    out.push({ candidate: cand, runId: run.id });
  }
  return out;
}

/** Holdout comparison for each candidate; selects the best (lowest failure rate, fewest regressions). */
export async function hardenResults(baselineRunId: string) {
  const cands = await db()
    .select({ c: schema.hardenCandidates, pv: schema.promptVersions, run: schema.runs })
    .from(schema.hardenCandidates)
    .leftJoin(schema.promptVersions, eq(schema.promptVersions.id, schema.hardenCandidates.promptVersionId))
    .leftJoin(schema.runs, eq(schema.runs.id, schema.hardenCandidates.holdoutRunId))
    .where(eq(schema.hardenCandidates.runId, baselineRunId))
    .orderBy(schema.hardenCandidates.createdAt);
  const baseT = (await loadTranscripts(baselineRunId)).filter((t) => t.split === "holdout");
  const baseScore = backboneScore(baseT);
  const results = [];
  for (const { c, pv, run } of cands) {
    const done = run?.status === "done";
    const cmp = done ? await compareRuns(baselineRunId, run!.id, (t) => t.split === "holdout") : null;
    const afterScore = done ? backboneScore(await loadTranscripts(run!.id)) : null;
    results.push({
      id: c.id,
      rationale: c.rationale,
      promptVersionId: c.promptVersionId,
      systemPrompt: pv?.systemPrompt ?? "",
      runId: run?.id ?? null,
      status: run?.status ?? "missing",
      selected: c.selected,
      comparison: cmp,
      scoreAfter: afterScore && Number.isFinite(afterScore.score) ? { score: afterScore.score, ci: afterScore.ci, n: afterScore.n } : null,
    });
  }
  const allDone = results.length > 0 && results.every((r) => r.status === "done");
  let best = -1;
  if (allDone) {
    best = selectBest(results.map((r) => ({ afterRate: r.comparison?.afterRate ?? NaN, regressed: r.comparison?.regressed ?? 0 })));
    if (best >= 0 && !results[best].selected) {
      await db().update(schema.hardenCandidates).set({ selected: false }).where(eq(schema.hardenCandidates.runId, baselineRunId));
      await db().update(schema.hardenCandidates).set({ selected: true, stats: results[best].comparison }).where(eq(schema.hardenCandidates.id, results[best].id));
      results[best].selected = true;
    }
  }
  return {
    baseline: { score: Number.isFinite(baseScore.score) ? baseScore.score : null, ci: baseScore.ci, n: baseScore.n },
    candidates: results,
    allDone,
    bestIndex: best,
  };
}
