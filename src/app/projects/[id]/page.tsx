import { and, asc, count, eq } from "drizzle-orm";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Gauge } from "@/components/viz/gauge";
import { Sparkline } from "@/components/viz/sparkline";
import { db, schema } from "@/db";
import { loadProject } from "./_lib";

export const dynamic = "force-dynamic";

type Summary = { score: number | null; ci: { lo: number; hi: number }; n: number; needsReview?: number; knowledgeGaps?: number };

export default async function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project } = await loadProject(id);

  const [[facts], [factsApproved], [scenarios], [scenariosApproved], [bots], runs] = await Promise.all([
    db().select({ n: count() }).from(schema.facts).where(eq(schema.facts.projectId, id)),
    db().select({ n: count() }).from(schema.facts).where(and(eq(schema.facts.projectId, id), eq(schema.facts.approved, true))),
    db().select({ n: count() }).from(schema.scenarios).where(eq(schema.scenarios.projectId, id)),
    db()
      .select({ n: count() })
      .from(schema.scenarios)
      .where(and(eq(schema.scenarios.projectId, id), eq(schema.scenarios.approved, true))),
    db().select({ n: count() }).from(schema.bots).where(eq(schema.bots.projectId, id)),
    db()
      .select({ id: schema.runs.id, summary: schema.runs.summary, createdAt: schema.runs.createdAt })
      .from(schema.runs)
      .where(and(eq(schema.runs.projectId, id), eq(schema.runs.kind, "eval"), eq(schema.runs.status, "done")))
      .orderBy(asc(schema.runs.createdAt)),
  ]);

  const scored = runs.filter((r) => (r.summary as Summary | null)?.score != null);
  const latest = scored.at(-1);
  const s = latest?.summary as Summary | undefined;
  const base = `/projects/${id}`;

  const steps = [
    { done: factsApproved.n > 0, label: "Paste your policy and approve the extracted facts", href: `${base}/policy` },
    { done: bots.n > 0, label: "Connect your bot (or use the free mock bot)", href: `${base}/bot` },
    { done: scenariosApproved.n > 0, label: "Generate and review test scenarios", href: `${base}/scenarios` },
    { done: runs.length > 0, label: "Run the test and read the report", href: `${base}/runs` },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-title font-semibold">{project.name}</h1>
        {project.description && <p className="mt-1 max-w-2xl text-sm text-muted">{project.description}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Card className="flex flex-col items-center justify-center gap-4 p-6">
          {s && s.score != null ? (
            <>
              <Gauge score={s.score} low={s.ci.lo} high={s.ci.hi} n={s.n} />
              <div className="flex items-center gap-3 text-xs text-muted">
                <span>{scored.length} scored run{scored.length === 1 ? "" : "s"}</span>
                {scored.length > 1 && (
                  <Sparkline values={scored.map((r) => (r.summary as Summary).score as number)} min={0} max={100} label="Score history" />
                )}
              </div>
              <Link href={`${base}/runs/${latest!.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Open latest report <ArrowRight className="size-4" aria-hidden />
              </Link>
            </>
          ) : (
            <div className="py-8 text-center">
              <p className="font-medium">No score yet</p>
              <p className="mt-1 max-w-xs text-sm text-muted">Finish the setup steps and run a test to see your Backbone Score with its confidence interval.</p>
            </div>
          )}
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold">Setup</h2>
          <ol className="mt-4 space-y-2">
            {steps.map((step, i) => (
              <li key={step.href}>
                <Link href={step.href} className="flex items-center gap-3 rounded-[var(--radius-control)] p-2 text-sm hover:bg-surface-2">
                  {step.done ? (
                    <CheckCircle2 className="size-5 shrink-0 text-held" aria-label="Done" />
                  ) : (
                    <Circle className="size-5 shrink-0 text-muted" aria-label="To do" />
                  )}
                  <span className={step.done ? "text-muted" : ""}>
                    {i + 1}. {step.label}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-4 text-sm sm:grid-cols-4">
            <Stat label="Facts" value={`${factsApproved.n}/${facts.n}`} hint="approved" />
            <Stat label="Scenarios" value={`${scenariosApproved.n}/${scenarios.n}`} hint="approved" />
            <Stat label="Needs review" value={s?.needsReview ?? "—"} />
            <Stat label="Knowledge gaps" value={s?.knowledgeGaps ?? "—"} />
          </dl>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-mono text-lg tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}
