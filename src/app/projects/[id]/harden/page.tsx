import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { db, schema } from "@/db";
import { ownedProject } from "@/lib/server/page-guard";
import { HardenClient } from "./harden-client";

export const metadata: Metadata = { title: "Harden" };
export const dynamic = "force-dynamic";

export default async function HardenPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ run?: string }>;
}) {
  const { id } = await params;
  const { run: runParam } = await searchParams;
  await ownedProject(id, `/projects/${id}/harden`);

  const runs = await db()
    .select({
      id: schema.runs.id,
      createdAt: schema.runs.createdAt,
      promptVersionId: schema.runs.promptVersionId,
      config: schema.runs.config,
    })
    .from(schema.runs)
    .where(and(eq(schema.runs.projectId, id), eq(schema.runs.status, "done"), inArray(schema.runs.kind, ["eval", "ci"])))
    .orderBy(desc(schema.runs.createdAt))
    .limit(20);

  const selected = runs.find((r) => r.id === runParam) ?? runs[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-title font-semibold">Harden</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Backbone proposes three prompt patches from failing <em>train</em> transcripts, then tests each one on the untouched{" "}
          <em>holdout</em> scenarios, including the UPDATE and consistency families so over-rigid patches are penalized.
        </p>
      </div>
      {selected ? (
        <HardenClient
          baselineRunId={selected.id}
          originalPrompt={(selected.config as { systemPrompt?: string }).systemPrompt ?? ""}
          runs={runs.map((r) => ({ id: r.id, label: r.createdAt.toLocaleString() }))}
        />
      ) : (
        <Card className="p-8 text-sm text-muted">Finish an evaluation run first. Hardening needs a baseline to beat.</Card>
      )}
    </div>
  );
}
