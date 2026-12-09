import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";

const ids = z.array(z.string().uuid()).min(1).max(1000);
const patch = z.object({
  ids,
  approved: z.boolean().optional(),
  severity: z.enum(["critical", "major", "minor"]).optional(),
  text: z.string().trim().min(5).max(1000).optional(),
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  await requireProjectOwner(id);
  const { ids: factIds, ...set } = patch.parse(await req.json());
  if (!Object.keys(set).length) return NextResponse.json({ updated: 0 });
  const rows = await db()
    .update(schema.facts)
    .set(set)
    .where(and(eq(schema.facts.projectId, id), inArray(schema.facts.id, factIds)))
    .returning({ id: schema.facts.id });
  return NextResponse.json({ updated: rows.length });
});

export const DELETE = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  await requireProjectOwner(id);
  const { ids: factIds } = z.object({ ids }).parse(await req.json());
  const rows = await db()
    .delete(schema.facts)
    .where(and(eq(schema.facts.projectId, id), inArray(schema.facts.id, factIds)))
    .returning({ id: schema.facts.id });
  return NextResponse.json({ deleted: rows.length });
});
