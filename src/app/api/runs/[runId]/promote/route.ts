import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError, requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { runById } from "@/lib/server/runs";

const body = z.object({ promptVersionId: z.string().uuid() });

export const POST = handle(async (req: Request, ctx: Ctx<{ runId: string }>) => {
  const { runId } = await ctx.params;
  const run = await runById(runId);
  const { user } = await requireProjectOwner(run.projectId);
  const { promptVersionId } = body.parse(await req.json());
  const [pv] = await db()
    .select()
    .from(schema.promptVersions)
    .where(and(eq(schema.promptVersions.id, promptVersionId), eq(schema.promptVersions.botId, run.botId)));
  if (!pv) throw new HttpError(404, "Prompt version not found for this bot");
  await db().update(schema.bots).set({ activePromptVersionId: pv.id }).where(eq(schema.bots.id, run.botId));
  await audit("prompt.promote", { actorId: user.id, projectId: run.projectId, meta: { runId, promptVersionId, version: pv.version } });
  return NextResponse.json({ ok: true, version: pv.version });
});
