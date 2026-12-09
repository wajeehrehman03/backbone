import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError } from "@/lib/auth";
import { encrypt } from "@/lib/security/crypto";
import { assertSafeUrl } from "@/lib/security/ssrf";

export const botFields = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(["mock", "prompt", "openai_compatible"]),
  model: z.string().trim().max(120).nullish(),
  endpointUrl: z.string().trim().url().max(500).nullish(),
  /** Write-only: encrypted at rest, never returned. Empty string clears it. */
  apiKey: z.string().max(500).optional(),
});

/** Strips the ciphertext; clients only learn whether a credential is set. */
export function publicBot(bot: typeof schema.bots.$inferSelect) {
  const { encryptedCreds, ...rest } = bot;
  return { ...rest, hasCredential: Boolean(encryptedCreds) };
}

export async function botValues(input: Partial<z.infer<typeof botFields>>) {
  const values: Partial<typeof schema.bots.$inferInsert> = {};
  if (input.name !== undefined) values.name = input.name;
  if (input.type !== undefined) values.type = input.type;
  if (input.model !== undefined) values.model = input.model || null;
  if (input.endpointUrl !== undefined) {
    if (input.endpointUrl) {
      try {
        await assertSafeUrl(input.endpointUrl);
      } catch (err) {
        throw new HttpError(400, `Endpoint rejected: ${err instanceof Error ? err.message : "unsafe URL"}`);
      }
    }
    values.endpointUrl = input.endpointUrl || null;
  }
  if (input.apiKey !== undefined) values.encryptedCreds = input.apiKey ? encrypt(input.apiKey) : null;
  return values;
}

export async function requireBot(projectId: string, botId: string) {
  const [bot] = await db()
    .select()
    .from(schema.bots)
    .where(and(eq(schema.bots.id, botId), eq(schema.bots.projectId, projectId)));
  if (!bot) throw new HttpError(404, "Bot not found");
  return bot;
}
