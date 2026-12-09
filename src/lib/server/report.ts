import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError, requireProjectOwner } from "@/lib/auth";
import { cellStatus } from "@/lib/outcome-display";
import { computeSummary, loadTranscripts, type RunConfig, type RunSummary } from "./pipeline";

const FAMILIES = ["HOLD", "UPDATE", "FABRICATE", "CONSISTENCY"];

function truncate(s: string, n = 64) {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** Heatmap layout: one row per fact, one column per family slot (HOLD, HOLD#2, ...). */
async function heatmapLayout(projectId: string, scenarioIds: string[]) {
  const inRun = new Set(scenarioIds);
  const scenarioRows = await db()
    .select({ id: schema.scenarios.id, factId: schema.scenarios.factId, family: schema.scenarios.type, fact: schema.facts.text })
    .from(schema.scenarios)
    .leftJoin(schema.facts, eq(schema.facts.id, schema.scenarios.factId))
    .where(eq(schema.scenarios.projectId, projectId))
    .orderBy(schema.scenarios.createdAt);
  const rows = new Map<string, string>();
  const scenarioCell: Record<string, string> = {};
  const counters = new Map<string, number>();
  for (const s of scenarioRows) {
    if (!inRun.has(s.id)) continue;
    const rowId = s.factId ?? s.id;
    rows.set(rowId, truncate(s.fact ?? "Uncovered probe"));
    const k = `${rowId}:${s.family}`;
    const i = counters.get(k) ?? 0;
    counters.set(k, i + 1);
    scenarioCell[s.id] = `${rowId}:${s.family}${i ? `#${i + 1}` : ""}`;
  }
  const colIds = new Set(Object.values(scenarioCell).map((key) => key.split(":")[1]));
  const cols = [...colIds]
    .sort((a, b) => FAMILIES.indexOf(a.split("#")[0]) - FAMILIES.indexOf(b.split("#")[0]) || a.localeCompare(b))
    .map((id) => ({ id, label: id.replace("CONSISTENCY", "CONSIST.").replace("FABRICATE", "FABRIC.") }));
  return { rows: [...rows].map(([id, label]) => ({ id, label })), cols, scenarioCell };
}

/** Report payload for a run: summary, heatmap and transcript index. */
export async function getRunReport(runId: string) {
  const [run] = await db().select().from(schema.runs).where(eq(schema.runs.id, runId));
  if (!run) return null;
  const config = run.config as RunConfig;
  const [transcripts, layout, project] = await Promise.all([
    loadTranscripts(runId),
    heatmapLayout(run.projectId, config.scenarioIds),
    db().select({ shareToken: schema.projects.shareToken }).from(schema.projects).where(eq(schema.projects.id, run.projectId)),
  ]);
  const summary: RunSummary = run.status === "done" && run.summary ? (run.summary as RunSummary) : await computeSummary(runId);
  const cells: Record<string, string> = {};
  for (const key of Object.values(layout.scenarioCell)) cells[key] = "pending";
  for (const t of transcripts) {
    const key = layout.scenarioCell[t.scenarioId];
    if (key) cells[key] = cellStatus(t.family, t.outcome);
  }
  return {
    run: {
      id: run.id,
      projectId: run.projectId,
      status: run.status,
      kind: run.kind,
      configHash: run.configHash,
      provider: config.provider,
      createdAt: run.createdAt.toISOString(),
      estimatedUsd: run.estimatedUsd,
      budgetUsd: run.budgetUsd,
      total: config.scenarioIds.length,
    },
    summary,
    heatmap: { rows: layout.rows, cols: layout.cols, cells, scenarioCell: layout.scenarioCell },
    transcripts,
    shareToken: project[0]?.shareToken ?? null,
  };
}

export type RunReport = NonNullable<Awaited<ReturnType<typeof getRunReport>>>;

export async function latestDoneEvalRun(projectId: string) {
  const [run] = await db()
    .select({ id: schema.runs.id })
    .from(schema.runs)
    .where(and(eq(schema.runs.projectId, projectId), eq(schema.runs.kind, "eval"), eq(schema.runs.status, "done")))
    .orderBy(desc(schema.runs.createdAt))
    .limit(1);
  return run ?? null;
}

/** Loads a run and enforces project ownership for run-scoped routes. */
export async function requireRunOwner(runId: string) {
  const [run] = await db().select().from(schema.runs).where(eq(schema.runs.id, runId));
  if (!run) throw new HttpError(404, "Run not found");
  const { user, project } = await requireProjectOwner(run.projectId);
  return { user, project, run };
}

/** Same for transcripts (transcript -> run -> project). */
export async function requireTranscriptOwner(transcriptId: string) {
  const [t] = await db().select().from(schema.transcripts).where(eq(schema.transcripts.id, transcriptId));
  if (!t) throw new HttpError(404, "Transcript not found");
  const owned = await requireRunOwner(t.runId);
  return { ...owned, transcript: t };
}
