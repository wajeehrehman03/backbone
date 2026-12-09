export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2" y="2" width="20" height="20" rx="6" fill="var(--primary)" />
        <path d="M12 6v12M8.5 8.5h7M8 12h8M8.5 15.5h7" stroke="var(--primary-fg)" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      Backbone
    </span>
  );
}
