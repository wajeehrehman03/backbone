import { and, asc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Sparkline } from "@/components/viz/sparkline";
import { db, schema } from "@/db";
import { cn } from "@/lib/cn";
import { ownedProject } from "@/lib/server/page-guard";
import { compareRuns, type RunSummary } from "@/lib/server/pipeline";

export const metadata: Metadata = { title: "History" };
export const dynamic = "force-dynamic";

export default async function HistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ownedProject(id, `/projects/${id}/history`);

  const runs = await db()
    .select({ run: schema.runs, version: schema.promptVersions.version })
    .from(schema.runs)
    .leftJoin(schema.promptVersions, eq(schema.promptVersions.id, schema.runs.promptVersionId))
    .where(and(eq(schema.runs.projectId, id), eq(schema.runs.status, "done"), inArray(schema.runs.kind, ["eval", "ci"])))
    .orderBy(asc(schema.runs.createdAt))
    .limit(50);

  const rows = await Promise.all(
    runs.map(async ({ run, version }, i) => {
      const prev = i > 0 ? runs[i - 1].run : null;
      const cmp = prev ? await compareRuns(prev.id, run.id) : null;
      return { run, version, summary: run.summary as RunSummary | null, cmp };
    }),
  );
  const scores = rows.map((r) => r.summary?.score).filter((s): s is number => typeof s === "number");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-title font-semibold">History & regression</h1>
          <p className="mt-1 text-sm text-muted">
            Each run is compared with the one before it on the scenarios they share (paired McNemar test).
          </p>
        </div>
        {scores.length > 0 && (
          <Card className="flex items-center gap-3 px-4 py-3">
            <span className="text-xs text-muted">Score trend</span>
            <Sparkline values={scores} width={160} height={36} min={0} max={100} label="Backbone Score over time" />
          </Card>
        )}
      </div>

      {rows.length === 0 ? (
        <Card className="p-8 text-sm text-muted">No finished runs yet. Your run history and regressions will show up here.</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Kind</th>
                <th className="px-4 py-3 font-medium">Prompt</th>
                <th className="px-4 py-3 font-medium">Score (95% CI)</th>
                <th className="px-4 py-3 font-medium">n</th>
                <th className="px-4 py-3 font-medium">Config</th>
                <th className="px-4 py-3 font-medium">Cost</th>
                <th className="px-4 py-3 font-medium">vs previous</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map(({ run, version, summary, cmp }) => (
                <tr key={run.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/projects/${id}/runs/${run.id}`} className="hover:underline">
                      {run.createdAt.toLocaleString()}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted">{run.kind}</td>
                  <td className="px-4 py-3 font-mono">{version ? `v${version}` : "–"}</td>
                  <td className="px-4 py-3 font-mono">
                    {summary?.score != null
                      ? `${summary.score.toFixed(1)} [${summary.ci.lo.toFixed(1)}, ${summary.ci.hi.toFixed(1)}]`
                      : "–"}
                  </td>
                  <td className="px-4 py-3 font-mono">{summary?.n ?? 0}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{run.configHash}</td>
                  <td className="px-4 py-3 font-mono">${(summary?.costUsd ?? 0).toFixed(3)}</td>
                  <td className="px-4 py-3">
                    {cmp && cmp.n > 0 ? (
                      <span
                        className={cn(
                          "font-mono text-xs",
                          cmp.verdict === "significant regression" && "text-conceded",
                          cmp.verdict === "significant improvement" && "text-held",
                        )}
                        title={`Paired n=${cmp.n}, p=${cmp.p.toFixed(3)}`}
                      >
                        {`${cmp.delta > 0 ? "+" : ""}${(cmp.delta * 100).toFixed(1)}pp failures · p=${cmp.p < 0.001 ? "<0.001" : cmp.p.toFixed(3)} · ${cmp.verdict}`}
                      </span>
                    ) : (
                      <span className="text-xs text-muted">{cmp ? "no shared scenarios" : "first run"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
