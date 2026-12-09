"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export const TABS = [
  { slug: "", label: "Overview" },
  { slug: "policy", label: "Policy & Facts" },
  { slug: "scenarios", label: "Scenarios" },
  { slug: "bot", label: "Bot" },
  { slug: "runs", label: "Runs" },
  { slug: "review", label: "Review" },
  { slug: "harden", label: "Harden" },
  { slug: "history", label: "History" },
  { slug: "ci", label: "CI & API" },
  { slug: "roi", label: "ROI" },
] as const;

export function ProjectNav({ projectId }: { projectId: string }) {
  const path = usePathname();
  const base = `/projects/${projectId}`;
  return (
    <nav aria-label="Project" className="no-print -mb-px flex gap-1 overflow-x-auto">
      {TABS.map((t) => {
        const href = t.slug ? `${base}/${t.slug}` : base;
        const active = t.slug ? path.startsWith(href) : path === base;
        return (
          <Link
            key={t.slug || "overview"}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition-colors",
              active ? "border-primary font-medium text-fg" : "border-transparent text-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
