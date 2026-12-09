import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HttpError } from "@/lib/auth";
import { getRunReport, requireRunOwner } from "@/lib/server/report";
import { RunClient } from "./run-client";

export const metadata: Metadata = { title: "Run" };
export const dynamic = "force-dynamic";

export default async function RunPage({ params }: { params: Promise<{ id: string; runId: string }> }) {
  const { id, runId } = await params;
  try {
    const { run } = await requireRunOwner(runId);
    if (run.projectId !== id) notFound();
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const report = await getRunReport(runId);
  if (!report) notFound();
  return (
    <RunClient
      key={`${report.run.status}-${report.summary.n}-${report.summary.goldN}`}
      projectId={id}
      initial={JSON.parse(JSON.stringify(report))}
      shareToken={report.shareToken}
    />
  );
}
