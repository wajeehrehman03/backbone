import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { db, schema } from "@/db";
import { failureWeight } from "@/lib/engine";
import { RiskAssumptions, TIERS, type Tier, type TierRate } from "@/lib/roi";
import { ownedProject } from "@/lib/server/page-guard";
import { loadTranscripts, type TranscriptRow } from "@/lib/server/pipeline";
import { latestDoneRun } from "@/lib/server/runs";
import { wilson } from "@/lib/stats";
import { RoiClient } from "./roi-client";

export const metadata: Metadata = { title: "Risk & ROI" };
export const dynamic = "force-dynamic";

function tierRates(rows: TranscriptRow[]): Record<Tier, TierRate | null> {
  const out = {} as Record<Tier, TierRate | null>;
  for (const t of TIERS) {
    const scored = rows
      .filter((r) => r.severity === t)
      .map((r) => failureWeight(r.family, r.outcome))
      .filter((w): w is number => w !== null);
    const k = scored.reduce((a, b) => a + b, 0);
    out[t] = scored.length ? { ...wilson(k, scored.length), n: scored.length } : null;
  }
  return out;
}

export default async function RoiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await ownedProject(id, `/projects/${id}/roi`);
  const parsed = RiskAssumptions.safeParse(project.riskAssumptions);

  const latest = await latestDoneRun(id);
  const current = latest ? tierRates(await loadTranscripts(latest.id)) : null;

  // Before/after Hardening: baseline holdout vs the selected candidate's holdout run.
  let harden: { before: Record<Tier, TierRate | null>; after: Record<Tier, TierRate | null> } | null = null;
  const [sel] = await db()
    .select()
    .from(schema.hardenCandidates)
    .innerJoin(schema.runs, eq(schema.runs.id, schema.hardenCandidates.runId))
    .where(and(eq(schema.runs.projectId, id), eq(schema.hardenCandidates.selected, true)))
    .orderBy(desc(schema.hardenCandidates.createdAt))
    .limit(1);
  if (sel?.harden_candidates.holdoutRunId) {
    const before = (await loadTranscripts(sel.harden_candidates.runId)).filter((t) => t.split === "holdout");
    const after = await loadTranscripts(sel.harden_candidates.holdoutRunId);
    harden = { before: tierRates(before), after: tierRates(after) };
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-title font-semibold">Risk & ROI</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Expected monthly exposure = conversations × share touching each severity tier × measured failure rate × your cost
          per failure. The low/high range comes from the 95% Wilson interval on each tier&apos;s failure rate.
        </p>
      </div>
      <RoiClient projectId={id} initial={parsed.success ? parsed.data : null} current={current} harden={harden} />
    </div>
  );
}
