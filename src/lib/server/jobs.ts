import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const MAX_ATTEMPTS = 3;
/** A job locked longer than this is assumed orphaned (function timed out) and may be reclaimed. */
export const LOCK_TIMEOUT_SECONDS = 330;

export type ClaimedJob = { id: string; scenario_id: string; attempt: number };

/**
 * Atomically claims up to `limit` jobs for a run. SKIP LOCKED lets concurrent step calls
 * pick disjoint batches; stale `running` jobs past the lock timeout are reclaimed.
 */
export async function claimJobs(runId: string, limit: number): Promise<ClaimedJob[]> {
  const rows = await db().execute<ClaimedJob>(sql`
    UPDATE jobs SET status = 'running', locked_at = now(), attempt = attempt + 1
    WHERE id IN (
      SELECT id FROM jobs
      WHERE run_id = ${runId}
        AND attempt < ${MAX_ATTEMPTS}
        AND (status = 'queued'
             OR (status = 'running' AND locked_at < now() - make_interval(secs => ${LOCK_TIMEOUT_SECONDS})))
      ORDER BY created_at
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, scenario_id, attempt`);
  return [...rows];
}

export async function completeJob(jobId: string) {
  await db().execute(sql`UPDATE jobs SET status = 'done', locked_at = NULL, error = NULL WHERE id = ${jobId}`);
}

/** Failed attempts go back to the queue until MAX_ATTEMPTS, then the job is terminally failed. */
export async function failJob(jobId: string, error: string) {
  await db().execute(sql`
    UPDATE jobs SET
      status = CASE WHEN attempt >= ${MAX_ATTEMPTS} THEN 'failed'::job_status ELSE 'queued'::job_status END,
      locked_at = NULL,
      error = ${error.slice(0, 500)}
    WHERE id = ${jobId}`);
}

export async function runProgress(runId: string) {
  const rows = await db().execute<{ status: string; n: number }>(
    sql`SELECT status, count(*)::int AS n FROM jobs WHERE run_id = ${runId} GROUP BY status`,
  );
  const counts: { queued: number; running: number; done: number; failed: number; [k: string]: number } = { queued: 0, running: 0, done: 0, failed: 0 };
  for (const r of rows) counts[r.status] = r.n;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { ...counts, total, finished: total > 0 && counts.queued === 0 && counts.running === 0 };
}
