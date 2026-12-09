import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError } from "@/lib/auth";
import { handle } from "@/lib/http";
import { requireApiKey } from "@/lib/server/api-auth";
import { audit } from "@/lib/server/audit";
import { startEvalRun } from "@/lib/server/ops";
import { latestDoneRun } from "@/lib/server/runs";

const body = z.object({ projectId: z.string().uuid(), botId: z.string().uuid().optional() });

export const POST = handle(async (req: Request) => {
  const auth = await requireApiKey(req);
  const { projectId, botId } = body.parse(await req.json());
  if (projectId !== auth.projectId) throw new HttpError(403, "API key does not belong to this project");
  const [bot] = await db()
    .select()
    .from(schema.bots)
    .where(botId ? and(eq(schema.bots.id, botId), eq(schema.bots.projectId, projectId)) : eq(schema.bots.projectId, projectId))
    .limit(1);
  if (!bot) throw new HttpError(404, "No bot configured for this project");
  const baseline = await latestDoneRun(projectId);
  const run = await startEvalRun(projectId, bot.id, {}, "ci");
  if (baseline) await db().update(schema.runs).set({ baselineRunId: baseline.id }).where(eq(schema.runs.id, run.id));
  await audit("ci.run", { projectId, meta: { runId: run.id, keyId: auth.keyId } });
  return NextResponse.json({ runId: run.id, baselineRunId: baseline?.id ?? null }, { status: 201 });
});
