import "server-only";
import { notFound, redirect } from "next/navigation";
import { HttpError, requireProjectOwner } from "@/lib/auth";

/** Page-level ownership guard: unauthenticated -> login, not owner -> 404. */
export async function loadProject(id: string) {
  try {
    return await requireProjectOwner(id);
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) redirect(`/login?next=/projects/${id}`);
    notFound();
  }
}
