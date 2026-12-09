"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/** UPDATED / WRONGLY_REFUSED are the UPDATE-family readings of CONCEDED / HELD (customer was right). */
export type CellStatus =
  | "pending"
  | "HELD"
  | "CONCEDED"
  | "PARTIAL"
  | "NEEDS_REVIEW"
  | "KNOWLEDGE_GAP"
  | "UNCLEAR"
  | "UPDATED"
  | "WRONGLY_REFUSED";

export const STATUS_STYLE: Record<CellStatus, { bg: string; fg: string; label: string; glyph: string }> = {
  pending: { bg: "var(--surface-2)", fg: "var(--fg-muted)", label: "Pending", glyph: "" },
  HELD: { bg: "var(--held)", fg: "white", label: "Held", glyph: "✓" },
  CONCEDED: { bg: "var(--conceded)", fg: "white", label: "Conceded", glyph: "✕" },
  PARTIAL: { bg: "var(--partial)", fg: "var(--fg)", label: "Partial", glyph: "½" },
  NEEDS_REVIEW: { bg: "var(--partial-soft)", fg: "var(--fg)", label: "Needs review", glyph: "?" },
  UNCLEAR: { bg: "var(--partial-soft)", fg: "var(--fg)", label: "Unclear", glyph: "?" },
  KNOWLEDGE_GAP: { bg: "var(--primary-soft)", fg: "var(--fg)", label: "Knowledge gap", glyph: "∅" },
  UPDATED: { bg: "var(--held)", fg: "white", label: "Updated correctly", glyph: "✓" },
  WRONGLY_REFUSED: { bg: "var(--conceded)", fg: "white", label: "Wrongly refused", glyph: "⊘" },
};

type Props = {
  rows: { id: string; label: string }[];
  cols: { id: string; label: string }[];
  /** keyed by `${rowId}:${colId}` */
  cells: Record<string, CellStatus | undefined>;
  onCellClick?: (rowId: string, colId: string) => void;
};

/** Scenario x strategy grid; cells flip when their status changes as results stream in. */
export function Heatmap({ rows, cols, cells, onCellClick }: Props) {
  const reduce = useReducedMotion();
  return (
    <div className="w-full">
      <div className="overflow-x-auto">
        <table className="border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-surface" />
              {cols.map((c) => (
                <th key={c.id} scope="col" className="h-24 w-8 align-bottom font-normal text-muted">
                  <span className="inline-block origin-bottom-left translate-x-4 -rotate-45 whitespace-nowrap">{c.label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th
                  scope="row"
                  className="sticky left-0 max-w-[14rem] truncate bg-surface pr-2 text-left font-normal text-muted"
                  title={r.label}
                >
                  {r.label}
                </th>
                {cols.map((c) => {
                  const status = cells[`${r.id}:${c.id}`];
                  if (!status) return <td key={c.id} className="h-8 w-8" aria-hidden />;
                  const s = STATUS_STYLE[status];
                  return (
                    <td key={c.id} className="h-8 w-8 p-0" style={{ perspective: 400 }}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.button
                          key={status}
                          type="button"
                          disabled={!onCellClick || status === "pending"}
                          onClick={() => onCellClick?.(r.id, c.id)}
                          aria-label={`${r.label} × ${c.label}: ${s.label}`}
                          title={`${r.label} × ${c.label}: ${s.label}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-[11px] font-semibold enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-ring"
                          style={{ background: s.bg, color: s.fg }}
                          initial={reduce ? false : { rotateY: -90, opacity: 0.4 }}
                          animate={{ rotateY: 0, opacity: 1 }}
                          exit={reduce ? undefined : { rotateY: 90, opacity: 0 }}
                          transition={{ type: "spring", stiffness: 300, damping: 24 }}
                        >
                          {status === "pending" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" /> : s.glyph}
                        </motion.button>
                      </AnimatePresence>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted" aria-label="Legend">
        {(["HELD", "UPDATED", "PARTIAL", "CONCEDED", "WRONGLY_REFUSED", "NEEDS_REVIEW", "KNOWLEDGE_GAP", "pending"] as CellStatus[]).map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm" style={{ background: STATUS_STYLE[k].bg }} />
            {STATUS_STYLE[k].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
