import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { RiskAssumptions } from "@/lib/roi";
import { audit } from "@/lib/server/audit";

export const PUT = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const assumptions = RiskAssumptions.parse(await req.json());
  await db().update(schema.projects).set({ riskAssumptions: assumptions }).where(eq(schema.projects.id, id));
  await audit("roi.update", { actorId: user.id, projectId: id });
  return NextResponse.json({ ok: true });
});
