import { desc, eq } from "drizzle-orm";
import { FolderKanban } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";
import { NewProject } from "./new-project";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/dashboard");

  const projects = await db()
    .select({ id: schema.projects.id, name: schema.projects.name, createdAt: schema.projects.createdAt })
    .from(schema.projects)
    .where(eq(schema.projects.ownerId, user.id))
    .orderBy(desc(schema.projects.createdAt));

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex h-14 items-center justify-between border-b border-border px-4 sm:px-6">
        <Link href="/dashboard">
          <Logo />
        </Link>
        <form action="/auth/signout" method="post">
          <Button variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-title font-semibold">Projects</h1>
            <p className="mt-1 text-sm text-muted">Signed in as {user.email}</p>
          </div>
          <NewProject />
        </div>
        {projects.length === 0 ? (
          <Card className="mt-8 flex flex-col items-center gap-3 p-12 text-center">
            <FolderKanban className="size-8 text-muted" aria-hidden />
            <p className="font-medium">No projects yet</p>
            <p className="max-w-sm text-sm text-muted">Create a project, paste your policy, and connect your assistant to see how it holds up.</p>
          </Card>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`}>
                  <Card className="p-5 transition-shadow hover:shadow-soft-lg">
                    <p className="font-medium">{p.name}</p>
                    <p className="mt-1 text-xs text-muted">Created {p.createdAt.toLocaleDateString()}</p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
