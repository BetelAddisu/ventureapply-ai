# PRD 01 — Job discovery ("looking up jobs")

Status: **Done** — approved 2026-11-28, built in M1–M3, merged (#34–#36).
Next: PRD 02 — Assisted apply (approved; extension v0.1–v0.6 built, see docs/prd/02-assisted-apply.md).

## Problem (Verified from code, logs and DB)
1. **Three overlapping places.** "Scan Jobs for Me" and "Find My Matches" appear on both
   *Job Tracker* (`dashboard.jobs.tsx`) and *Agent Command* (`dashboard.agent.tsx`).
   Agent Command has no auto-apply; it duplicates Job Tracker.
2. **"Find My Matches" is not a resume search.** `matchJobsToCV` (`match.functions.ts:130`)
   AI-scores the newest 100 rows of the shared `scraped_jobs` table — everyone's searches,
   mostly Jobicy. It never searches for new jobs.
3. **Resume-based search loses SerpAPI.** The CV query is title + 2 keywords
   (e.g. "Software Engineer Web Development SEO"). Logs 2026-11-28 14:40: SerpAPI
   timed out at 15 s → only 8 Jobicy jobs.
4. **Jobicy** is remote-only, small, and matches tags loosely.

## Goal
One clear flow for finding jobs, and one for "jobs that fit my resume", both using good sources.

## Proposed structure (decision for Betel)
| Page | What it does |
|---|---|
| **Find Jobs** (`/dashboard/jobs`) | Search box (keyword + remote/hybrid/on-site). Results list. Tab "My searches". |
| **For You** (new, `/dashboard/matches`) | Pick a CV → app searches using the CV's job title → AI scores *those* results → ranked list with fit score + reasons. |
| **Agent Command** | Hidden from the menu now. Becomes the Auto-Apply page in PRD 02. |
| Shared "Discover" feed | Removed (shows other users' jobs; source of irrelevant results). |

## Milestones
- **M1 — Search quality (backend, no UI change).**
  CV query = job title only (+1 keyword if few results). SerpAPI timeout 15 s → 25 s.
  Matching scores the user's own search results, not the shared table.
  *Accept:* resume search returns SerpAPI jobs; logs show no timeout for a normal query.
- **M2 — Page restructure** as in the table above.
  *Accept:* each action exists in exactly one place; Agent Command hidden; old links redirect.
- **M3 — Replace Jobicy.** Candidate sources (to confirm with live tests, not assumed):
  - **Adzuna API** — large job database, free key, keyword + location; ~20 countries.
  - **Remotive** or **Himalayas** — curated remote boards with free public APIs.
  - **Greenhouse / Lever / Ashby** public boards — employers' own postings; also what PRD 02
    can apply to.
  *Accept:* Jobicy removed or optional; results from the new source appear and are relevant.

## Files likely involved
`src/lib/jobs.functions.ts`, `src/lib/match.functions.ts`, `src/lib/cv-extract.functions.ts`,
`src/routes/_authenticated/dashboard.jobs.tsx`, `dashboard.agent.tsx`, new `dashboard.matches.tsx`,
`src/components/app-sidebar.tsx`.

## Out of scope
Auto-apply (PRD 02), CV builder/tailor, pricing/trial, Telegram/email alerts.

## Process (lighter architecture from the brief)
One agent per milestone, one branch each. Gate 1: build + type check (no new errors).
Gate 2: test on Vercel preview. Gate 3: one fresh-context review per milestone.
Max 3 fix rounds, then ask Betel. Betel approves before each merge to `main`.

## Open questions for Betel
1. Approve the page structure above (especially removing the shared feed)?
2. Where are you job-hunting (country / remote)? Decides M3's source.
