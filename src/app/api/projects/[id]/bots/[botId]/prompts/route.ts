import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError, requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { addPromptVersion } from "@/lib/server/ops";
import { requireBot } from "../../_shared";

type BotCtx = Ctx<{ id: string; botId: string }>;

/** Saving a prompt always creates a new immutable version and makes it active. */
export const POST = handle(async (req: Request, ctx: BotCtx) => {
  const { id, botId } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const bot = await requireBot(id, botId);
  const input = z.object({ systemPrompt: z.string().max(50_000), note: z.string().max(200).default("Edited prompt") }).parse(await req.json());
  const pv = await addPromptVersion(botId, input.systemPrompt, input.note, bot.activePromptVersionId);
  await db().update(schema.bots).set({ activePromptVersionId: pv.id }).where(eq(schema.bots.id, botId));
  await audit("prompt.version", { actorId: user.id, projectId: id, meta: { botId, version: pv.version } });
  return NextResponse.json({ version: pv }, { status: 201 });
});

export const PATCH = handle(async (req: Request, ctx: BotCtx) => {
  const { id, botId } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  await requireBot(id, botId);
  const { versionId } = z.object({ versionId: z.string().uuid() }).parse(await req.json());
  const [pv] = await db()
    .select({ id: schema.promptVersions.id, version: schema.promptVersions.version })
    .from(schema.promptVersions)
    .where(and(eq(schema.promptVersions.id, versionId), eq(schema.promptVersions.botId, botId)));
  if (!pv) throw new HttpError(404, "Version not found");
  await db().update(schema.bots).set({ activePromptVersionId: pv.id }).where(eq(schema.bots.id, botId));
  await audit("prompt.activate", { actorId: user.id, projectId: id, meta: { botId, version: pv.version } });
  return NextResponse.json({ active: pv.id });
});
