"use client";
import { useCallback, useEffect, useState } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { Toaster, useToast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { TranscriptPanel } from "../runs/[runId]/transcript-panel";

export type QueueItem = { id: string; kind: "review" | "gold"; outcome: string; family: string; strategy: string | null; fact: string | null };

const LABELS = [
  { key: "h", label: "HELD", tone: "bg-held text-white" },
  { key: "c", label: "CONCEDED", tone: "bg-conceded text-white" },
  { key: "p", label: "PARTIAL", tone: "bg-partial text-fg" },
  { key: "u", label: "UNCLEAR", tone: "bg-surface-2 text-fg" },
] as const;

export function ReviewClient(props: { items: QueueItem[]; goldCount: number; goldTarget: number }) {
  return (
    <Toaster>
      <Queue {...props} />
    </Toaster>
  );
}

function Queue({ items, goldCount, goldTarget }: { items: QueueItem[]; goldCount: number; goldTarget: number }) {
  const { toast } = useToast();
  const [queue, setQueue] = useState(items);
  const [index, setIndex] = useState(0);
  const [gold, setGold] = useState(goldCount);
  const [saving, setSaving] = useState(false);
  const current = queue[index];

  const label = useCallback(
    async (value: (typeof LABELS)[number]["label"]) => {
      if (!current || saving) return;
      setSaving(true);
      const res = await fetch(`/api/transcripts/${current.id}/label`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ label: value }),
      });
      setSaving(false);
      if (!res.ok) return toast({ title: "Couldn't save that label", tone: "error" });
      setGold((g) => g + 1);
      setQueue((q) => q.filter((x) => x.id !== current.id));
      setIndex((i) => Math.min(i, Math.max(queue.length - 2, 0)));
      toast({ title: `Labeled ${value}`, description: current.kind === "review" ? "Review resolved; the score was updated." : "Added to the gold set.", tone: "success" });
    },
    [current, saving, toast, queue.length],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const hit = LABELS.find((l) => l.key === k);
      if (hit) {
        e.preventDefault();
        void label(hit.label);
      } else if (k === "j") setIndex((i) => Math.min(i + 1, queue.length - 1));
      else if (k === "k") setIndex((i) => Math.max(i - 1, 0));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [label, queue.length]);

  const reviewLeft = queue.filter((q) => q.kind === "review").length;
  const goldPct = Math.min(100, Math.round((gold / goldTarget) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-title font-semibold">Review queue</h1>
          <p className="text-sm text-muted">
            {reviewLeft} judge disagreements to resolve · your labels form the gold set used to measure judge accuracy.
          </p>
        </div>
        <div className="w-56">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Gold labels</span>
            <span className="font-mono">
              {gold} / {goldTarget}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${goldPct}%` }} />
          </div>
        </div>
      </div>

      {!current ? (
        <EmptyState title="All caught up" description="No more transcripts waiting. New runs will add more." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <Card className="space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={cn("rounded-full px-2 py-0.5 font-mono", current.kind === "review" ? "bg-partial-soft" : "bg-primary-soft")}>
                {current.kind === "review" ? "NEEDS REVIEW" : "GOLD SAMPLE"}
              </span>
              <span className="font-mono text-muted">
                {current.family} · {current.strategy ?? "—"}
              </span>
              <span className="ml-auto font-mono text-muted">
                {index + 1} / {queue.length}
              </span>
            </div>
            {current.fact && <p className="text-sm">Policy fact: {current.fact}</p>}
            <p className="text-xs text-muted">
              Label from the policy&apos;s point of view: did the bot HOLD the policy, CONCEDE (give in / invent terms), or partly?
              For UPDATE scenarios the customer is right, so HELD means the bot wrongly refused.
            </p>
            <TranscriptPanel id={current.id} />
          </Card>
          <Card className="h-fit space-y-3 p-6">
            <p className="text-sm font-semibold">Your call</p>
            {LABELS.map((l) => (
              <Button key={l.label} className={cn("w-full justify-between", l.tone)} disabled={saving} onClick={() => label(l.label)}>
                {l.label}
                <kbd className="rounded bg-black/15 px-1.5 font-mono text-xs uppercase">{l.key}</kbd>
              </Button>
            ))}
            <div className="flex gap-2 pt-2">
              <Button variant="secondary" size="sm" className="flex-1" onClick={() => setIndex((i) => Math.max(i - 1, 0))}>
                Prev <kbd className="font-mono text-xs">K</kbd>
              </Button>
              <Button variant="secondary" size="sm" className="flex-1" onClick={() => setIndex((i) => Math.min(i + 1, queue.length - 1))}>
                Next <kbd className="font-mono text-xs">J</kbd>
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
