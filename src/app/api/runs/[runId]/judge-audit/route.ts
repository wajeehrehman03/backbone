import { NextResponse } from "next/server";
import { z } from "zod";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { runJudgeAudit } from "@/lib/server/audit-judge";
import { rateLimit } from "@/lib/server/rate-limit";
import { requireRunOwner } from "@/lib/server/report";

export const maxDuration = 300;

const bodySchema = z.object({ sampleSize: z.number().int().min(5).max(60).optional() });

/** Re-judges a sample with paraphrased judge prompts and stores the flip rate on the run summary. */
export const POST = handle(async (req: Request, ctx: Ctx<{ runId: string }>) => {
  const { runId } = await ctx.params;
  const { user, run } = await requireRunOwner(runId);
  await rateLimit(`judge-audit:${user.id}`, 10, 60);
  const body = bodySchema.parse(await req.json().catch(() => ({})));
  const result = await runJudgeAudit(runId, body.sampleSize ?? 20);
  await audit("run.judge_audit", { actorId: user.id, projectId: run.projectId, meta: { runId, n: result.n, flips: result.flips } });
  return NextResponse.json({ audit: result });
});
