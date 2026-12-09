import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { pooledDbUrl } from "@/lib/db-url";
import { env } from "@/lib/env";
import { supabaseConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let dbStatus: "ok" | "error" | "unconfigured" = "unconfigured";
  if (pooledDbUrl()) {
    try {
      await db().execute(sql`select 1`);
      dbStatus = "ok";
    } catch {
      dbStatus = "error";
    }
  }
  const body = {
    status: dbStatus === "error" ? "degraded" : "ok",
    db: dbStatus,
    auth: supabaseConfigured() ? "configured" : "unconfigured",
    encryption: process.env.ENCRYPTION_KEY ? "configured" : "unconfigured",
    provider: env().DEFAULT_PROVIDER,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local",
    latencyMs: Date.now() - started,
  };
  return NextResponse.json(body, { status: dbStatus === "error" ? 503 : 200 });
}
