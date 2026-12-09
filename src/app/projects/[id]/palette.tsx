"use client";
import { CommandPalette } from "@/components/app/command-palette";
import { TABS } from "./nav";

export function ProjectPalette({ projectId }: { projectId: string }) {
  const base = `/projects/${projectId}`;
  return (
    <CommandPalette
      items={[
        ...TABS.map((t) => ({ id: t.slug || "overview", label: t.label, href: t.slug ? `${base}/${t.slug}` : base, group: "Project" })),
        { id: "dashboard", label: "All projects", href: "/dashboard", group: "Navigate" },
        { id: "method", label: "Method & Limits", href: "/method", group: "Navigate" },
      ]}
    />
  );
}
