import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { audit } from "@/lib/server/audit";

const createSchema = z.object({ name: z.string().trim().min(1).max(80), description: z.string().max(500).optional() });

export const GET = handle(async () => {
  const user = await requireUser();
  const rows = await db()
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.ownerId, user.id))
    .orderBy(desc(schema.projects.createdAt));
  return NextResponse.json({ projects: rows.map((p) => ({ ...p, shareToken: undefined })) });
});

export const POST = handle(async (req: Request) => {
  const user = await requireUser();
  const body = createSchema.parse(await req.json());
  const [project] = await db()
    .insert(schema.projects)
    .values({ ownerId: user.id, name: body.name, description: body.description })
    .returning();
  await audit("project.create", { actorId: user.id, projectId: project.id });
  return NextResponse.json({ project }, { status: 201 });
});
