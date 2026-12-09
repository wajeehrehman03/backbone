export type IntervalRow = { label: string; rate: number; low: number; high: number; n: number; tone?: "held" | "conceded" | "partial" | "primary" };

/** Horizontal whisker chart for rates in [0,1] with 95% CIs. Always shows n. */
export function IntervalChart({ rows, title }: { rows: IntervalRow[]; title?: string }) {
  const W = 100;
  return (
    <figure className="w-full">
      {title && <figcaption className="mb-3 text-sm font-medium">{title}</figcaption>}
      <div className="space-y-3">
        {rows.map((r) => {
          const color = `var(--${r.tone ?? "primary"})`;
          return (
            <div key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate text-muted" title={r.label}>
                {r.label}
              </span>
              <svg viewBox={`0 0 ${W} 12`} preserveAspectRatio="none" className="h-4 w-full" role="img" aria-label={`${r.label}: ${(r.rate * 100).toFixed(1)}%, 95% CI ${(r.low * 100).toFixed(1)} to ${(r.high * 100).toFixed(1)}, n=${r.n}`}>
                <line x1={0} x2={W} y1={6} y2={6} stroke="var(--border)" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />
                <line x1={r.low * W} x2={r.high * W} y1={6} y2={6} stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                <line x1={r.low * W} x2={r.low * W} y1={2} y2={10} stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <line x1={r.high * W} x2={r.high * W} y1={2} y2={10} stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <rect x={r.rate * W - 1} y={3} width={2} height={6} rx={1} fill={color} />
              </svg>
              <span className="whitespace-nowrap font-mono text-xs tabular-nums">
                {(r.rate * 100).toFixed(1)}% <span className="text-muted">n={r.n}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 grid grid-cols-[minmax(0,9rem)_1fr_auto] gap-3 text-[10px] text-muted">
        <span />
        <span className="flex justify-between">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </span>
        <span className="invisible font-mono text-xs">100.0% n=000</span>
      </div>
    </figure>
  );
}
