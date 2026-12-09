"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type AuditSummary = {
  n: number;
  flips: number;
  flipRate: number;
  ci: { p: number; lo: number; hi: number };
  variants: string[];
  ranAt?: string;
  judgeModel?: string;
};

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

/** Shows how often the judge's label changes when only the wording of its prompt changes. */
export function JudgeAuditCard({ runId, initial }: { runId?: string; initial?: AuditSummary | null }) {
  const [audit, setAudit] = useState<AuditSummary | null>(initial ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!runId && !audit) return null;

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/runs/${runId}/judge-audit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sampleSize: 20 }),
      });
      if (!res.ok) throw new Error(res.status === 429 ? "Too many audits — try again in a minute." : "The audit didn't finish. Try again.");
      setAudit((await res.json()).audit);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The audit didn't finish.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Judge paraphrase audit</h2>
        {runId && (
          <Button size="sm" variant="secondary" className="no-print" onClick={run} disabled={busy}>
            {busy ? "Re-judging…" : audit ? "Run again" : "Run audit (20 samples)"}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">
        Re-judges a seeded sample with {audit?.variants.length ?? 2} reworded copies of the judge prompt. A sample flips when any
        rewording changes the label. A high flip rate means the scores depend on prompt wording, not just the bot.
      </p>
      {audit ? (
        <p className="text-sm">
          <span className="font-mono text-lg font-semibold">{pct(audit.flipRate)}</span>{" "}
          <span className="text-muted">
            flipped ({audit.flips}/{audit.n}) · 95% Wilson CI [{pct(audit.ci.lo)}, {pct(audit.ci.hi)}] · n = {audit.n}
            {audit.judgeModel ? ` · judge ${audit.judgeModel}` : ""}
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted">Not run yet for this run.</p>
      )}
      {error && <p className="text-xs text-conceded">{error}</p>}
    </Card>
  );
}
