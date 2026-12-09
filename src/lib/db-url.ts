/** Normalises Supabase/Vercel connection strings for postgres-js (drops non-libpq params like `supa`). */
export function cleanDbUrl(raw: string): string {
  const url = new URL(raw);
  for (const key of [...url.searchParams.keys()]) {
    if (key !== "sslmode") url.searchParams.delete(key);
  }
  return url.toString();
}

/** Pooled (transaction mode) URL for runtime; Vercel's Supabase integration names it POSTGRES_URL. */
export function pooledDbUrl(): string | undefined {
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  return raw ? cleanDbUrl(raw) : undefined;
}

/** Direct/session URL for migrations. */
export function directDbUrl(): string | undefined {
  const raw = process.env.DATABASE_URL_DIRECT || process.env.POSTGRES_URL_NON_POOLING;
  return raw ? cleanDbUrl(raw) : undefined;
}
