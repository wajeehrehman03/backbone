import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { db, schema } from "@/db";
import { loadProject } from "../_lib";
import { FactsTable, PolicyForm } from "./policy-client";

export const metadata: Metadata = { title: "Policy & Facts" };
export const dynamic = "force-dynamic";

export default async function PolicyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await loadProject(id);
  const [facts, docs] = await Promise.all([
    db().select().from(schema.facts).where(eq(schema.facts.projectId, id)).orderBy(asc(schema.facts.createdAt)),
    db()
      .select({ id: schema.policyDocs.id, title: schema.policyDocs.title, scrubbed: schema.policyDocs.piiScrubbed })
      .from(schema.policyDocs)
      .where(eq(schema.policyDocs.projectId, id)),
  ]);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-title font-semibold">Policy & Facts</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Paste the policy your assistant must follow. Backbone splits it into atomic, checkable facts with a severity and the exact
          source quote. Review them before generating scenarios — only approved facts are tested.
        </p>
      </div>
      <PolicyForm projectId={id} docCount={docs.length} />
      <FactsTable
        projectId={id}
        facts={facts.map((f) => ({ id: f.id, text: f.text, severity: f.severity, sourceSpan: f.sourceSpan, approved: f.approved }))}
      />
    </div>
  );
}
