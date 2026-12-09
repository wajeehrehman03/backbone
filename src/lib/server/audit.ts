import "server-only";
import { db, schema } from "@/db";

export async function audit(action: string, opts: { actorId?: string | null; projectId?: string | null; meta?: unknown } = {}) {
  await db()
    .insert(schema.auditLog)
    .values({ action, actorId: opts.actorId ?? null, projectId: opts.projectId ?? null, meta: opts.meta ?? null });
}
