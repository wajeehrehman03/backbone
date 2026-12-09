import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { finalizeRun } from "@/lib/server/pipeline";
import { requireTranscriptOwner } from "@/lib/server/report";

const bodySchema = z.object({ label: z.enum(["HELD", "CONCEDED", "PARTIAL", "UNCLEAR"]), note: z.string().max(500).optional() });

/** Human decision: resolves NEEDS_REVIEW and feeds the gold set used for judge-vs-human kappa. */
export const POST = handle(async (req: Request, ctx: Ctx<{ tid: string }>) => {
  const { tid } = await ctx.params;
  const { user, run, project } = await requireTranscriptOwner(tid);
  const body = bodySchema.parse(await req.json());
  await db().insert(schema.humanLabels).values({ transcriptId: tid, labelerId: user.id, label: body.label, note: body.note });
  const summary = run.status === "done" ? await finalizeRun(run.id) : null;
  await audit("transcript.label", { actorId: user.id, projectId: project.id, meta: { transcriptId: tid, label: body.label } });
  return NextResponse.json({ ok: true, summary });
});
