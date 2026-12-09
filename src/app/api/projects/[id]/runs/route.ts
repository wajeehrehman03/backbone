import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError, requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { activePrompt, startEvalRun } from "@/lib/server/ops";
import { defaultConfig, estimateRun } from "@/lib/server/pipeline";
import { rateLimit } from "@/lib/server/rate-limit";

const createSchema = z.object({
  botId: z.string().uuid(),
  provider: z.enum(["mock", "openai", "anthropic"]).optional(),
  budgetUsd: z.number().min(0).max(100).optional(),
});

async function ownedBot(projectId: string, botId: string) {
  const [bot] = await db()
    .select()
    .from(schema.bots)
    .where(and(eq(schema.bots.id, botId), eq(schema.bots.projectId, projectId)));
  if (!bot) throw new HttpError(404, "Bot not found");
  return bot;
}

export const GET = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  await requireProjectOwner(id);
  const url = new URL(req.url);
  if (url.searchParams.get("estimate")) {
    const botId = z.string().uuid().parse(url.searchParams.get("botId"));
    await ownedBot(id, botId);
    const { prompt } = await activePrompt(botId);
    const scenarios = await db()
      .select({ id: schema.scenarios.id })
      .from(schema.scenarios)
      .where(and(eq(schema.scenarios.projectId, id), eq(schema.scenarios.approved, true)));
    const provider = z.enum(["mock", "openai", "anthropic"]).optional().parse(url.searchParams.get("provider") ?? undefined);
    const config = defaultConfig({ systemPrompt: prompt?.systemPrompt ?? "", scenarioIds: scenarios.map((s) => s.id), provider });
    return NextResponse.json({ estimate: { ...estimateRun(config), scenarios: scenarios.length, provider: config.provider } });
  }
  const runs = await db()
    .select({
      id: schema.runs.id,
      kind: schema.runs.kind,
      status: schema.runs.status,
      summary: schema.runs.summary,
      estimatedUsd: schema.runs.estimatedUsd,
      createdAt: schema.runs.createdAt,
    })
    .from(schema.runs)
    .where(eq(schema.runs.projectId, id))
    .orderBy(desc(schema.runs.createdAt));
  return NextResponse.json({ runs });
});

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  await rateLimit(`run-create:${user.id}`, 20, 3600);
  const body = createSchema.parse(await req.json());
  await ownedBot(id, body.botId);
  const run = await startEvalRun(id, body.botId, body.provider ? { provider: body.provider } : {});
  if (body.budgetUsd !== undefined) {
    await db().update(schema.runs).set({ budgetUsd: body.budgetUsd }).where(eq(schema.runs.id, run.id));
  }
  if (!(run.config as { scenarioIds: string[] }).scenarioIds.length) {
    throw new HttpError(400, "Approve at least one scenario before running");
  }
  await audit("run.create", { actorId: user.id, projectId: id, meta: { runId: run.id } });
  return NextResponse.json({ run: { id: run.id, status: run.status, estimatedUsd: run.estimatedUsd } }, { status: 201 });
});
