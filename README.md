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
_Written up in M7 (fact extraction, HOLD/UPDATE/FABRICATE/CONSISTENCY families, baseline gating, judge panel and
calibration, scoring with CIs)._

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
_Coming in M5._

## Limits
Judges are noisy instruments, customers are simulated, samples are small, and fixes are prompt-level only. See the
Method & Limits page.
