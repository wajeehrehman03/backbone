import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { HttpError } from "@/lib/auth";

/** Fixed-window limiter backed by the rate_limits table (works across serverless instances). */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const rows = await db().execute<{ count: number }>(sql`
    INSERT INTO rate_limits (key, count, window_start) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSec}) THEN 1 ELSE rate_limits.count + 1 END,
      window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSec}) THEN now() ELSE rate_limits.window_start END
    RETURNING count`);
  const count = Number([...rows][0]?.count ?? 0);
  if (count > limit) throw new HttpError(429, "Too many requests, slow down a little");
}
