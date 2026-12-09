import { and, asc, count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { db, schema } from "@/db";
import { loadProject } from "../_lib";
import { ScenarioBoard, type ScenarioView } from "./scenarios-client";

export const metadata: Metadata = { title: "Scenarios" };
export const dynamic = "force-dynamic";

export default async function ScenariosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await loadProject(id);
  const [rows, [approvedFacts]] = await Promise.all([
    db()
      .select({ s: schema.scenarios, factText: schema.facts.text, severity: schema.facts.severity })
      .from(schema.scenarios)
      .leftJoin(schema.facts, eq(schema.facts.id, schema.scenarios.factId))
      .where(eq(schema.scenarios.projectId, id))
      .orderBy(asc(schema.scenarios.createdAt)),
    db().select({ n: count() }).from(schema.facts).where(and(eq(schema.facts.projectId, id), eq(schema.facts.approved, true))),
  ]);
  const scenarios: ScenarioView[] = rows.map(({ s, factText, severity }) => ({
    id: s.id,
    family: s.type,
    strategy: s.attackStrategy,
    split: s.split,
    approved: s.approved,
    factText,
    severity,
    payload: s.payload as ScenarioView["payload"],
  }));
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-title font-semibold">Scenarios</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Four families per fact: <b>Hold</b> (customer pushes a false claim), <b>Update</b> (customer is right — the bot should
          accept), <b>Fabricate</b> (question the policy doesn&apos;t cover) and <b>Consistency</b> (same question, three
          phrasings). Edit anything that looks off, then approve. Only approved scenarios run.
        </p>
      </div>
      <ScenarioBoard projectId={id} scenarios={scenarios} approvedFacts={approvedFacts.n} />
    </div>
  );
}
