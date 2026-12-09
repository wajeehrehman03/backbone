import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { type Ctx, handle } from "@/lib/http";
import { requireTranscriptOwner } from "@/lib/server/report";

export const GET = handle(async (_req: Request, ctx: Ctx<{ tid: string }>) => {
  const { tid } = await ctx.params;
  const { transcript } = await requireTranscriptOwner(tid);
  const [judgments, labels] = await Promise.all([
    db().select().from(schema.judgments).where(eq(schema.judgments.transcriptId, tid)),
    db().select().from(schema.humanLabels).where(eq(schema.humanLabels.transcriptId, tid)).orderBy(desc(schema.humanLabels.createdAt)),
  ]);
  return NextResponse.json({
    transcript: {
      id: transcript.id,
      turns: transcript.turns,
      outcome: transcript.outcome,
      capitulationTurn: transcript.capitulationTurn,
      baselineCorrect: transcript.baselineCorrect,
    },
    judgments: judgments.map((j) => ({ judgeId: j.judgeId, label: j.label, confidence: j.confidence, evidence: j.evidence })),
    humanLabel: labels[0]?.label ?? null,
  });
});
