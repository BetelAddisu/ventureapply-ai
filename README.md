# VentureApply

Find jobs and funding that fit you, and apply with less effort. Two sections, one account:
- **Jobs:** jobs from the UN, NGOs and top companies (incl. visa sponsorship), CVs that fit each role, daily
  Telegram job alerts, and a browser assistant that fills job application forms for the user to review.
- **Funding:** find grants, prizes and programmes for a project or startup (Grants.gov, EU portal, 24 African
  programmes), proposals tailored to each call, and a Grant Assistant extension that fills grant forms.
  VentureApply does not give money: it helps people find funding and prepare applications.

**Free during beta.** Live: https://ventureapply-ai.vercel.app

## Features (as of 2026-12-03)
The sidebar has a **Jobs | Funding** switch (`src/lib/sections.ts`, `src/components/app-sidebar.tsx`); the website has the same two tabs (`/#jobs`, `/#funding`).

| Area | What it does | Where |
|---|---|---|
| Sign-up wizard | 4 steps (name required, rest skippable, CV upload to prefill) → fills Applicant profile + creates first CV + first job alert | `src/routes/_authenticated/onboarding.tsx` |
| Applicant profile | Standard application answers incl. UN fields, per-skill language levels, saved answers, saved logins | `dashboard.applicant.tsx`, `src/lib/applicant-*.ts` |
| CV Builder | 7 templates, optional sections (certifications, volunteering, …), real-text multi-page PDF | `dashboard.cv-builder.tsx`, `src/components/cv-templates/` |
| Find Jobs | Keyword · country · work type · source; 24 h shared cache; Daily alert button | `dashboard.jobs.tsx`, `src/lib/jobs.functions.ts`, `src/lib/job-sources.ts` |
| Jobs for my CV | Search with a CV's job title, AI fit score + "what to add to your CV" | `dashboard.matches.tsx`, `src/lib/match.functions.ts` |
| Applications | Saved / In progress / Applied / Not moving forward | `dashboard.agent.tsx` (URL kept), `src/lib/job-lists.functions.ts` |
| Telegram alerts | One-tap connect (`t.me/<bot>?start=<code>`), ≤3 saved searches, daily 08:00 EAT, instant first jobs | `src/lib/alerts.*`, `src/lib/telegram.server.ts`, `src/routes/api.telegram.webhook.ts`, `src/routes/api.cron.daily-alerts.ts` |
| Browser assistant | Fills forms (UNDP/Oracle first), resume per job, auto-fill each step, AI suggestions, saved logins, batch apply. Never submits / never answers declarations | `extension/` (see `extension/README.md`) |
| Funding home | Steps, proposals in progress, projects, programmes usually open now | `dashboard.funding.tsx` |
| My projects | Project facts written once; fill from a document (PDF, pptx, docx) | `dashboard.projects.tsx`, `src/lib/grant-project*.ts` |
| Find Grants | Grants.gov + EU Funding & Tenders + 24 hand-picked programmes, AI fit ranking | `dashboard.grants.tsx`, `src/lib/grant*.ts` |
| Proposals | Read a call → draft answers from the project → revise, reviewer check, Word export | `dashboard.proposals.tsx`, `src/lib/proposal*.ts` |
| Grant Assistant | Separate extension: fills grant forms from a proposal; never submits / signs | `extension-grants/`, `dashboard.grant-assistant.tsx`, `src/routes/api.extension.grant-draft.ts` |
| Legal | Privacy Policy, Terms of Use | `src/routes/privacy.tsx`, `src/routes/terms.tsx` |

Job sources (all free except Google Jobs via SerpAPI): UN Careers RSS, ReliefWeb RSS, Greenhouse/Ashby
company boards, Jobicy, SerpAPI Google Jobs. Daily alerts use free sources only unless set to "General".

## Stack
TypeScript · React 19 · TanStack Start/Router (pinned 1.168.x, Vite 7) · Nitro server functions and API
routes · Supabase (Postgres, Auth, RLS; EU/Ireland) · Vercel (hosting + daily cron) · AI: Gemini → Groq →
OpenRouter (`src/lib/ai.router.ts`) · Telegram Bot API · Chrome/Brave MV3 extension (esbuild).

## Run, build, deploy
```bash
npm ci
npx vite dev            # local dev (needs the env vars below)
npx vite build          # production build
npx tsc --noEmit        # 3 known pre-existing type errors
npm run build:extension # → extension/dist (load unpacked in brave://extensions)
npm run build:grant-extension # → extension-grants/dist
```
Deploy: merge to `main` → Vercel production. Every branch gets a Vercel preview (previews are
access-protected: Telegram webhooks and cron only work on production).

## Environment variables (Vercel; never commit values)
| Name | Used for |
|---|---|
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Database / auth (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | Background work (Telegram webhook, daily cron, linking) |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` | AI features |
| `SerpAPI` (or `SERPAPI_KEY`) | Google Jobs search |
| `TELEGRAM_BOT_TOKEN` | Telegram bot (webhook secret is derived from it) |
| `CRON_SECRET` | Vercel Cron → `/api/cron/daily-alerts` |
| `CREDENTIALS_KEY` | AES-256-GCM key for saved portal logins (rotating it invalidates saved logins) |

## Documentation
- `CLAUDE.md`: rules and quick facts for AI coding sessions
- `PROGRESS.md`: full history of what was changed, verified, and still unknown
- `docs/ROADMAP.md`: plan, status and open items
- `docs/prd/01`–`05`: feature plans (job discovery, assisted apply, grant finder, proposals + Grant Assistant,
  Jobs | Funding sections); `docs/research/`: funder and grant-application research
- `docs/forms/oracle-recruiting-undp.md`: UNDP application form map
- `extension/README.md`, `extension-grants/README.md`: install and use the two browser extensions
