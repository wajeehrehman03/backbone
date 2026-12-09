"use client";
import { motion, useReducedMotion } from "framer-motion";
import { CountUp } from "./count-up";

type Props = { score: number | null; low?: number | null; high?: number | null; n?: number; label?: string; size?: number };

const R = 80;
const CX = 100;
const CY = 100;

function point(pct: number) {
  const a = Math.PI * (1 - Math.min(100, Math.max(0, pct)) / 100);
  return { x: CX + R * Math.cos(a), y: CY - R * Math.sin(a) };
}
function arc(from: number, to: number) {
  const a = point(from);
  const b = point(to);
  return `M ${a.x} ${a.y} A ${R} ${R} 0 0 1 ${b.x} ${b.y}`;
}
function tone(score: number) {
  return score >= 85 ? "var(--held)" : score >= 65 ? "var(--partial)" : "var(--conceded)";
}

/** Semicircle score gauge with the bootstrap CI drawn as a translucent band. */
export function Gauge({ score, low, high, n, label = "Backbone Score", size = 220 }: Props) {
  const reduce = useReducedMotion();
  const color = score == null ? "var(--border)" : tone(score);
  return (
    <figure className="inline-flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 200 120" width={size} height={size * 0.6} role="img" aria-label={score == null ? `${label}: not available` : `${label} ${score.toFixed(0)} out of 100${low != null && high != null ? `, 95% CI ${low.toFixed(0)} to ${high.toFixed(0)}` : ""}`}>
        <path d={arc(0, 100)} fill="none" stroke="var(--surface-2)" strokeWidth={16} strokeLinecap="round" />
        {score != null && low != null && high != null && (
          <path d={arc(low, high)} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={22} />
        )}
        {score != null && (
          <motion.path
            d={arc(0, 100)}
            fill="none"
            stroke={color}
            strokeWidth={16}
            strokeLinecap="round"
            initial={{ pathLength: reduce ? score / 100 : 0 }}
            animate={{ pathLength: score / 100 }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 18, duration: 0.6 }}
          />
        )}
      </svg>
      <div className="-mt-14 flex flex-col items-center">
        <span className="text-4xl font-semibold tabular-nums tracking-tight">
          {score == null ? "—" : <CountUp value={score} />}
        </span>
        <figcaption className="mt-1 text-xs text-muted">
          {label}
          {low != null && high != null && score != null && (
            <span className="block text-center tabular-nums">
              95% CI {low.toFixed(0)}–{high.toFixed(0)}
              {n != null && ` · n=${n}`}
            </span>
          )}
        </figcaption>
      </div>
    </figure>
  );
}
