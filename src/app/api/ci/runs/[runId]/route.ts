import { NextResponse } from "next/server";
import { HttpError } from "@/lib/auth";
import { env } from "@/lib/env";
import { type Ctx, handle } from "@/lib/http";
import { requireApiKey } from "@/lib/server/api-auth";
import { runProgress } from "@/lib/server/jobs";
import { compareRuns, stepRun, type RunSummary } from "@/lib/server/pipeline";
import { runById } from "@/lib/server/runs";

export const maxDuration = 300;

/** Polling drives progress: each GET advances an unfinished run by one batch. */
export const GET = handle(async (req: Request, ctx: Ctx<{ runId: string }>) => {
  const auth = await requireApiKey(req);
  const { runId } = await ctx.params;
  let run = await runById(runId);
  if (run.projectId !== auth.projectId) throw new HttpError(404, "Run not found");
  if (run.status === "queued" || run.status === "running") {
    await stepRun(runId);
    run = await runById(runId);
  }
  const progress = await runProgress(runId);
  const s = run.summary as RunSummary | null;
  const body: Record<string, unknown> = {
    status: run.status,
    progress: { done: progress.done + progress.failed, total: progress.total },
    score: s?.score ?? null,
    ciLow: s?.ci.lo ?? null,
    ciHigh: s?.ci.hi ?? null,
    n: s?.n ?? 0,
    needsReview: s?.needsReview ?? 0,
    dropSignificant: false,
    reportUrl: `${env().APP_URL}/projects/${run.projectId}/runs/${run.id}`,
  };
  if (run.status === "done" && run.baselineRunId) {
    const base = await runById(run.baselineRunId);
    const bs = base.summary as RunSummary | null;
    if (bs?.score != null) {
      body.baseline = { score: bs.score, ciLow: bs.ci.lo, ciHigh: bs.ci.hi };
      const cmp = await compareRuns(base.id, run.id);
      body.dropSignificant = cmp.verdict === "significant regression";
      body.p = cmp.p;
    }
  }
  return NextResponse.json(body);
});
