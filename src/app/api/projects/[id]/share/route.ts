import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { shareToken } from "@/lib/security/apikey";

/** Enables an unguessable public report link (rotates the token each time). */
export const POST = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const token = shareToken();
  await db().update(schema.projects).set({ shareToken: token }).where(eq(schema.projects.id, id));
  await audit("share.enable", { actorId: user.id, projectId: id });
  return NextResponse.json({ token, path: `/r/${token}` });
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  await db().update(schema.projects).set({ shareToken: null }).where(eq(schema.projects.id, id));
  await audit("share.disable", { actorId: user.id, projectId: id });
  return new NextResponse(null, { status: 204 });
});
