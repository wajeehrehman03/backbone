import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { supabaseConfigured, supabaseServer } from "@/lib/supabase/server";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function currentUser() {
  if (!supabaseConfigured()) return null;
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) throw new HttpError(401, "Sign in required");
  return user;
}

/** Ownership is enforced in code: RLS has no policies, so every query must pass through here. */
export async function requireProjectOwner(projectId: string) {
  const user = await requireUser();
  const [project] = await db()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.ownerId, user.id)))
    .limit(1);
  if (!project) throw new HttpError(404, "Project not found");
  return { user, project };
}
