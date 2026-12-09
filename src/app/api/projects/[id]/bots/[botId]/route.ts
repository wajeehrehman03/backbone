import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { botFields, botValues, publicBot, requireBot } from "../_shared";

type BotCtx = Ctx<{ id: string; botId: string }>;

export const PATCH = handle(async (req: Request, ctx: BotCtx) => {
  const { id, botId } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  await requireBot(id, botId);
  const values = await botValues(botFields.partial().parse(await req.json()));
  const [bot] = await db().update(schema.bots).set(values).where(eq(schema.bots.id, botId)).returning();
  await audit("bot.update", { actorId: user.id, projectId: id, meta: { botId, fields: Object.keys(values) } });
  return NextResponse.json({ bot: publicBot(bot) });
});
