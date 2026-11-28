# Project: VentureApply AI
Purpose: find jobs, tailor CVs, and (later) apply automatically.
Stack: TypeScript, React 19, TanStack Start/Router, Vite 7, Nitro; Supabase (DB/auth); Vercel (hosting).
AI: Gemini → Groq → OpenRouter (`src/lib/ai.router.ts`). Jobs: SerpAPI Google Jobs + Jobicy.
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
Current status: job search fixed on PR #33 (not merged). PRD 01 (job discovery) awaiting approval.
