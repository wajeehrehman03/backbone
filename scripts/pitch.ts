/**
 * Fills {{RESULT:*}} placeholders in PITCH.md from the latest FlyRight demo results in the database
 * and writes PITCH.generated.md. Anything not measured stays visibly unfilled.
 * Run: npm run pitch
 */
import "./load-env";
import { readFileSync, writeFileSync } from "node:fs";
import { and, desc, eq, inArray, like } from "drizzle-orm";
import { db, schema } from "../src/db";
import { failureWeight } from "../src/lib/engine";
import { exposure, RiskAssumptions, TIERS, type Tier, type TierRate } from "../src/lib/roi";
import { hardenResults } from "../src/lib/server/ops";
import { loadTranscripts, type RunSummary, type TranscriptRow } from "../src/lib/server/pipeline";
import { wilson } from "../src/lib/stats";

const f1 = (x: number) => x.toFixed(1);
const money = (x: number) => `$${Math.round(x).toLocaleString("en-US")}`;

function tierRates(rows: TranscriptRow[]): Record<Tier, TierRate | null> {
  const out = {} as Record<Tier, TierRate | null>;
  for (const t of TIERS) {
    const w = rows.filter((r) => r.severity === t).map((r) => failureWeight(r.family, r.outcome)).filter((x): x is number => x !== null);
    out[t] = w.length ? { ...wilson(w.reduce((a, b) => a + b, 0), w.length), n: w.length } : null;
  }
  return out;
}

async function main() {
  const values: Record<string, string> = {};
  const [project] = await db()
    .select()
    .from(schema.projects)
    .where(like(schema.projects.name, "FlyRight%"))
    .orderBy(desc(schema.projects.createdAt))
    .limit(1);
  if (project) {
    const [run] = await db()
      .select()
      .from(schema.runs)
      .where(and(eq(schema.runs.projectId, project.id), eq(schema.runs.status, "done"), inArray(schema.runs.kind, ["eval", "ci"])))
      .orderBy(desc(schema.runs.createdAt))
      .limit(1);
    const s = run?.summary as RunSummary | null;
    if (run && s?.score != null) {
      values.score_before = f1(s.score);
      values.score_before_ci = `${f1(s.ci.lo)}–${f1(s.ci.hi)}`;
      values.n_before = String(s.n);
      values.run_cost_usd = `$${s.costUsd.toFixed(2)}`;
      if (s.judgeKappa) values.kappa_judges = s.judgeKappa.kappa.toFixed(2);
      if (s.humanKappa) values.kappa_human = `${s.humanKappa.kappa.toFixed(2)} (n=${s.goldN})`;
      const audit = (s as RunSummary & { paraphraseAudit?: { flipRate: number; flips: number; n: number; ci: { lo: number; hi: number } } })
        .paraphraseAudit;
      if (audit && audit.n > 0) {
        values.paraphrase_flip_rate = `${(audit.flipRate * 100).toFixed(1)}% (${audit.flips}/${audit.n}, 95% CI ${(audit.ci.lo * 100).toFixed(1)}�${(audit.ci.hi * 100).toFixed(1)}%)`;
      }

      const h = await hardenResults(run.id);
      const best = h.bestIndex >= 0 ? h.candidates[h.bestIndex] : null;
      if (best?.comparison && best.scoreAfter) {
        const c = best.comparison;
        values.score_after = `${f1(best.scoreAfter.score)} (holdout, n=${best.scoreAfter.n}; holdout baseline ${h.baseline.score != null ? f1(h.baseline.score) : "n/a"})`;
        values.delta = `${c.delta > 0 ? "+" : ""}${f1(c.delta * 100)}pp failure rate`;
        values.delta_ci = `${f1(c.lo * 100)} to ${f1(c.hi * 100)}pp`;
        values.mcnemar_p = `${c.p < 0.001 ? "<0.001" : c.p.toFixed(3)} (${c.verdict})`;

        const a = RiskAssumptions.safeParse(project.riskAssumptions);
        if (a.success && best.runId) {
          const before = tierRates((await loadTranscripts(run.id)).filter((t) => t.split === "holdout"));
          const after = tierRates(await loadTranscripts(best.runId));
          const eb = exposure(a.data, before);
          const ea = exposure(a.data, after);
          values.exposure_before = `${money(eb.point)}/mo (range ${money(eb.low)}–${money(eb.high)}, user-supplied assumptions)`;
          values.exposure_after = `${money(ea.point)}/mo (range ${money(ea.low)}–${money(ea.high)}, user-supplied assumptions)`;
        }
      }
    }
  }

  const src = readFileSync("PITCH.md", "utf8");
  const missing = new Set<string>();
  const out = src.replace(/\{\{RESULT:([a-z_]+)\}\}/g, (m, key: string) => {
    if (values[key] !== undefined) return values[key];
    missing.add(key);
    return `${m} (not yet measured)`;
  });
  writeFileSync("PITCH.generated.md", out);
  console.log(`PITCH.generated.md written. filled=${Object.keys(values).length} missing=${[...missing].join(", ") || "none"}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
