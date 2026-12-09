type Props = { values: number[]; width?: number; height?: number; min?: number; max?: number; className?: string; label?: string };

export function Sparkline({ values, width = 120, height = 32, min, max, className, label = "Trend" }: Props) {
  if (values.length === 0) return <span className="text-xs text-muted">no data</span>;
  const lo = min ?? Math.min(...values);
  const hi = max ?? Math.max(...values);
  const span = hi - lo || 1;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const pts = values.map((v, i) => [i * step, height - 3 - ((v - lo) / span) * (height - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label={`${label}: ${values.map((v) => v.toFixed(0)).join(", ")}`}>
      <path d={d} fill="none" stroke="var(--primary)" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill="var(--primary)" />
    </svg>
  );
}
