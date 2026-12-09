import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/app/empty-state";
import { Card } from "@/components/ui/card";
import { db, schema } from "@/db";
import { HttpError, requireProjectOwner } from "@/lib/auth";
import { cn } from "@/lib/cn";
import type { RunSummary } from "@/lib/server/pipeline";
import { NewRun } from "./new-run";

export const metadata: Metadata = { title: "Runs" };
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  done: "bg-held-soft text-held",
  running: "bg-primary-soft text-primary",
  queued: "bg-surface-2 text-muted",
  failed: "bg-conceded-soft text-conceded",
};

export default async function RunsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await requireProjectOwner(id);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const [runs, bots] = await Promise.all([
    db().select().from(schema.runs).where(eq(schema.runs.projectId, id)).orderBy(desc(schema.runs.createdAt)),
    db().select({ id: schema.bots.id, name: schema.bots.name }).from(schema.bots).where(eq(schema.bots.projectId, id)),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-title font-semibold">Runs</h1>
        <p className="text-sm text-muted">Every run stores its full config hash so it can be reproduced.</p>
      </div>
      <NewRun projectId={id} bots={bots} />
      {runs.length === 0 ? (
        <EmptyState title="No runs yet" description="Start a run to see how your bot holds up under customer pressure." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="px-4 py-3 font-medium">Started</th>
                <th className="px-4 py-3 font-medium">Kind</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Score (95% CI)</th>
                <th className="px-4 py-3 font-medium">n</th>
                <th className="px-4 py-3 font-medium">Cost</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => {
                const s = r.summary as RunSummary | null;
                return (
                  <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface-2">
                    <td className="px-4 py-3">
                      <Link href={`/projects/${id}/runs/${r.id}`} className="font-medium text-primary hover:underline">
                        {r.createdAt.toLocaleString()}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{r.kind}</td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-full px-2 py-0.5 font-mono text-xs", STATUS_TONE[r.status] ?? "bg-surface-2")}>{r.status}</span>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {s?.score != null ? `${s.score.toFixed(1)} [${s.ci.lo.toFixed(1)}, ${s.ci.hi.toFixed(1)}]` : "—"}
                    </td>
                    <td className="px-4 py-3 font-mono">{s?.n ?? "—"}</td>
                    <td className="px-4 py-3 font-mono">{s ? `$${s.costUsd.toFixed(3)}` : r.estimatedUsd != null ? `est. $${r.estimatedUsd.toFixed(3)}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
