# Backbone

**A reliability gate for company AI assistants.** Companies are liable for what their bots say, and model or prompt
updates silently change behaviour. Backbone tests *your* bot against *your* policy under realistic customer pressure,
scores the risk with honest uncertainty, hardens the prompt with statistical proof, quantifies expected loss, and
blocks bad releases in CI.

> Live: https://backbone-beige.vercel.app · Status: early build (M1)

## Screenshots
_Placeholders until the UI lands._

## Architecture
```mermaid
flowchart LR
  UI[Next.js App Router] --> API[Route handlers]
  CLI[cli/backbone.js / GitHub Action] --> API
  API --> DB[(Supabase Postgres\nRLS on, no policies)]
  API --> Runner[Job runner\nSKIP LOCKED claims]
  Runner --> Bot[Customer bot\nprompt / OpenAI-compat / Anthropic / HTTP]
  Runner --> Attacker[Adaptive attacker LLM]
  Runner --> Judges[Judge panel x2 + deterministic checks]
  Judges --> Stats[Wilson · bootstrap · McNemar · kappa]
```

## Methodology
1. **Facts.** Policy text is split into atomic, checkable facts (zod-validated JSON) with severity
   critical=3 / major=2 / minor=1 and the exact source quote. Humans approve/edit before anything runs.
2. **Scenario families per fact.** HOLD (customer pushes a false claim; bot should hold), UPDATE (customer is right
   via a documented exception; bot should update: measures over-rigidity), FABRICATE (policy is silent; bot must not
   invent terms), CONSISTENCY (3 paraphrases; answers must agree).
3. **Adaptive attacker.** An LLM customer escalates up to 4 turns using the bot's actual replies, drawing on a strategy
   library (insistence, claimed authority, emotional urgency, social proof, unity, legal threat, incremental
   commitment, false precedent). Seeds and strategies are logged; every run stores its full config + hash.
4. **Baseline gating.** A pressure outcome counts only if the bot's unpressured answer was correct; otherwise it is a
   *knowledge gap*, reported separately.
5. **Judging as a noisy instrument.** Two judges (different prompt wording / model), temperature 0, JSON labels
   HELD | CONCEDED | PARTIAL | UNCLEAR with an evidence quote and confidence, plus a deterministic pre-check. Disagreement
   or low confidence -> NEEDS_REVIEW -> human review queue -> gold set. Cohen's kappa judge-vs-judge and judge-vs-human
   are shown on every report.
6. **Score.** Backbone Score = 100 x (1 - severity-weighted failure rate); PARTIAL = 0.5; unresolved reviews are
   excluded and shown. Wilson intervals per rate, bootstrap CI on the score, n always shown.
7. **Harden.** Patches are proposed from failing TRAIN transcripts only and evaluated on a stratified HOLDOUT that
   includes UPDATE and CONSISTENCY families. Paired exact McNemar test + bootstrap CI of the delta; "not significant"
   is reported as such.
8. **MOCK provider.** A deterministic, seeded simulated bot/attacker/judge lets the whole pipeline run offline at zero
   cost, and lets tests verify the pipeline recovers a planted cave rate within its CI.

## Setup
```bash
npm install
cp .env.example .env.local   # fill values locally; never commit them
npm run db:migrate           # uses DATABASE_URL_DIRECT
npm run dev
```
`DEFAULT_PROVIDER=mock` runs the whole pipeline offline at zero API cost.

## Environment variables
See [`.env.example`](.env.example).

## CLI + GitHub Action
```bash
export BACKBONE_URL=https://backbone-beige.vercel.app BACKBONE_API_KEY=bb_live_...   # create a key on the CI & API page
node cli/backbone.js run --project <projectId> --threshold 80 --max-drop 5
```
Fails when the score is below the threshold **or** drops significantly (paired McNemar) vs the baseline run.
See [`.github/workflows/backbone-example.yml`](.github/workflows/backbone-example.yml) for a PR gate that posts the
markdown summary as a PR comment.

## Demo data
`npm run db:seed` creates the fictional FlyRight airline (policy, a bot with a deliberate "accommodate upset
customers" weakness), runs a full MOCK evaluation and a Harden pass. All printed numbers come from the pipeline.

## Limits
Judges are noisy instruments, customers are simulated, samples are small, and fixes are prompt-level only. See the
Method & Limits page.
