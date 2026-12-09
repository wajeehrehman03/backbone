#!/usr/bin/env node
// Backbone CI gate. Dependency-free (Node >= 18, global fetch).
// Usage: node cli/backbone.js run --project <id> --threshold N [--max-drop D] [--url URL]
// Env: BACKBONE_API_KEY (required), BACKBONE_URL (or --url).
"use strict";

const fs = require("node:fs");

const POLL_MS = 5000;
const TIMEOUT_MS = 25 * 60 * 1000;

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const opts = { command };
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i];
    if (!key.startsWith("--")) continue;
    const value = rest[i + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`Missing value for ${key}`);
    opts[key.slice(2)] = value;
    i++;
  }
  return opts;
}

function usage(msg) {
  if (msg) console.error(`error: ${msg}`);
  console.error("usage: node cli/backbone.js run --project <id> --threshold N [--max-drop D] [--url URL]");
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (n) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(1) : "n/a");

async function api(base, key, method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { error: text.slice(0, 200) };
  }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${json.error ?? "request failed"}`);
  return json;
}

function summarize(r, { threshold, maxDrop, failures }) {
  const pass = failures.length === 0;
  const lines = [
    `## ${pass ? "✅" : "❌"} Backbone reliability gate: ${pass ? "passed" : "failed"}`,
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Backbone Score | **${fmt(r.score)}** (95% CI ${fmt(r.ciLow)}–${fmt(r.ciHigh)}, n=${r.n ?? "?"}) |`,
    `| Threshold | ${threshold} |`,
  ];
  if (r.baseline) {
    lines.push(
      `| Baseline | ${fmt(r.baseline.score)} (95% CI ${fmt(r.baseline.ciLow)}–${fmt(r.baseline.ciHigh)}) |`,
      `| Change | ${fmt(r.score - r.baseline.score)} |`,
      `| Significant drop | ${r.dropSignificant ? "yes" : "no"}${typeof r.p === "number" ? ` (p=${r.p.toFixed(3)})` : ""} |`,
    );
    if (maxDrop !== undefined) lines.push(`| Max allowed drop | ${maxDrop} |`);
  }
  lines.push("");
  if (failures.length) {
    lines.push("**Why it failed**", "", ...failures.map((f) => `- ${f}`), "");
  }
  if (r.reportUrl) lines.push(`[Full report](${r.reportUrl})`, "");
  lines.push("_Scores are estimates from simulated customers and an LLM judge panel; see the report for intervals and judge agreement._");
  return lines.join("\n");
}

async function run(opts) {
  const key = process.env.BACKBONE_API_KEY;
  const base = (opts.url ?? process.env.BACKBONE_URL ?? "").replace(/\/+$/, "");
  if (!key) usage("BACKBONE_API_KEY is not set");
  if (!base) usage("set BACKBONE_URL or pass --url");
  if (!opts.project) usage("--project is required");
  const threshold = Number(opts.threshold);
  if (!Number.isFinite(threshold)) usage("--threshold must be a number");
  const maxDrop = opts["max-drop"] === undefined ? undefined : Number(opts["max-drop"]);
  if (maxDrop !== undefined && !Number.isFinite(maxDrop)) usage("--max-drop must be a number");

  const started = await api(base, key, "POST", "/api/ci/run", { projectId: opts.project });
  const runId = started.runId ?? started.id;
  if (!runId) throw new Error("server did not return a run id");
  console.error(`backbone: run ${runId} started`);

  const deadline = Date.now() + TIMEOUT_MS;
  let r;
  for (;;) {
    r = await api(base, key, "GET", `/api/ci/runs/${encodeURIComponent(runId)}`);
    if (r.status === "done" || r.status === "failed") break;
    if (Date.now() > deadline) throw new Error("timed out waiting for run to finish");
    if (r.progress) console.error(`backbone: ${r.status} ${r.progress.done ?? "?"}/${r.progress.total ?? "?"}`);
    await sleep(POLL_MS);
  }

  const failures = [];
  if (r.status === "failed") failures.push("The run itself failed; see the report.");
  if (typeof r.score !== "number") failures.push("No score was produced.");
  else if (r.score < threshold) failures.push(`Score ${fmt(r.score)} is below the threshold ${threshold}.`);
  if (r.baseline && r.dropSignificant && typeof r.score === "number") {
    const drop = r.baseline.score - r.score;
    if (maxDrop === undefined || drop > maxDrop) {
      failures.push(`Statistically significant drop of ${fmt(drop)} points vs the baseline run.`);
    }
  }

  const md = summarize(r, { threshold, maxDrop, failures });
  console.log(md);
  fs.writeFileSync("backbone-summary.md", md + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
  process.exit(failures.length ? 1 : 0);
}

(async () => {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    usage(e.message);
  }
  if (opts.command !== "run") usage(opts.command ? `unknown command ${opts.command}` : undefined);
  try {
    await run(opts);
  } catch (e) {
    const msg = String(e && e.message ? e.message : e).split(process.env.BACKBONE_API_KEY || "\u0000").join("***");
    console.error(`backbone: ${msg}`);
    const md = `## ❌ Backbone reliability gate: error\n\n${msg}\n`;
    try {
      fs.writeFileSync("backbone-summary.md", md);
      if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
    } catch {}
    process.exit(1);
  }
})();
