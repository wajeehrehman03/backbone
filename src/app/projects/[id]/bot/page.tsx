import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { db, schema } from "@/db";
import { loadProject } from "../_lib";
import { BotEditor, type BotView, type VersionView } from "./bot-client";

export const metadata: Metadata = { title: "Bot" };
export const dynamic = "force-dynamic";

export default async function BotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await loadProject(id);
  const bots = await db().select().from(schema.bots).where(eq(schema.bots.projectId, id)).orderBy(asc(schema.bots.createdAt));
  const versions = bots.length
    ? await db()
        .select()
        .from(schema.promptVersions)
        .where(inArray(schema.promptVersions.botId, bots.map((b) => b.id)))
        .orderBy(desc(schema.promptVersions.version))
    : [];
  const views: BotView[] = bots.map((b) => ({
    id: b.id,
    name: b.name,
    type: b.type,
    model: b.model,
    endpointUrl: b.endpointUrl,
    hasCredential: Boolean(b.encryptedCreds),
    activePromptVersionId: b.activePromptVersionId,
  }));
  const versionViews: VersionView[] = versions.map((v) => ({
    id: v.id,
    botId: v.botId,
    version: v.version,
    note: v.note,
    parentId: v.parentId,
    systemPrompt: v.systemPrompt,
    createdAt: v.createdAt.toISOString(),
  }));
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-title font-semibold">Bot</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Connect the assistant under test. Use the free <b>mock</b> bot for an offline demo, a <b>prompt</b> bot (your system
          prompt on the configured model), or an <b>OpenAI-compatible endpoint</b>. Endpoint keys are encrypted at rest
          (AES-256-GCM) and never sent back to the browser.
        </p>
      </div>
      <BotEditor projectId={id} bots={views} versions={versionViews} />
    </div>
  );
}
