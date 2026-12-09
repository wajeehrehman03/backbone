import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { pooledDbUrl } from "@/lib/db-url";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as { __db?: Db; __sql?: postgres.Sql };

/** Pooled (transaction-mode) connection: prepared statements must be disabled. */
export function db(): Db {
  if (!globalForDb.__db) {
    const url = pooledDbUrl();
    if (!url) throw new Error("Missing DATABASE_URL / POSTGRES_URL");
    const client = postgres(url, { prepare: false, max: 5, idle_timeout: 20 });
    globalForDb.__sql = client;
    globalForDb.__db = drizzle(client, { schema });
  }
  return globalForDb.__db;
}

export { schema };
