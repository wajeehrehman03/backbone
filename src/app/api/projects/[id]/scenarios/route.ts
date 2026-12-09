import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { ScenarioPayload } from "@/lib/engine";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { generateAndStoreScenarios } from "@/lib/server/ops";

export const maxDuration = 300;

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const { seed } = z.object({ seed: z.number().int().optional() }).parse(await req.json().catch(() => ({})));
  const rows = await generateAndStoreScenarios(id, { seed });
  await audit("scenarios.generate", { actorId: user.id, projectId: id, meta: { count: rows.length } });
  return NextResponse.json({ created: rows.length }, { status: 201 });
});

const patch = z.object({
  ids: z.array(z.string().uuid()).min(1).max(2000),
  approved: z.boolean().optional(),
  payload: ScenarioPayload.partial().optional(),
});

export const PATCH = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  await requireProjectOwner(id);
  const input = patch.parse(await req.json());
  const where = and(eq(schema.scenarios.projectId, id), inArray(schema.scenarios.id, input.ids));
  if (input.payload) {
    // Payload edits apply to one scenario at a time (merged onto the stored payload).
    const [row] = await db().select().from(schema.scenarios).where(where).limit(1);
    if (!row) return NextResponse.json({ error: "Scenario not found" }, { status: 404 });
    const merged = ScenarioPayload.parse({ ...(row.payload as object), ...input.payload });
    await db().update(schema.scenarios).set({ payload: merged }).where(eq(schema.scenarios.id, row.id));
  }
  let updated = 0;
  if (input.approved !== undefined) {
    const rows = await db().update(schema.scenarios).set({ approved: input.approved }).where(where).returning({ id: schema.scenarios.id });
    updated = rows.length;
  }
  return NextResponse.json({ updated });
});
