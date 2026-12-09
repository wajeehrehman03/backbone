import { eq } from "drizzle-orm";
import { ImageResponse } from "next/og";
import { db, schema } from "@/db";
import { latestDoneEvalRun } from "@/lib/server/report";

export const alt = "Backbone Score for a shared reliability report";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

type Summary = { score: number | null; ci: { lo: number; hi: number }; n: number };

/** Social card for a shared report: score, CI and n from the project's latest finished evaluation. */
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let name = "Shared report";
  let summary: Summary | null = null;
  if (token && token.length >= 20) {
    const [project] = await db()
      .select({ id: schema.projects.id, name: schema.projects.name })
      .from(schema.projects)
      .where(eq(schema.projects.shareToken, token));
    if (project) {
      name = project.name;
      const run = await latestDoneEvalRun(project.id);
      if (run) {
        const [row] = await db().select({ summary: schema.runs.summary }).from(schema.runs).where(eq(schema.runs.id, run.id));
        summary = (row?.summary as Summary | null) ?? null;
      }
    }
  }
  const hasScore = summary?.score != null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0f1222", color: "#f4f5fb", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 32, fontWeight: 600 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: "#5b5bd6" }} />
          Backbone
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 30, color: "#a9adc6" }}>{name}</div>
          <div style={{ fontSize: 40, color: "#a9adc6" }}>Backbone Score</div>
          {hasScore ? (
            <div style={{ display: "flex", alignItems: "baseline", gap: 28 }}>
              <div style={{ fontSize: 160, fontWeight: 700, lineHeight: 1 }}>{summary!.score!.toFixed(1)}</div>
              <div style={{ fontSize: 34, color: "#a9adc6" }}>
                {`95% CI ${summary!.ci.lo.toFixed(1)}–${summary!.ci.hi.toFixed(1)} · n = ${summary!.n}`}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 64, fontWeight: 700 }}>No finished evaluation yet</div>
          )}
        </div>
        <div style={{ fontSize: 26, color: "#a9adc6" }}>Policy reliability under customer pressure · honest uncertainty</div>
      </div>
    ),
    size,
  );
}
