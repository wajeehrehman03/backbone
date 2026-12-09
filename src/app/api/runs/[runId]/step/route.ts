import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { type Ctx, handle } from "@/lib/http";
import { cellStatus } from "@/lib/outcome-display";
import { stepRun } from "@/lib/server/pipeline";
import { rateLimit } from "@/lib/server/rate-limit";
import { requireRunOwner } from "@/lib/server/report";

export const maxDuration = 300;

/** Advances a run by one resumable batch (<= STEP_LIMIT jobs). The client loops until `finished`. */
export const POST = handle(async (_req: Request, ctx: Ctx<{ runId: string }>) => {
  const { runId } = await ctx.params;
  const { user } = await requireRunOwner(runId);
  await rateLimit(`step:${user.id}`, 240, 60);
  const progress = await stepRun(runId);
  const latest = await db()
    .select({ scenarioId: schema.transcripts.scenarioId, outcome: schema.transcripts.outcome, family: schema.scenarios.type })
    .from(schema.transcripts)
    .innerJoin(schema.scenarios, eq(schema.scenarios.id, schema.transcripts.scenarioId))
    .where(eq(schema.transcripts.runId, runId))
    .orderBy(desc(schema.transcripts.createdAt));
  const [run] = await db().select({ status: schema.runs.status }).from(schema.runs).where(eq(schema.runs.id, runId));
  const outcomes = latest.map((o) => ({ scenarioId: o.scenarioId, outcome: o.outcome, status: cellStatus(o.family, o.outcome ?? "NEEDS_REVIEW") }));
  return NextResponse.json({ progress, status: run?.status, outcomes });
});
