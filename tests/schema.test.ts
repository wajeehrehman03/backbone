import { is } from "drizzle-orm";
import { PgTable, getTableConfig } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";

const tables = Object.values(schema as Record<string, unknown>).filter((v): v is PgTable => is(v, PgTable));

describe("schema", () => {
  it("defines the full data model", () => {
    const names = tables.map((t) => getTableConfig(t).name);
    for (const required of ["projects", "bots", "facts", "scenarios", "runs", "jobs", "judgments", "human_labels", "api_keys", "audit_log", "cost_ledger"]) {
      expect(names).toContain(required);
    }
  });

  it("enables RLS on every table in the RLS migration", () => {
    const rls = readFileSync("drizzle/0001_rls.sql", "utf8");
    for (const t of tables) expect(rls).toContain(`'${getTableConfig(t).name}'`);
  });
});
