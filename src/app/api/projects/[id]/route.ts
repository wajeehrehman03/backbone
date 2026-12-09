import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  const { id } = await ctx.params;
  const { project } = await requireProjectOwner(id);
  return NextResponse.json({ project });
});

/** Hard delete: every child table cascades from projects. */
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/projects/[id]">) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  await db().delete(schema.projects).where(eq(schema.projects.id, id));
  await audit("project.delete", { actorId: user.id, meta: { projectId: id } });
  return new NextResponse(null, { status: 204 });
});
