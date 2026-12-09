import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { addPromptVersion } from "@/lib/server/ops";
import { botFields, botValues, publicBot } from "./_shared";

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  await requireProjectOwner(id);
  const rows = await db().select().from(schema.bots).where(eq(schema.bots.projectId, id)).orderBy(asc(schema.bots.createdAt));
  return NextResponse.json({ bots: rows.map(publicBot) });
});

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const input = botFields.extend({ systemPrompt: z.string().max(50_000).default("") }).parse(await req.json());
  const values = await botValues(input);
  const [bot] = await db()
    .insert(schema.bots)
    .values({ projectId: id, name: input.name, type: input.type, ...values })
    .returning();
  const pv = await addPromptVersion(bot.id, input.systemPrompt, "Initial prompt", null);
  const [updated] = await db().update(schema.bots).set({ activePromptVersionId: pv.id }).where(eq(schema.bots.id, bot.id)).returning();
  await audit("bot.create", { actorId: user.id, projectId: id, meta: { botId: bot.id, type: bot.type } });
  return NextResponse.json({ bot: publicBot(updated) }, { status: 201 });
});
