@AGENTS.md

# Backbone — reliability gate for company AI assistants

## Decisions (fixed)
- Next.js 16.5 App Router (cacheComponents OFF for auth simplicity), TS, Tailwind v4, shadcn-style local components, Framer Motion, lucide-react.
- Drizzle + postgres-js on Supabase. Runtime uses pooled URL with `prepare:false`; migrations use DATABASE_URL_DIRECT.
- RLS enabled on every table, no policies; all DB access via server routes; ownership checked in code (`requireProjectOwner`).
- Supabase Auth via @supabase/ssr; session refresh in `src/proxy.ts`.
- Providers via plain fetch: OpenAI-compatible + Anthropic + deterministic MOCK (seeded cave probability).
- Jobs: state machine queued→running→done|failed, atomic claim with `FOR UPDATE SKIP LOCKED`.
- Stats hand-rolled (Wilson, bootstrap, McNemar exact). Charts hand-rolled SVG. No fabricated numbers anywhere.
- Secrets: AES-256-GCM (ENCRYPTION_KEY, 32 bytes base64). Never sent to client, redacted in logs.

## Commands
- `npm run dev` | `npm run build` | `npm run lint` | `npm run typecheck` | `npm test`
- `npm run db:generate` (drizzle-kit) | `npm run db:migrate` (direct URL) | `npm run db:seed`
- `bash scripts/smoke.sh <url>` after each prod deploy

## Env vars (see .env.example; never commit values)
NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
DATABASE_URL (pooled :6543), DATABASE_URL_DIRECT (:5432), ENCRYPTION_KEY,
OPENAI_API_KEY, OPENAI_BASE_URL, ANTHROPIC_API_KEY, ATTACKER_MODEL, JUDGE_A_MODEL, JUDGE_B_MODEL,
EXTRACTOR_MODEL, DEFAULT_PROVIDER (auto|mock|openai|anthropic), APP_URL. Models (OpenRouter, "primary,fallback"): bot nemotron-3.5-lightning, attacker flint-v1.1, judge A gemma-4-26b, judge B nemotron-3.5-super-vl, extractor gemma-4-31b. Perplexity decider models are NOT chat models

## Status
- Engine+runner+harden+seed done; demo seeded (mock). Live: https://backbone-beige.vercel.app · Repo: github.com/wajeehrehman03/backbone
- M1-M6 merged + deployed (mock demo seeded). Deploy: `vercel deploy --prod` from a clean checkout (bb-deploy worktree)
- Auto-deploy: .github/workflows/deploy.yml (needs repo secret VERCEL_TOKEN set by a human)
- Real-provider runs need OPENAI_API_KEY (OpenRouter) set by a human via `vercel env add`; gold-set labels pending

## Human TODOs
- Install GitHub CLI (`winget install GitHub.cli`) then `gh auth login`; choose public/private.
- Create Supabase project; set env vars yourself via `! vercel env add NAME` (do NOT paste secrets in chat).
- Provide FlyRight policy text review, label >=40 gold-set transcripts, data/questions.json (benchmark).
