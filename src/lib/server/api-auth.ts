import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError } from "@/lib/auth";
import { hashApiKey } from "@/lib/security/apikey";

/** Authenticates a CI request by its project API key (Bearer bb_live_...). Only the sha256 hash is stored. */
export async function requireApiKey(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!key.startsWith("bb_")) throw new HttpError(401, "Missing or malformed API key");
  const [row] = await db()
    .select()
    .from(schema.apiKeys)
    .where(and(eq(schema.apiKeys.hash, hashApiKey(key)), isNull(schema.apiKeys.revokedAt)))
    .limit(1);
  if (!row) throw new HttpError(401, "Invalid API key");
  await db().update(schema.apiKeys).set({ lastUsedAt: new Date() }).where(eq(schema.apiKeys.id, row.id));
  return { projectId: row.projectId, keyId: row.id };
}
