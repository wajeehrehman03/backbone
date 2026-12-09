"use client";
import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Estimate = { calls: number; usd: number; scenarios: number; provider: string };

export function NewRun({ projectId, bots }: { projectId: string; bots: { id: string; name: string }[] }) {
  const router = useRouter();
  const [botId, setBotId] = useState(bots[0]?.id ?? "");
  const [provider, setProvider] = useState<"" | "mock" | "openai" | "anthropic">("");
  const [budget, setBudget] = useState("5");
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!botId) return;
    const q = new URLSearchParams({ estimate: "1", botId, ...(provider ? { provider } : {}) });
    let alive = true;
    fetch(`/api/projects/${projectId}/runs?${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setEstimate(d?.estimate ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [botId, provider, projectId]);

  async function start() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/projects/${projectId}/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ botId, budgetUsd: Number(budget) || 0, ...(provider ? { provider } : {}) }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "Couldn't start the run.");
    router.push(`/projects/${projectId}/runs/${body.run.id}`);
  }

  if (!bots.length) {
    return <Card className="p-6 text-sm text-muted">Add a bot first, then come back to run an evaluation.</Card>;
  }

  return (
    <Card className="space-y-4 p-6">
      <h2 className="text-sm font-semibold">New evaluation run</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="text-muted">Bot</span>
          <select className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3" value={botId} onChange={(e) => setBotId(e.target.value)}>
            {bots.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Provider</span>
          <select
            className="h-10 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3"
            value={provider}
            onChange={(e) => setProvider(e.target.value as typeof provider)}
          >
            <option value="">Server default</option>
            <option value="mock">MOCK (offline, $0)</option>
            <option value="openai">OpenAI-compatible</option>
            <option value="anthropic">Anthropic</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted">Budget cap (USD)</span>
          <Input type="number" min={0} max={100} step="0.5" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {estimate
            ? `${estimate.scenarios} approved scenarios · ~${estimate.calls} LLM calls · est. $${estimate.usd.toFixed(3)} (${estimate.provider})`
            : "Estimating…"}
        </p>
        <Button onClick={start} disabled={busy || !botId || estimate?.scenarios === 0}>
          <Play className="size-4" /> {busy ? "Starting…" : "Start run"}
        </Button>
      </div>
      {estimate && estimate.usd > Number(budget) && (
        <p className="text-xs text-partial">The estimate exceeds your budget cap; the run will stop when the cap is reached.</p>
      )}
      {error && <p className="text-sm text-conceded">{error}</p>}
    </Card>
  );
}
