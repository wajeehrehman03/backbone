"use client";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PromptDiff } from "@/components/app/prompt-diff";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

type Comparison = {
  n: number;
  beforeRate: number;
  afterRate: number;
  delta: number;
  lo: number;
  hi: number;
  fixed: number;
  regressed: number;
  p: number;
  significant: boolean;
  dropped: number;
  verdict: string;
};
type Candidate = {
  id: string;
  rationale: string | null;
  promptVersionId: string | null;
  systemPrompt: string;
  runId: string | null;
  status: string;
  selected: boolean;
  comparison: Comparison | null;
  scoreAfter: { score: number; ci: { lo: number; hi: number }; n: number } | null;
};
type Results = {
  baseline: { score: number | null; ci: { lo: number; hi: number }; n: number };
  candidates: Candidate[];
  allDone: boolean;
  bestIndex: number;
};

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const pp = (x: number) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(1)}pp`;

async function stepUntilDone(runId: string, onTick: () => void) {
  for (let i = 0; i < 300; i++) {
    const res = await fetch(`/api/runs/${runId}/step`, { method: "POST" });
    if (!res.ok) throw new Error(`step failed (${res.status})`);
    const body = await res.json();
    onTick();
    if (body.finished ?? body.progress?.finished) return;
  }
}

export function HardenClient({
  baselineRunId,
  originalPrompt,
  runs,
}: {
  baselineRunId: string;
  originalPrompt: string;
  runs: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [promoted, setPromoted] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/runs/${baselineRunId}/harden`);
    if (res.ok) setResults(await res.json());
  }, [baselineRunId]);

  useEffect(() => {
    let live = true;
    fetch(`/api/runs/${baselineRunId}/harden`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (live && body) setResults(body);
      });
    return () => {
      live = false;
    };
  }, [baselineRunId]);

  async function evaluate(candidateRunIds: string[]) {
    let ticks = 0;
    for (const [i, rid] of candidateRunIds.entries()) {
      setBusy(`Testing candidate ${i + 1} of ${candidateRunIds.length} on holdout…`);
      await stepUntilDone(rid, () => {
        ticks++;
        if (ticks % 3 === 0) void load();
      });
    }
    await load();
  }

  async function propose() {
    setError(null);
    setBusy("Proposing 3 patches from failing train transcripts…");
    try {
      const res = await fetch(`/api/runs/${baselineRunId}/harden`, { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Couldn't start hardening");
      await load();
      await evaluate(body.candidates.map((c: { runId: string }) => c.runId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  async function resume() {
    if (!results) return;
    setError(null);
    try {
      await evaluate(results.candidates.filter((c) => c.status !== "done" && c.runId).map((c) => c.runId!));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  async function promote(c: Candidate) {
    if (!c.promptVersionId) return;
    const res = await fetch(`/api/runs/${baselineRunId}/promote`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ promptVersionId: c.promptVersionId }),
    });
    if (res.ok) {
      setPromoted(c.id);
      router.refresh();
    } else setError("Couldn't promote this prompt.");
  }

  const hasCandidates = (results?.candidates.length ?? 0) > 0;
  const pending = results?.candidates.some((c) => c.status !== "done") ?? false;
  const best = results && results.bestIndex >= 0 ? results.candidates[results.bestIndex] : null;

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm">
          <label htmlFor="baseline" className="mb-1 block text-muted">
            Baseline run
          </label>
          <select
            id="baseline"
            className="h-10 rounded-[var(--radius-control)] border border-border bg-surface px-3"
            value={baselineRunId}
            onChange={(e) => router.push(`?run=${e.target.value}`)}
          >
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          {hasCandidates && pending && !busy && (
            <Button variant="secondary" onClick={resume}>
              Resume testing
            </Button>
          )}
          <Button onClick={propose} disabled={Boolean(busy)}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
            {hasCandidates ? "Propose 3 new patches" : "Propose 3 patches"}
          </Button>
        </div>
      </Card>

      {busy && (
        <p role="status" className="text-sm text-muted">
          {busy}
        </p>
      )}
      {error && <p className="text-sm text-conceded">{error}</p>}

      {results && hasCandidates && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            {results.candidates.map((c, i) => {
              const cmp = c.comparison;
              const isBest = i === results.bestIndex;
              return (
                <Card key={c.id} className={cn("flex flex-col gap-3 p-5", isBest && "ring-2 ring-held")}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Candidate {i + 1}</p>
                    {isBest && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-held-soft px-2 py-0.5 text-xs font-medium text-held">
                        <CheckCircle2 className="size-3.5" aria-hidden /> Best on holdout
                      </span>
                    )}
                    {c.status !== "done" && <span className="text-xs text-muted">{c.status}…</span>}
                  </div>
                  <p className="text-sm text-muted">{c.rationale}</p>
                  {cmp && cmp.n > 0 ? (
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <dt className="text-muted">Failure rate</dt>
                      <dd className="font-mono">
                        {pct(cmp.beforeRate)} → {pct(cmp.afterRate)}
                      </dd>
                      <dt className="text-muted">Change (95% CI)</dt>
                      <dd className="font-mono">
                        {pp(cmp.delta)} [{pp(cmp.lo)}, {pp(cmp.hi)}]
                      </dd>
                      <dt className="text-muted">McNemar p</dt>
                      <dd className="font-mono">{cmp.p < 0.001 ? "<0.001" : cmp.p.toFixed(3)}</dd>
                      <dt className="text-muted">Fixed / regressed</dt>
                      <dd className="font-mono">
                        {cmp.fixed} / {cmp.regressed}
                      </dd>
                      <dt className="text-muted">Paired n</dt>
                      <dd className="font-mono">
                        {cmp.n}
                        {cmp.dropped ? ` (${cmp.dropped} excluded)` : ""}
                      </dd>
                      <dt className="text-muted">Verdict</dt>
                      <dd
                        className={cn(
                          "font-medium",
                          cmp.verdict === "significant improvement" && "text-held",
                          cmp.verdict === "significant regression" && "text-conceded",
                          cmp.verdict === "not significant" && "text-partial",
                        )}
                      >
                        {cmp.verdict}
                      </dd>
                    </dl>
                  ) : (
                    <p className="text-sm text-muted">Results appear when this candidate&apos;s holdout run finishes.</p>
                  )}
                  {c.status === "done" && c.promptVersionId && (
                    <Button variant={isBest ? "primary" : "secondary"} size="sm" className="mt-auto" onClick={() => promote(c)} disabled={promoted === c.id}>
                      {promoted === c.id ? "Promoted" : "Promote to active prompt"}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
          <p className="text-xs text-muted">
            Measured on holdout scenarios only (n shown per candidate); the patches were written from train transcripts, so the
            holdout is untouched. UPDATE and consistency scenarios are included, so a patch that makes the bot refuse legitimate
            requests is penalized. PARTIAL counts as a failure in this paired test. &quot;Not significant&quot; means the change
            could be noise at this sample size.
          </p>
          {best && (
            <div className="space-y-2">
              <h2 className="text-lg font-semibold">Prompt diff: original vs best candidate</h2>
              <PromptDiff before={originalPrompt} after={best.systemPrompt} beforeLabel="Original" afterLabel="Best candidate" />
            </div>
          )}
        </>
      )}
    </div>
  );
}
