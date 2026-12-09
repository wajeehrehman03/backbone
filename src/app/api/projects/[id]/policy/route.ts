import { NextResponse } from "next/server";
import { z } from "zod";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";
import { extractAndStoreFacts } from "@/lib/server/ops";

export const maxDuration = 300;

const body = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(20).max(100_000),
  scrubPii: z.boolean().default(false),
});

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const input = body.parse(await req.json());
  const { doc, facts } = await extractAndStoreFacts(id, input.title, input.body, { scrub: input.scrubPii });
  await audit("policy.extract", { actorId: user.id, projectId: id, meta: { docId: doc.id, facts: facts.length } });
  return NextResponse.json({ docId: doc.id, facts: facts.length }, { status: 201 });
});
