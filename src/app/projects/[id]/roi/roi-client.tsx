"use client";
import { AlertTriangle } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { exposure, RiskAssumptions, TIERS, type Exposure, type Tier, type TierRate } from "@/lib/roi";

type Rates = Record<Tier, TierRate | null>;
type Form = { monthly: string; tiers: Record<Tier, { share: string; cost: string }> };

const money = (x: number) => x.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function toForm(a: RiskAssumptions | null): Form {
  const tiers = {} as Form["tiers"];
  for (const t of TIERS) {
    tiers[t] = a ? { share: String(a.tiers[t].share * 100), cost: String(a.tiers[t].costPerFailure) } : { share: "", cost: "" };
  }
  return { monthly: a ? String(a.monthlyConversations) : "", tiers };
}

function fromForm(f: Form): RiskAssumptions | null {
  const tiers = {} as RiskAssumptions["tiers"];
  for (const t of TIERS) tiers[t] = { share: Number(f.tiers[t].share) / 100, costPerFailure: Number(f.tiers[t].cost) };
  const parsed = RiskAssumptions.safeParse({ monthlyConversations: Number(f.monthly), tiers });
  const filled = f.monthly !== "" && TIERS.every((t) => f.tiers[t].share !== "" && f.tiers[t].cost !== "");
  return filled && parsed.success ? parsed.data : null;
}

function RangeBar({ e, max, tone }: { e: Exposure; max: number; tone: "conceded" | "held" }) {
  const x = (v: number) => (max > 0 ? (v / max) * 100 : 0);
  const color = tone === "conceded" ? "var(--conceded)" : "var(--held)";
  return (
    <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="h-3 w-full" role="img" aria-label={`Range ${money(e.low)} to ${money(e.high)}`}>
      <rect x="0" y="5" width="100" height="2" rx="1" fill="var(--border)" />
      <rect x={x(e.low)} y="3" width={Math.max(x(e.high) - x(e.low), 0.5)} height="6" rx="3" fill={color} opacity="0.35" />
      <rect x={Math.max(x(e.point) - 0.6, 0)} y="1" width="1.2" height="10" rx="0.6" fill={color} />
    </svg>
  );
}

function ExposureCard({ title, e, max, tone }: { title: string; e: Exposure; max: number; tone: "conceded" | "held" }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">{title}</p>
      <p className="text-2xl font-semibold tracking-tight">{money(e.point)}<span className="text-sm font-normal text-muted"> /month</span></p>
      <RangeBar e={e} max={max} tone={tone} />
      <p className="font-mono text-xs text-muted">
        range {money(e.low)} – {money(e.high)}
      </p>
    </div>
  );
}

export function RoiClient({
  projectId,
  initial,
  current,
  harden,
}: {
  projectId: string;
  initial: RiskAssumptions | null;
  current: Rates | null;
  harden: { before: Rates; after: Rates } | null;
}) {
  const [form, setForm] = useState<Form>(() => toForm(initial));
  const [saved, setSaved] = useState<string | null>(null);
  const assumptions = useMemo(() => fromForm(form), [form]);

  const now = assumptions && current ? exposure(assumptions, current) : null;
  const before = assumptions && harden ? exposure(assumptions, harden.before) : null;
  const after = assumptions && harden ? exposure(assumptions, harden.after) : null;
  const max = Math.max(now?.high ?? 0, before?.high ?? 0, after?.high ?? 0);

  async function save() {
    if (!assumptions) return;
    const res = await fetch(`/api/projects/${projectId}/roi`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(assumptions),
    });
    setSaved(res.ok ? "Saved" : "Couldn't save");
  }

  const setTier = (t: Tier, k: "share" | "cost", v: string) => setForm((f) => ({ ...f, tiers: { ...f.tiers, [t]: { ...f.tiers[t], [k]: v } } }));

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-partial bg-partial-soft p-3 text-sm">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-partial" aria-hidden />
        <p>Estimate based on your assumptions — not a guarantee. Failure rates come from simulated customers on your test scenarios.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Your assumptions</h2>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Monthly conversations</span>
            <Input inputMode="numeric" value={form.monthly} onChange={(e) => setForm({ ...form, monthly: e.target.value })} placeholder="e.g. your monthly volume" />
          </label>
          <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-sm">
            <span />
            <span className="text-xs text-muted">% of conversations touching tier</span>
            <span className="text-xs text-muted">Avg cost per failure (USD)</span>
            {TIERS.map((t) => (
              <div key={t} className="contents">
                <span className="pr-2 capitalize">{t}</span>
                <Input inputMode="decimal" aria-label={`${t} share percent`} value={form.tiers[t].share} onChange={(e) => setTier(t, "share", e.target.value)} />
                <Input inputMode="decimal" aria-label={`${t} cost per failure`} value={form.tiers[t].cost} onChange={(e) => setTier(t, "cost", e.target.value)} />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={save} disabled={!assumptions}>
              Save assumptions
            </Button>
            {saved && <span className="text-sm text-muted">{saved}</span>}
          </div>
        </Card>
        <Card className="space-y-6 p-5">
          <h2 className="font-semibold">Expected exposure</h2>
          {!current && <p className="text-sm text-muted">Finish an evaluation run to measure failure rates.</p>}
          {current && !assumptions && <p className="text-sm text-muted">Fill in every assumption to see the estimate.</p>}
          {now && <ExposureCard title="Current prompt (latest run)" e={now} max={max} tone="conceded" />}
          {before && after && (
            <div className="grid gap-6 border-t border-border pt-4 sm:grid-cols-2">
              <ExposureCard title="Before Harden (holdout)" e={before} max={max} tone="conceded" />
              <ExposureCard title="After Harden (holdout)" e={after} max={max} tone="held" />
            </div>
          )}
          {current && (
            <table className="w-full text-xs">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1 font-medium">Tier</th>
                  <th className="py-1 font-medium">Measured failure rate (95% CI)</th>
                  <th className="py-1 font-medium">n</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {TIERS.map((t) => {
                  const r = current[t];
                  return (
                    <tr key={t}>
                      <td className="py-1 font-sans capitalize">{t}</td>
                      <td className="py-1">{r ? `${(r.p * 100).toFixed(1)}% [${(r.lo * 100).toFixed(1)}, ${(r.hi * 100).toFixed(1)}]` : "no data"}</td>
                      <td className="py-1">{r?.n ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}
