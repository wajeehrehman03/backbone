import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireProjectOwner } from "@/lib/auth";
import { type Ctx, handle } from "@/lib/http";
import { generateApiKey } from "@/lib/security/apikey";
import { audit } from "@/lib/server/audit";

export const GET = handle(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  await requireProjectOwner(id);
  const keys = await db()
    .select({
      id: schema.apiKeys.id,
      name: schema.apiKeys.name,
      prefix: schema.apiKeys.prefix,
      lastUsedAt: schema.apiKeys.lastUsedAt,
      revokedAt: schema.apiKeys.revokedAt,
      createdAt: schema.apiKeys.createdAt,
    })
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.projectId, id))
    .orderBy(desc(schema.apiKeys.createdAt));
  return NextResponse.json({ keys });
});

/** Returns the plaintext key exactly once; only its hash is stored. */
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const { name } = z.object({ name: z.string().trim().min(1).max(60) }).parse(await req.json());
  const { key, hash, prefix } = generateApiKey();
  const [row] = await db().insert(schema.apiKeys).values({ projectId: id, name, prefix, hash }).returning({ id: schema.apiKeys.id });
  await audit("apikey.create", { actorId: user.id, projectId: id, meta: { keyId: row.id, prefix } });
  return NextResponse.json({ id: row.id, key, prefix }, { status: 201 });
});

export const DELETE = handle(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { user } = await requireProjectOwner(id);
  const { id: keyId } = z.object({ id: z.string().uuid() }).parse(await req.json());
  await db()
    .update(schema.apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.apiKeys.id, keyId), eq(schema.apiKeys.projectId, id), isNull(schema.apiKeys.revokedAt)));
  await audit("apikey.revoke", { actorId: user.id, projectId: id, meta: { keyId } });
  return NextResponse.json({ ok: true });
});
