import { NextResponse } from "next/server";
import { type Ctx, handle } from "@/lib/http";
import { getRunReport, requireRunOwner } from "@/lib/server/report";

export const GET = handle(async (_req: Request, ctx: Ctx<{ runId: string }>) => {
  const { runId } = await ctx.params;
  await requireRunOwner(runId);
  return NextResponse.json(await getRunReport(runId));
});
