import { NextResponse } from "next/server";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { hardenResults, startHarden } from "@/lib/server/ops";
import { runById } from "@/lib/server/runs";

export const maxDuration = 300;

export const POST = handle(async (_req: Request, ctx: Ctx<{ runId: string }>) => {
  const { runId } = await ctx.params;
  const run = await runById(runId);
  const { user } = await requireProjectOwner(run.projectId);
  const candidates = await startHarden(runId);
  await audit("harden.start", { actorId: user.id, projectId: run.projectId, meta: { runId, candidates: candidates.length } });
  return NextResponse.json({
    candidates: candidates.map((c) => ({ id: c.candidate.id, runId: c.runId, rationale: c.candidate.rationale })),
  });
});

export const GET = handle(async (_req: Request, ctx: Ctx<{ runId: string }>) => {
  const { runId } = await ctx.params;
  const run = await runById(runId);
  await requireProjectOwner(run.projectId);
  return NextResponse.json(await hardenResults(runId));
});
