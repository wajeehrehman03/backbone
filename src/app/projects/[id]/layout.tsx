import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { Toaster } from "@/components/app/toaster";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { loadProject } from "./_lib";
import { ProjectNav } from "./nav";
import { ProjectPalette } from "./palette";

export const dynamic = "force-dynamic";

export default async function ProjectLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await loadProject(id);
  return (
    <Toaster>
      <div className="flex flex-1 flex-col">
        <header className="no-print border-b border-border bg-surface/80 backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Link href="/dashboard" aria-label="All projects">
                <Logo />
              </Link>
              <span className="text-border" aria-hidden>
                /
              </span>
              <span className="truncate text-sm font-medium">{project.name}</span>
            </div>
            <div className="flex items-center gap-1">
              <kbd className="hidden rounded-md border border-border px-1.5 py-0.5 font-mono text-[11px] text-muted sm:inline">
                Ctrl K
              </kbd>
              <ThemeToggle />
              <form action="/auth/signout" method="post">
                <Button variant="ghost" size="sm">
                  Sign out
                </Button>
              </form>
            </div>
          </div>
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <ProjectNav projectId={project.id} />
          </div>
        </header>
        <ProjectPalette projectId={project.id} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      </div>
    </Toaster>
  );
}
