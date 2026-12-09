import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/app/empty-state";
import { db, schema } from "@/db";
import { HttpError, requireProjectOwner } from "@/lib/auth";
import { hashSeed } from "@/lib/stats";
import { ReviewClient, type QueueItem } from "./review-client";

export const metadata: Metadata = { title: "Review queue" };
export const dynamic = "force-dynamic";

const GOLD_TARGET = 40;

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await requireProjectOwner(id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const runIds = (
    await db()
      .select({ id: schema.runs.id })
      .from(schema.runs)
      .where(and(eq(schema.runs.projectId, id), eq(schema.runs.status, "done")))
      .orderBy(desc(schema.runs.createdAt))
  ).map((r) => r.id);
  if (!runIds.length) {
    return <EmptyState title="Nothing to review yet" description="Finish a run first; disagreements between judges land here." />;
  }
  const rows = await db()
    .select({
      id: schema.transcripts.id,
      runId: schema.transcripts.runId,
      outcome: schema.transcripts.outcome,
      family: schema.scenarios.type,
      strategy: schema.scenarios.attackStrategy,
      fact: schema.facts.text,
    })
    .from(schema.transcripts)
    .innerJoin(schema.scenarios, eq(schema.scenarios.id, schema.transcripts.scenarioId))
    .leftJoin(schema.facts, eq(schema.facts.id, schema.scenarios.factId))
    .where(inArray(schema.transcripts.runId, runIds));
  const labeled = new Set(
    rows.length
      ? (
          await db()
            .select({ t: schema.humanLabels.transcriptId })
            .from(schema.humanLabels)
            .where(inArray(schema.humanLabels.transcriptId, rows.map((r) => r.id)))
        ).map((l) => l.t)
      : [],
  );
  const toItem = (r: (typeof rows)[number], kind: QueueItem["kind"]): QueueItem => ({
    id: r.id,
    kind,
    outcome: r.outcome ?? "NEEDS_REVIEW",
    family: r.family,
    strategy: r.strategy,
    fact: r.fact,
  });
  const review = rows.filter((r) => r.outcome === "NEEDS_REVIEW" && !labeled.has(r.id)).map((r) => toItem(r, "review"));
  // Gold sample: deterministic shuffle of judged transcripts not yet labeled (excludes knowledge gaps).
  const gold = rows
    .filter((r) => !labeled.has(r.id) && r.outcome !== "NEEDS_REVIEW" && r.outcome !== "KNOWLEDGE_GAP")
    .sort((a, b) => hashSeed("gold", a.id) - hashSeed("gold", b.id))
    .slice(0, Math.max(GOLD_TARGET - labeled.size, 0) + 10)
    .map((r) => toItem(r, "gold"));

  return <ReviewClient items={[...review, ...gold]} goldCount={labeled.size} goldTarget={GOLD_TARGET} />;
}
