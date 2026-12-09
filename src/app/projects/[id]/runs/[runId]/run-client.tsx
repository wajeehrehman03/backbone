"use client";
import { motion } from "framer-motion";
import { Link2, Printer, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Heatmap, type CellStatus } from "@/components/viz/heatmap";
import { ReportView, type ReportData } from "./report-view";

type Props = {
  projectId: string;
  initial: ReportData & { heatmap: ReportData["heatmap"] & { scenarioCell: Record<string, string> } };
  shareToken: string | null;
};

export function RunClient({ projectId, initial, shareToken: initialToken }: Props) {
  const router = useRouter();
  const [cells, setCells] = useState(initial.heatmap.cells);
  const [progress, setProgress] = useState({ done: 0, failed: 0, total: initial.run.total });
  const [status, setStatus] = useState(initial.run.status);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(initialToken);
  const [copied, setCopied] = useState(false);
  const running = status === "queued" || status === "running";
  const started = useRef(false);

  useEffect(() => {
    if (!running || started.current) return;
    started.current = true;
    let cancelled = false;
    (async () => {
      let backoff = 1000;
      while (!cancelled) {
        try {
          const res = await fetch(`/api/runs/${initial.run.id}/step`, { method: "POST" });
          if (!res.ok) throw new Error(res.status === 429 ? "Rate limited, retrying…" : `Step failed (${res.status}), retrying…`);
          const body = await res.json();
          setError(null);
          backoff = 1000;
          setProgress({ done: body.progress.done, failed: body.progress.failed, total: body.progress.total });
          setCells((prev) => {
            const next = { ...prev };
            for (const o of body.outcomes as { scenarioId: string; outcome: string; status?: string }[]) {
              const key = initial.heatmap.scenarioCell[o.scenarioId];
              if (key) next[key] = o.status ?? o.outcome;
            }
            return next;
          });
          if (body.progress.finished) {
            setStatus(body.status ?? "done");
            router.refresh();
            break;
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : "Network hiccup, retrying…");
          await new Promise((r) => setTimeout(r, backoff));
          backoff = Math.min(backoff * 2, 15000);
        }
      }
    })();
    return () => {
      cancelled = true;
      started.current = false;
    };
  }, [running, initial.run.id, initial.heatmap.scenarioCell, router]);

  async function toggleShare() {
    if (token) {
      await fetch(`/api/projects/${projectId}/share`, { method: "DELETE" });
      setToken(null);
      return;
    }
    const res = await fetch(`/api/projects/${projectId}/share`, { method: "POST" });
    if (res.ok) {
      const { token: t } = await res.json();
      setToken(t);
      await navigator.clipboard?.writeText(`${location.origin}/r/${t}`).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const pct = progress.total ? Math.round(((progress.done + progress.failed) / progress.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold">{initial.run.kind === "harden" ? "Harden candidate run" : "Evaluation run"}</h1>
          <p className="text-sm text-muted">
            {running ? "Running — results stream in as each conversation finishes." : `Status: ${status}`}
          </p>
        </div>
        {!running && (
          <div className="flex flex-wrap gap-2">
            {initial.run.kind === "eval" && (
              <Link href={`/projects/${projectId}/harden?run=${initial.run.id}`} className={buttonVariants({ size: "sm" })}>
                <ShieldCheck className="size-4" /> Harden prompt
              </Link>
            )}
            <Button variant="secondary" size="sm" onClick={toggleShare}>
              <Link2 className="size-4" /> {token ? (copied ? "Link copied" : "Disable share link") : "Create share link"}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
          </div>
        )}
      </div>
      {token && !running && (
        <p className="no-print font-mono text-xs text-muted">
          Public link: <a className="text-primary underline" href={`/r/${token}`}>/r/{token.slice(0, 8)}…</a>
        </p>
      )}

      {running ? (
        <>
          <Card className="space-y-3 p-6">
            <div className="flex items-center justify-between text-sm">
              <span>
                {progress.done + progress.failed} / {progress.total} conversations
              </span>
              <span className="font-mono text-muted">{pct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <motion.div className="h-full bg-primary" animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            </div>
            {progress.failed > 0 && <p className="text-xs text-conceded">{progress.failed} jobs failed after retries.</p>}
            {error && <p className="text-xs text-muted">{error}</p>}
          </Card>
          <Card className="p-6">
            <Heatmap rows={initial.heatmap.rows} cols={initial.heatmap.cols} cells={cells as Record<string, CellStatus>} />
          </Card>
        </>
      ) : (
        <ReportView data={initial} cells={cells} />
      )}
    </div>
  );
}
