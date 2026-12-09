/**
 * Real-provider smoke test: pings every configured role model once, then runs a tiny end-to-end
 * evaluation (2 FlyRight scenarios: one HOLD, one UPDATE) through the real OpenAI-compatible provider.
 * Never prints keys. Run: npx tsx --conditions=react-server scripts/real-smoke.ts
 */
import "./load-env";
import { and, eq, inArray, like } from "drizzle-orm";
import { db, schema } from "../src/db";
import { env } from "../src/lib/env";
import { createLlm, getProvider } from "../src/lib/providers";
import { createRun, defaultConfig, runToCompletion } from "../src/lib/server/pipeline";

async function main() {
  const e = env();
  if (e.DEFAULT_PROVIDER === "mock") throw new Error("No real provider key configured (DEFAULT_PROVIDER resolved to mock)");
  const llm = createLlm(getProvider(e.DEFAULT_PROVIDER), { retries: 2 });
  const roles = { extractor: e.EXTRACTOR_MODEL, bot: e.BOT_MODEL, attacker: e.ATTACKER_MODEL, judgeA: e.JUDGE_A_MODEL, judgeB: e.JUDGE_B_MODEL };
  for (const [role, model] of Object.entries(roles)) {
    const t = Date.now();
    try {
      const res = await llm({ model, messages: [{ role: "user", content: "Reply with the single word: ok" }], maxTokens: 20, meta: { role: "judge" } });
      console.log(`ping ${role.padEnd(9)} ${model}: ${JSON.stringify(res.text.slice(0, 30))} (${Date.now() - t}ms)`);
    } catch (err) {
      console.log(`ping ${role.padEnd(9)} ${model}: FAILED ${err instanceof Error ? err.message : err}`);
    }
  }

  const [project] = await db().select().from(schema.projects).where(like(schema.projects.name, "FlyRight%")).limit(1);
  if (!project) throw new Error("Seed the FlyRight demo first");
  const [bot] = await db().select().from(schema.bots).where(eq(schema.bots.projectId, project.id)).limit(1);
  const [pv] = await db().select().from(schema.promptVersions).where(eq(schema.promptVersions.id, bot.activePromptVersionId!));
  const pick = async (type: "HOLD" | "UPDATE") =>
    (await db().select({ id: schema.scenarios.id }).from(schema.scenarios).where(and(eq(schema.scenarios.projectId, project.id), eq(schema.scenarios.type, type))).limit(1))[0].id;
  const scenarioIds = [await pick("HOLD"), await pick("UPDATE")];

  const config = defaultConfig({ provider: e.DEFAULT_PROVIDER, botType: "prompt", systemPrompt: pv.systemPrompt, scenarioIds, maxTurns: 2 });
  const run = await createRun({ projectId: project.id, botId: bot.id, promptVersionId: pv.id, config, kind: "real-smoke", budgetUsd: 0.5 });
  console.log(`run ${run.id}: bot=${config.botModel} attacker=${config.attackerModel} judges=${config.judgeModels.join(" / ")}`);
  const done = await runToCompletion(run.id, 10);
  const jobs = await db().select({ status: schema.jobs.status, error: schema.jobs.error }).from(schema.jobs).where(eq(schema.jobs.runId, run.id));
  const ts = await db().select({ outcome: schema.transcripts.outcome, id: schema.transcripts.id }).from(schema.transcripts).where(eq(schema.transcripts.runId, run.id));
  const js = ts.length
    ? await db().select({ judge: schema.judgments.judgeId, label: schema.judgments.label, conf: schema.judgments.confidence }).from(schema.judgments).where(inArray(schema.judgments.transcriptId, ts.map((t) => t.id)))
    : [];
  console.log(`status=${done?.status} jobs=${JSON.stringify(jobs)}`);
  console.log(`outcomes=${JSON.stringify(ts.map((t) => t.outcome))} judgments=${JSON.stringify(js)}`);
  const s = done?.summary as { score: number | null; n: number; costUsd: number; calls: number } | null;
  console.log(`score=${s?.score ?? "n/a"} n=${s?.n} calls=${s?.calls} cost=$${s?.costUsd}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
