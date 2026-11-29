# Project: VentureApply AI
Purpose: find jobs, tailor CVs, and (later) apply automatically.
Stack: TypeScript, React 19, TanStack Start/Router, Vite 7, Nitro; Supabase (DB/auth); Vercel (hosting).
AI: Gemini → Groq → OpenRouter (`src/lib/ai.router.ts`).
Jobs: SerpAPI Google Jobs, UN Careers RSS, ReliefWeb RSS, Greenhouse/Ashby boards (`src/lib/job-sources.ts`), Jobicy. All free; no paid APIs before the grant.
Run: `npm ci && npx vite dev`  ·  Build: `npx vite build`  ·  Types: `npx tsc --noEmit` (known pre-existing errors)
Test: no test suite yet.
Deploy: merge to `main` → Vercel production. Every branch gets a Vercel preview.
Rules:
- Never invent facts about the code. Read it first.
- Show a plan (PRD in `docs/prd/`) and wait for Betel's approval before big changes.
- Update PROGRESS.md after every task.
- Maximum 3 attempts at one problem, then ask.
- Pin TanStack versions; Vercel blocks vulnerable ones. 1.169+ needs Vite 8.
- SerpAPI key lives in Vercel as `SerpAPI` (code also accepts `SERPAPI_KEY`).
- Live DB has schema not in repo migrations — check Supabase before schema changes.
- Local Node fetch needs `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt` in this sandbox.
- ReliefWeb RSS has bot protection: keep requests rare (24 h cache), never loop.
Current status: M1–M5b merged. Telegram daily alerts on feature/telegram-alerts (needs prod to test). Email later, WhatsApp after grant.
