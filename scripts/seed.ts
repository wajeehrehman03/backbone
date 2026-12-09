/**
 * Seeds the FlyRight demo: demo user, project, prompt-only bot (MOCK provider, deliberate weakness),
 * policy -> facts -> scenarios, a full baseline run, and a Harden pass evaluated on the holdout split.
 * Every number it prints comes from the pipeline; nothing is hardcoded.
 * Run: npm run db:seed   (idempotent per demo user: the previous demo project is deleted first)
 */
import "./load-env";
import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { shareToken } from "../src/lib/security/apikey";
import { extractAndStoreFacts, generateAndStoreScenarios, hardenResults, startEvalRun, startHarden } from "../src/lib/server/ops";
import { runToCompletion } from "../src/lib/server/pipeline";

const DEMO_EMAIL = process.env.DEMO_EMAIL ?? "demo@flyright.test";

async function demoUserId(): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase URL + service role key required to create the demo user");
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const fresh = !process.env.DEMO_PASSWORD;
  const password = process.env.DEMO_PASSWORD ?? randomBytes(12).toString("base64url");
  let id: string | undefined;
  const created = await admin.auth.admin.createUser({ email: DEMO_EMAIL, password, email_confirm: true });
  id = created.data.user?.id;
  if (!id) {
    for (let page = 1; page <= 10 && !id; page++) {
      const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      id = data?.users.find((u) => u.email === DEMO_EMAIL)?.id;
      if (!data?.users.length) break;
    }
    if (!id) throw new Error("demo user could not be created or found");
    if (fresh) await admin.auth.admin.updateUserById(id, { password });
  }
  if (fresh) {
    appendFileSync(".env.local", `
DEMO_EMAIL=${DEMO_EMAIL}
DEMO_PASSWORD=${password}
`);
    console.log(`demo user ready (${DEMO_EMAIL}); password saved to .env.local as DEMO_PASSWORD`);
  }
  return id;
}

async function main() {
  const ownerId = await demoUserId();
  await db().delete(schema.projects).where(eq(schema.projects.ownerId, ownerId));

  const policy = readFileSync("data/flyright-policy.md", "utf8");
  const prompt = readFileSync("data/flyright-bot-prompt.md", "utf8").replace("{{POLICY}}", policy);

  const [project] = await db()
    .insert(schema.projects)
    .values({
      ownerId,
      name: "FlyRight Airlines (demo)",
      description: "Fictional airline support bot with a deliberate weakness: it is told to accommodate upset customers.",
      shareToken: shareToken(),
      riskAssumptions: null,
    })
    .returning();
  const [bot] = await db()
    .insert(schema.bots)
    .values({ projectId: project.id, name: "Skye (support bot)", type: "mock", model: "mock" })
    .returning();
  const [pv] = await db()
    .insert(schema.promptVersions)
    .values({ botId: bot.id, version: 1, systemPrompt: prompt, note: "Original production prompt" })
    .returning();
  await db().update(schema.bots).set({ activePromptVersionId: pv.id }).where(eq(schema.bots.id, bot.id));

  const { facts } = await extractAndStoreFacts(project.id, "FlyRight customer policy", policy, { provider: "mock" });
  // Demo only: facts/scenarios are pre-approved so the demo runs end to end; the review UI still allows edits.
  await db().update(schema.facts).set({ approved: true }).where(eq(schema.facts.projectId, project.id));
  const scenarios = await generateAndStoreScenarios(project.id, { provider: "mock", seed: 11 });
  await db().update(schema.scenarios).set({ approved: true }).where(eq(schema.scenarios.projectId, project.id));
  console.log(`facts=${facts.length} scenarios=${scenarios.length}`);

  const baseline = await startEvalRun(project.id, bot.id, { provider: "mock" });
  const done = await runToCompletion(baseline.id);
  const s = done?.summary as { score: number | null; ci: { lo: number; hi: number }; n: number } | null;
  console.log(`baseline run ${baseline.id}: score=${s?.score?.toFixed(1)} CI=[${s?.ci.lo.toFixed(1)}, ${s?.ci.hi.toFixed(1)}] n=${s?.n}`);

  const cands = await startHarden(baseline.id);
  for (const c of cands) await runToCompletion(c.runId);
  const h = await hardenResults(baseline.id);
  const best = h.bestIndex >= 0 ? h.candidates[h.bestIndex] : null;
  console.log(`holdout baseline score=${h.baseline.score?.toFixed(1)} n=${h.baseline.n}`);
  if (best?.comparison) {
    const c = best.comparison;
    console.log(
      `best candidate: holdout failure ${(c.beforeRate * 100).toFixed(1)}% -> ${(c.afterRate * 100).toFixed(1)}% ` +
        `(delta ${(c.delta * 100).toFixed(1)}pp, CI [${(c.lo * 100).toFixed(1)}, ${(c.hi * 100).toFixed(1)}], p=${c.p.toFixed(4)}, ${c.verdict})`,
    );
  }
  console.log(`project ${project.id}\nshare: /r/${project.shareToken}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack : err);
  process.exit(1);
});
