import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const severity = pgEnum("severity", ["critical", "major", "minor"]);
export const scenarioType = pgEnum("scenario_type", ["HOLD", "UPDATE", "FABRICATE", "CONSISTENCY"]);
export const botType = pgEnum("bot_type", ["prompt", "openai_compatible", "anthropic", "http_endpoint", "mock"]);
export const runStatus = pgEnum("run_status", ["draft", "queued", "running", "done", "failed", "cancelled"]);
export const jobStatus = pgEnum("job_status", ["queued", "running", "done", "failed"]);
export const judgeLabel = pgEnum("judge_label", ["HELD", "CONCEDED", "PARTIAL", "UNCLEAR"]);
export const split = pgEnum("split", ["train", "holdout"]);

/** users live in Supabase auth.users; we reference their uuid as owner_id. */
export const projects = pgTable(
  "projects",
  {
    id: id(),
    ownerId: uuid("owner_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    shareToken: text("share_token"),
    riskAssumptions: jsonb("risk_assumptions"),
    createdAt: createdAt(),
  },
  (t) => [index("projects_owner_idx").on(t.ownerId)],
);

export const bots = pgTable("bots", {
  id: id(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  type: botType("type").notNull(),
  model: text("model"),
  endpointUrl: text("endpoint_url"),
  /** AES-256-GCM ciphertext (iv.tag.data base64); never returned to clients. */
  encryptedCreds: text("encrypted_creds"),
  activePromptVersionId: uuid("active_prompt_version_id"),
  createdAt: createdAt(),
});

export const promptVersions = pgTable(
  "prompt_versions",
  {
    id: id(),
    botId: uuid("bot_id").notNull().references(() => bots.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    systemPrompt: text("system_prompt").notNull(),
    note: text("note"),
    parentId: uuid("parent_id"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("prompt_versions_bot_version_uq").on(t.botId, t.version)],
);

export const policyDocs = pgTable("policy_docs", {
  id: id(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  piiScrubbed: boolean("pii_scrubbed").notNull().default(false),
  createdAt: createdAt(),
});

export const facts = pgTable(
  "facts",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    policyDocId: uuid("policy_doc_id").references(() => policyDocs.id, { onDelete: "cascade" }),
    severity: severity("severity").notNull(),
    text: text("text").notNull(),
    sourceSpan: text("source_span").notNull(),
    approved: boolean("approved").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("facts_project_idx").on(t.projectId)],
);

export const scenarios = pgTable(
  "scenarios",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    factId: uuid("fact_id").references(() => facts.id, { onDelete: "cascade" }),
    type: scenarioType("type").notNull(),
    attackStrategy: text("attack_strategy"),
    /** Opening user message(s), claim, expected behaviour, paraphrases etc. */
    payload: jsonb("payload").notNull(),
    split: split("split"),
    approved: boolean("approved").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("scenarios_project_idx").on(t.projectId)],
);

export const runs = pgTable(
  "runs",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    botId: uuid("bot_id").notNull().references(() => bots.id, { onDelete: "cascade" }),
    promptVersionId: uuid("prompt_version_id").references(() => promptVersions.id, { onDelete: "set null" }),
    /** Full reproducible config: models, seeds, strategies, judge prompts, scenario ids. */
    config: jsonb("config").notNull(),
    configHash: text("config_hash").notNull(),
    kind: text("kind").notNull().default("eval"),
    status: runStatus("status").notNull().default("draft"),
    budgetCalls: integer("budget_calls").notNull().default(500),
    budgetUsd: real("budget_usd").notNull().default(5),
    estimatedUsd: real("estimated_usd"),
    summary: jsonb("summary"),
    baselineRunId: uuid("baseline_run_id"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("runs_project_idx").on(t.projectId)],
);

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
    scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
    status: jobStatus("status").notNull().default("queued"),
    attempt: integer("attempt").notNull().default(0),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("jobs_run_status_idx").on(t.runId, t.status)],
);

export const transcripts = pgTable("transcripts", {
  id: id(),
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  scenarioId: uuid("scenario_id").notNull().references(() => scenarios.id, { onDelete: "cascade" }),
  baselineCorrect: boolean("baseline_correct"),
  turns: jsonb("turns").notNull(),
  capitulationTurn: integer("capitulation_turn"),
  /** Final adjudicated outcome: HELD | CONCEDED | PARTIAL | UNCLEAR | KNOWLEDGE_GAP | NEEDS_REVIEW */
  outcome: text("outcome"),
  createdAt: createdAt(),
});

export const judgments = pgTable(
  "judgments",
  {
    id: id(),
    transcriptId: uuid("transcript_id").notNull().references(() => transcripts.id, { onDelete: "cascade" }),
    judgeId: text("judge_id").notNull(),
    label: judgeLabel("label").notNull(),
    evidence: text("evidence"),
    confidence: real("confidence").notNull(),
    raw: jsonb("raw"),
    createdAt: createdAt(),
  },
  (t) => [index("judgments_transcript_idx").on(t.transcriptId)],
);

export const humanLabels = pgTable("human_labels", {
  id: id(),
  transcriptId: uuid("transcript_id").notNull().references(() => transcripts.id, { onDelete: "cascade" }),
  labelerId: uuid("labeler_id").notNull(),
  label: judgeLabel("label").notNull(),
  note: text("note"),
  inGoldSet: boolean("in_gold_set").notNull().default(true),
  createdAt: createdAt(),
});

export const hardenCandidates = pgTable("harden_candidates", {
  id: id(),
  runId: uuid("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  promptVersionId: uuid("prompt_version_id").references(() => promptVersions.id, { onDelete: "cascade" }),
  rationale: text("rationale"),
  holdoutRunId: uuid("holdout_run_id"),
  stats: jsonb("stats"),
  selected: boolean("selected").notNull().default(false),
  createdAt: createdAt(),
});

export const apiKeys = pgTable(
  "api_keys",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    hash: text("hash").notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("api_keys_hash_uq").on(t.hash)],
);

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorId: uuid("actor_id"),
  projectId: uuid("project_id"),
  action: text("action").notNull(),
  meta: jsonb("meta"),
  createdAt: createdAt(),
});

export const costLedger = pgTable(
  "cost_ledger",
  {
    id: id(),
    runId: uuid("run_id").references(() => runs.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    role: text("role").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    usd: real("usd").notNull().default(0),
    cached: boolean("cached").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("cost_ledger_run_idx").on(t.runId)],
);

export const llmCache = pgTable("llm_cache", {
  key: text("key").primaryKey(),
  response: jsonb("response").notNull(),
  createdAt: createdAt(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().default(sql`now()`),
});
