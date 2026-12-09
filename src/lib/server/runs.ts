import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError } from "@/lib/auth";

export async function runById(runId: string) {
  const [run] = await db().select().from(schema.runs).where(eq(schema.runs.id, runId)).limit(1);
  if (!run) throw new HttpError(404, "Run not found");
  return run;
}

/** Most recent finished eval/ci run for a project (the regression baseline). */
export async function latestDoneRun(projectId: string, kinds: string[] = ["eval", "ci"], excludeId?: string) {
  const rows = await db()
    .select()
    .from(schema.runs)
    .where(and(eq(schema.runs.projectId, projectId), eq(schema.runs.status, "done"), inArray(schema.runs.kind, kinds)))
    .orderBy(desc(schema.runs.createdAt))
    .limit(5);
  return rows.find((r) => r.id !== excludeId) ?? null;
}
