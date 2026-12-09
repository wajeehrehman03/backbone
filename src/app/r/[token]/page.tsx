import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportView } from "@/app/projects/[id]/runs/[runId]/report-view";
import { EmptyState } from "@/components/app/empty-state";
import { Logo } from "@/components/logo";
import { db, schema } from "@/db";
import { HttpError } from "@/lib/auth";
import { rateLimit } from "@/lib/server/rate-limit";
import { getRunReport, latestDoneEvalRun } from "@/lib/server/report";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shared report", robots: { index: false, follow: false } };

export default async function SharedReport({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!token || token.length < 20) notFound();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  try {
    await rateLimit(`share:${ip}`, 60, 60);
  } catch (e) {
    if (e instanceof HttpError) {
      return <p className="p-10 text-center text-sm text-muted">Too many requests. Try again in a minute.</p>;
    }
    throw e;
  }
  const [project] = await db()
    .select({ id: schema.projects.id, name: schema.projects.name })
    .from(schema.projects)
    .where(eq(schema.projects.shareToken, token));
  if (!project) notFound();
  const run = await latestDoneEvalRun(project.id);
  const report = run ? await getRunReport(run.id) : null;

  return (
    <div className="flex flex-1 flex-col">
      <header className="no-print flex h-14 items-center justify-between border-b border-border px-4 sm:px-6">
        <Link href="/">
          <Logo />
        </Link>
        <span className="text-xs text-muted">Read-only shared report</span>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-title font-semibold">{project.name}</h1>
          <p className="text-sm text-muted">Latest completed evaluation. Scores include 95% confidence intervals; n is always shown.</p>
        </div>
        {report ? (
          <ReportView data={JSON.parse(JSON.stringify({ ...report, shareToken: null }))} interactive={false} />
        ) : (
          <EmptyState title="No finished runs yet" description="This project hasn't completed an evaluation." />
        )}
      </main>
    </div>
  );
}
