import type { Metadata } from "next";
import { env } from "@/lib/env";
import { ownedProject } from "@/lib/server/page-guard";
import { CiClient } from "./ci-client";

export const metadata: Metadata = { title: "CI & API keys" };
export const dynamic = "force-dynamic";

export default async function CiPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ownedProject(id, `/projects/${id}/ci`);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-title font-semibold">CI gate & API keys</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Run Backbone on every pull request. The gate fails when the score drops below your threshold, or when it drops
          significantly versus the last finished run.
        </p>
      </div>
      <CiClient projectId={id} appUrl={env().APP_URL} />
    </div>
  );
}
