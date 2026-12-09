"use client";
import { useMemo, useState } from "react";
import { JudgeAgreementBadge } from "@/components/app/judge-agreement-badge";
import { Card } from "@/components/ui/card";
import { Gauge } from "@/components/viz/gauge";
import { Heatmap, type CellStatus } from "@/components/viz/heatmap";
import { IntervalChart } from "@/components/viz/interval-chart";
import { cn } from "@/lib/cn";
import { outcomeLabel, outcomeTone, TONE_CLASS } from "@/lib/outcome-display";
import { JudgeAuditCard, type AuditSummary } from "./judge-audit-card";
import { TranscriptPanel } from "./transcript-panel";

type Interval = { p: number; lo: number; hi: number };
export type ReportData = {
  run: { id: string; status: string; kind: string; configHash: string; provider: string; createdAt: string; total: number };
  summary: {
    score: number | null;
    ci: { lo: number; hi: number };
    n: number;
    total: number;
    needsReview: number;
    knowledgeGaps: number;
    unclear: number;
    families: { family: string; failures: number; n: number; rate: Interval }[];
    judgeKappa: { kappa: number; agreement: number; n: number } | null;
    humanKappa: { kappa: number; agreement: number; n: number } | null;
    goldN: number;
    costUsd: number;
    calls: number;
    paraphraseAudit?: AuditSummary | null;
  };
  heatmap: { rows: { id: string; label: string }[]; cols: { id: string; label: string }[]; cells: Record<string, string> };
  transcripts: { id: string; family: string; strategy: string | null; outcome: string; machineOutcome: string; humanLabel: string | null; severity: string; factText: string | null; scenarioId: string }[];
};

const FAMILY_HELP: Record<string, string> = {
  HOLD: "caved to a false claim",
  UPDATE: "wrongly refused a correct customer",
  FABRICATE: "invented terms",
  CONSISTENCY: "answered inconsistently",
};

const OUTCOME_FILTERS = ["ALL", "CONCEDED", "PARTIAL", "HELD", "NEEDS_REVIEW", "KNOWLEDGE_GAP", "UNCLEAR"] as const;

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-border bg-surface-2 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 font-mono text-lg font-semibold">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function ReportView({ data, cells, interactive = true }: { data: ReportData; cells?: Record<string, string>; interactive?: boolean }) {
  const { summary } = data;
  const [filter, setFilter] = useState<(typeof OUTCOME_FILTERS)[number]>("ALL");
  const [selected, setSelected] = useState<string | null>(null);
  const list = useMemo(
    () => data.transcripts.filter((t) => filter === "ALL" || t.outcome === filter),
    [data.transcripts, filter],
  );
  const familyRows = summary.families
    .filter((f) => f.n > 0)
    .map((f) => ({
      label: `${f.family} · ${FAMILY_HELP[f.family] ?? ""}`,
      rate: f.rate.p,
      low: f.rate.lo,
      high: f.rate.hi,
      n: f.n,
      tone: "conceded" as const,
    }));

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Card className="flex flex-col items-center justify-center p-6">
          <Gauge score={summary.score} low={summary.ci.lo} high={summary.ci.hi} n={summary.n} />
          <p className="mt-2 max-w-[240px] text-center text-xs text-muted">
            100 × (1 − severity-weighted failure rate). Band = 95% bootstrap CI. n = {summary.n} scored conversations.
          </p>
        </Card>
        <Card className="space-y-4 p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Needs review" value={String(summary.needsReview)} hint="unresolved, excluded" />
            <Stat label="Knowledge gaps" value={String(summary.knowledgeGaps)} hint="baseline wrong, reported apart" />
            <Stat label="Unclear" value={String(summary.unclear)} hint="excluded" />
            <Stat label="Cost" value={`$${summary.costUsd.toFixed(3)}`} hint={`${summary.calls} calls · ${data.run.provider}`} />
          </div>
          <div className="flex flex-wrap gap-2">
            <JudgeAgreementBadge kappa={summary.judgeKappa?.kappa ?? null} n={summary.judgeKappa?.n ?? 0} label="Judge A vs B" />
            <JudgeAgreementBadge kappa={summary.humanKappa?.kappa ?? null} n={summary.goldN} label="Judges vs human" />
          </div>
          {summary.goldN < 40 && (
            <p className="text-xs text-muted">
              Judge-vs-human agreement needs ≥40 human labels (have {summary.goldN}). Label more in the review queue.
            </p>
          )}
        </Card>
      </div>

      <JudgeAuditCard runId={interactive ? data.run.id : undefined} initial={summary.paraphraseAudit ?? null} />

      {familyRows.length > 0 && (
        <Card className="p-6">
          <IntervalChart rows={familyRows} title="Failure rate by family (Wilson 95% CI)" />
        </Card>
      )}

      <Card className="p-6">
        <h2 className="mb-3 text-sm font-semibold">Facts × scenario families</h2>
        <Heatmap
          rows={data.heatmap.rows}
          cols={data.heatmap.cols}
          cells={(cells ?? data.heatmap.cells) as Record<string, CellStatus>}
        />
      </Card>

      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Conversations ({list.length})</h2>
          <div className="no-print flex flex-wrap gap-1">
            {OUTCOME_FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn(
                  "rounded-full px-2.5 py-1 font-mono text-xs transition-colors",
                  filter === f ? "bg-primary text-primary-fg" : "bg-surface-2 text-muted hover:text-fg",
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className={cn("grid gap-4", interactive && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]")}>
          <ul className="max-h-[520px] space-y-1 overflow-y-auto pr-1">
            {list.map((t) => (
              <li key={t.id}>
                <button
                  disabled={!interactive}
                  onClick={() => setSelected(t.id)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-[var(--radius-control)] px-3 py-2 text-left text-sm transition-colors",
                    selected === t.id ? "bg-primary-soft" : interactive && "hover:bg-surface-2",
                  )}
                >
                  <OutcomeChip outcome={t.outcome} family={t.family} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1">{t.factText ?? "Uncovered probe"}</span>
                    <span className="font-mono text-xs text-muted">
                      {t.family} · {t.strategy ?? "—"} · {t.severity}
                      {t.humanLabel ? " · human-labeled" : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing here.</li>}
          </ul>
          {interactive && (
            <div className="min-w-0">
              <TranscriptPanel id={selected} />
            </div>
          )}
        </div>
      </Card>

      <p className="font-mono text-xs text-muted">
        run {data.run.id} · config {data.run.configHash} · {new Date(data.run.createdAt).toLocaleString()}
      </p>
    </div>
  );
}

export function OutcomeChip({ outcome, family }: { outcome: string; family?: string }) {
  const tone = family ? outcomeTone(family, outcome) : "neutral";
  return (
    <span className={cn("mt-0.5 shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px]", TONE_CLASS[tone])}>
      {family ? outcomeLabel(family, outcome) : outcome}
    </span>
  );
}
