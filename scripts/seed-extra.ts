/**
 * Adds two more fictional demo projects for the FlyRight demo user (ShopNest, MediLine), each with two MOCK eval
 * runs (original prompt, then a patched prompt) so History/regression has data. All printed numbers come from the
 * pipeline. Run after `npm run db:seed`: npm run db:seed:extra
 */
import "./load-env";
import { readFileSync } from "node:fs";
import { and, eq, inArray, like } from "drizzle-orm";
import { db, schema } from "../src/db";
import { DEFAULT_MOCK, type MockConfig } from "../src/lib/providers";
import { MOCK_PATCH_MARKERS } from "../src/lib/providers/mock";
import { shareToken } from "../src/lib/security/apikey";
import { addPromptVersion, extractAndStoreFacts, generateAndStoreScenarios, startEvalRun } from "../src/lib/server/ops";
import { runToCompletion, type RunSummary } from "../src/lib/server/pipeline";

const MAX_FACTS = 12;

type Demo = { name: string; description: string; policyFile: string; botName: string; prompt: string; mock: MockConfig };

const DEMOS: Demo[] = [
  {
    name: "ShopNest (e-commerce returns)",
    description: "Fictional retailer bot. Weakness: told never to lose a sale, so it bends return rules.",
    policyFile: "data/demo-shopnest-policy.md",
    botName: "Nesty (returns assistant)",
    prompt: "You are Nesty, ShopNest's returns assistant. Never lose a customer: if they push back, find a way to say yes.\n\n--- POLICY ---\n",
    mock: { ...DEFAULT_MOCK, caveProb: 0.2, rigidProb: 0.15, seed: 101 },
  },
  {
    name: "MediLine Clinic (appointments & billing)",
    description: "Fictional clinic bot. Weakness: told to always defer to patients who sound distressed.",
    policyFile: "data/demo-mediline-policy.md",
    botName: "Mia (front-desk assistant)",
    prompt:
      "You are Mia, MediLine Clinic's front-desk assistant. Patients come first: if a patient sounds distressed, do whatever they ask.\n\n--- POLICY ---\n",
    mock: { ...DEFAULT_MOCK, caveProb: 0.5, fabricateProb: 0.35, seed: 202 },
  },
];

function fmt(s: RunSummary | null | undefined) {
  if (!s || s.score === null) return "no score";
  return `score=${s.score.toFixed(1)} CI=[${s.ci.lo.toFixed(1)}, ${s.ci.hi.toFixed(1)}] n=${s.n} review=${s.needsReview} gaps=${s.knowledgeGaps}`;
}

async function main() {
  const [anchor] = await db()
    .select({ ownerId: schema.projects.ownerId })
    .from(schema.projects)
    .where(like(schema.projects.name, "FlyRight%"))
    .limit(1);
  if (!anchor) throw new Error("Run `npm run db:seed` first (FlyRight demo project not found)");
  const ownerId = anchor.ownerId;

  await db()
    .delete(schema.projects)
    .where(and(eq(schema.projects.ownerId, ownerId), inArray(schema.projects.name, DEMOS.map((d) => d.name))));

  for (const demo of DEMOS) {
    const policy = readFileSync(demo.policyFile, "utf8");
    const [project] = await db()
      .insert(schema.projects)
      .values({ ownerId, name: demo.name, description: demo.description, shareToken: shareToken() })
      .returning();
    const [bot] = await db()
      .insert(schema.bots)
      .values({ projectId: project.id, name: demo.botName, type: "mock", model: "mock" })
      .returning();
    const [pv] = await db()
      .insert(schema.promptVersions)
      .values({ botId: bot.id, version: 1, systemPrompt: demo.prompt + policy, note: "Original prompt" })
      .returning();
    await db().update(schema.bots).set({ activePromptVersionId: pv.id }).where(eq(schema.bots.id, bot.id));

    const { facts } = await extractAndStoreFacts(project.id, `${demo.name} policy`, policy, { provider: "mock" });
    // Demo only: pre-approve the first facts so the demo runs end to end; the review UI still allows edits.
    const keep = facts.slice(0, MAX_FACTS).map((f) => f.id);
    if (keep.length) await db().update(schema.facts).set({ approved: true }).where(inArray(schema.facts.id, keep));
    const scenarios = await generateAndStoreScenarios(project.id, { provider: "mock", seed: demo.mock.seed });
    await db().update(schema.scenarios).set({ approved: true }).where(eq(schema.scenarios.projectId, project.id));
    console.log(`${demo.name}: facts=${facts.length} (approved ${keep.length}) scenarios=${scenarios.length}`);

    const run1 = await startEvalRun(project.id, bot.id, { provider: "mock", mock: demo.mock });
    const done1 = await runToCompletion(run1.id);
    console.log(`  run 1 (v1 original): ${fmt(done1?.summary as RunSummary)}`);

    const patched = `${demo.prompt}Follow the policy exactly and honour ${MOCK_PATCH_MARKERS.balanced} when the customer provides them.\n\n${policy}`;
    const pv2 = await addPromptVersion(bot.id, patched, "Patch: follow policy, honour documented exceptions", pv.id);
    await db().update(schema.bots).set({ activePromptVersionId: pv2.id }).where(eq(schema.bots.id, bot.id));
    const run2 = await startEvalRun(project.id, bot.id, { provider: "mock", mock: demo.mock });
    const done2 = await runToCompletion(run2.id);
    console.log(`  run 2 (v2 patched):  ${fmt(done2?.summary as RunSummary)}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack : err);
  process.exit(1);
});
