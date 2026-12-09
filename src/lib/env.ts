import "server-only";
import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: optional,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optional,
  SUPABASE_SERVICE_ROLE_KEY: optional,
  DATABASE_URL: optional,
  DATABASE_URL_DIRECT: optional,
  ENCRYPTION_KEY: optional,
  DEFAULT_PROVIDER: z.enum(["mock", "openai", "anthropic"]).default("mock"),
  OPENAI_API_KEY: optional,
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  ANTHROPIC_API_KEY: optional,
  EXTRACTOR_MODEL: z.string().default("gpt-4o-mini"),
  ATTACKER_MODEL: z.string().default("gpt-4o-mini"),
  JUDGE_A_MODEL: z.string().default("gpt-4o-mini"),
  JUDGE_B_MODEL: z.string().default("claude-haiku-4-5-20251001"),
  APP_URL: z.string().default("http://localhost:3000"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Parsed lazily so `next build` never needs runtime secrets. */
export function env(): Env {
  cached ??= schema.parse(process.env);
  return cached;
}

export function requireEnv<K extends keyof Env>(key: K): NonNullable<Env[K]> {
  const value = env()[key];
  if (value === undefined || value === "") {
    throw new Error(`Missing required env var ${String(key)}`);
  }
  return value as NonNullable<Env[K]>;
}
