import type { ReactNode } from "react";

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-border px-6 py-12 text-center">
      <svg width="96" height="72" viewBox="0 0 96 72" aria-hidden="true" className="mb-4">
        <rect x="8" y="10" width="56" height="34" rx="10" fill="var(--surface-2)" stroke="var(--border)" />
        <rect x="32" y="28" width="56" height="34" rx="10" fill="var(--primary-soft)" stroke="var(--primary)" strokeOpacity="0.4" />
        <path d="M48 41h24M48 49h14" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M20 23h28M20 31h12" stroke="var(--fg-muted)" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h3 className="text-sm font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
