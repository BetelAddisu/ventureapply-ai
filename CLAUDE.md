# Project: VentureApply AI
Purpose: find jobs, tailor CVs, and (later) apply automatically.
Stack: TypeScript, React 19, TanStack Start/Router, Vite 7, Nitro; Supabase (DB/auth); Vercel (hosting).
AI: Gemini → Groq → OpenRouter (`src/lib/ai.router.ts`).
Jobs: SerpAPI Google Jobs, UN Careers RSS, ReliefWeb RSS, Greenhouse/Ashby boards, Arbeitnow visa-sponsorship API (`src/lib/job-sources.ts`), Jobicy. Relocation link-out boards: `src/lib/relocation.ts`. All free; no paid APIs before the grant.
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
Current status (2026-11-29): ON HOLD (Betel moved to another project). All PRs up to #56 merged and live (#46 visa search, #49 visa preference, #51 grant finder, #52 AI fallback, #54–56 projects, proposals, Grant Assistant; 2026-12-03).
Untested in a browser: #43 (saved logins, batch apply). Open items + proposed suggestions: see docs/ROADMAP.md "Status and open items" (original plan: 5/5 milestones done).
Key server routes: /api/extension/suggest, /api/extension/logins, /api/extension/grant-draft, /api/telegram/webhook, /api/cron/daily-alerts.
Secrets (Vercel): SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET, CREDENTIALS_KEY, TELEGRAM_BOT_TOKEN, AI keys, SerpAPI.
Extension: `npm run build:extension` → extension/dist; popup UI (side panel was unreliable in Brave).
Grant Assistant extension (PRD 04 P3): `npm run build:grant-extension` → extension-grants/dist. Grants: Find Grants,
My projects, Proposals (`src/lib/grant*.ts`, `src/lib/proposal*.ts`); tables grant_projects, grant_proposals.
Decisions: never submit applications or answer declarations for the user; no paid APIs before the grant;
email alerts wait for a domain; WhatsApp after the grant.
