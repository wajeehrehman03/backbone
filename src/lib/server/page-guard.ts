import "server-only";
import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";

/** For server pages: redirects to sign-in, 404s when the project isn't the viewer's. */
export async function ownedProject(id: string, next: string) {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const [project] = await db()
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, id), eq(schema.projects.ownerId, user.id)))
    .limit(1);
  if (!project) notFound();
  return { user, project };
}
