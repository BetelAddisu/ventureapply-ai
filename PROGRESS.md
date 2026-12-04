# PROGRESS — ventureapply-ai

## Phase 0: Understand (2026-11-28) — read-only, no code changed

Commit read: `794660d` (main, 2026-06-22, "Merge pull request #31 … architecture-refactor").

Tags: **Verified** = seen in code or by running it. **To verify** = needs the live
database, API keys, or Betel.

### Stack (Verified)
- TypeScript, React 19, TanStack Start/Router, Vite 7, Nitro server functions, Tailwind/shadcn UI.
- Database and auth: Supabase (project id `kbnyuzkaqojydujotars`).
- AI: Gemini (primary), Groq, OpenRouter (`src/lib/ai.router.ts`).
- Job sources: SerpAPI Google Jobs (needs `SERPAPI_KEY`) + Jobicy public API (no key).
- Hosting: `vercel.json` exists → likely Vercel. A comment in `config.server.ts` mentions
  Cloudflare Workers; there are also Lovable error-reporting files. **To verify** where it actually runs.
- Env vars read: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
  `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SERPAPI_KEY`, `GEMINI_API_KEY`,
  `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `TELEGRAM_BOT_TOKEN`, `DATABASE_URL`, `STRIPE_SECRET_KEY`.

### Run / checks (Verified)
- Install: `npm ci` works. (`bun install` failed here only because of a sandbox proxy block.)
- Build: `npx vite build` **passes**. Many deprecation warnings (`inputValidator` → `validator`).
- Type check: `npx tsc --noEmit` → **19 errors** (two in `jobs.functions.ts` lines 535, 548).
- Lint: `npx eslint .` → **1663 problems**, ~1585 auto-fixable (mostly formatting).
- No test suite exists.
- Could not run the app end to end: no Supabase / AI / SerpAPI keys in this session,
  and Jobicy is blocked by this sandbox's network (proxy 403 — not an app bug).

### Finding 1 — Auto-apply is a simulation, not a broken feature (Verified)
- `autoApply` (`src/lib/jobs.functions.ts:382`) and `runAgentSequence`
  (`src/lib/agent.functions.ts:80`) never contact any job site. They wait 1.5–2 s,
  then write a row to `job_applications` with status `applied` and tell the user
  "Application submitted successfully".
- Only Greenhouse / Lever URLs get "applied"; everything else is "queued".
  Nothing processes the queue.
- The note field even says "MVP simulation".
- **Consequence:** users are told applications were sent when nothing was sent.
  This needs fixing regardless of anything else (honest status text at minimum).
- Building real auto-apply is new work (browser automation or ATS APIs),
  not a bug fix. Needs Betel's decision (see brief §11).

### Finding 2 — Job search likely fails at the database save (code evidence; **To verify** on live DB)
`fetchJobs` saves with `upsert(rows, { onConflict: "url" })` and writes columns
`search_query` and `searched_by_user_id`. The jobs page then shows only rows where
`searched_by_user_id = current user`. In the repo's migrations:
1. **No UNIQUE constraint on `scraped_jobs.url`.** Postgres rejects `ON CONFLICT (url)`
   without one ("no unique or exclusion constraint matching the ON CONFLICT
   specification") → every search would end with "Fetched N jobs but failed to save".
2. **No migration adds `search_query` or `searched_by_user_id`.** If the live table
   lacks them, the save fails ("column … does not exist").
3. **No UPDATE policy on `scraped_jobs`** (only SELECT and INSERT). The follow-up
   `.update(... searched_by_user_id ...)` is silently ignored by RLS → jobs found
   earlier by another user never appear in this user's feed.
4. Two migration sets disagree (`supabase/migrations/` vs `migrations/001_complete_schema.sql`).
   Unknown which one the live DB matches.

5. `src/integrations/supabase/types.ts` lists `search_query` and `searched_by_user_id`,
   but after `url`, out of the generator's alphabetical order → probably hand-added, not
   proof the live DB has them. Types cannot show constraints or RLS. (Verified)

Any of 1–3 matches "searching for jobs does not work". Confirming needs either the
live table definition from Supabase or the exact message the app shows after a search.

### Update 2026-11-28 — Betel's report changes Finding 2
Betel: search **does** return jobs, but only from Jobicy, and they are **not relevant**.
So saving works on the live DB; the constraint/column worry above is lower priority.
Likely causes (from code; **To verify** on the live app):
- **SerpAPI contributes nothing** → most likely `SERPAPI_KEY` is not set where the app is
  hosted, or the call errors. Both cases return `[]` silently (`jobs.functions.ts:23`, `:44`).
- **Jobicy is remote-only with a small catalog**, and the whole phrase is sent as one `tag=`
  → loose or unrelated matches.
- `listScrapedJobs` (`dashboard.jobs.tsx:52`) shows the latest 50 jobs from **all users**,
  with no relevance filter. Unrelated jobs may come from other people's searches.
- AI CV-match scoring exists (`match.functions.ts`) but is a separate step, not used to rank
  search results.

### Evidence: live `scraped_jobs` export from Betel (96 rows) — Verified
- Sources: **jobicy 91, linkedin 3, indeed 2, serpapi 0.** SerpAPI has never saved a job,
  although Betel says `SERPAPI_KEY` is set.
- The 5 "linkedin/indeed" rows (Stripe, Vercel, Linear, Supabase, Anthropic) are **fake seed
  data** from `migrations/001_complete_schema.sql:171`, with generic careers-page URLs.
- Newest row: 2026-08-03. Nothing has been saved since then.
- Irrelevance is visible: query "data engineer" returned "Area Schedule Lead – Data Center
  Design" (Meta); "backend" returned "APAC Partner Development Manager" (Supabase).
  Most results are Senior/Staff/Director level.
- 36 rows have no `searched_by_user_id`. Consistent with the missing UPDATE policy
  (Finding 2.3), so those rows never show in anyone's "my jobs" feed.

Why SerpAPI gives nothing (candidates, code-based; **To verify**):
1. Key not visible to the running server (set locally or in Supabase, but not in the hosting
   env, or no redeploy after setting it). `searchSerpApiJobs` returns `[]` with no message.
2. SerpAPI answers with an `error` field (bad key, quota used up, unsupported param). The code
   never reads `json.error`, so this fails silently too.
3. With "remote" chosen, results are kept only if location contains "remote". Google Jobs often
   labels remote jobs "Anywhere" → everything filtered out. "hybrid" will almost always be empty.
Fastest check: SerpAPI dashboard → Searches. No searches listed → cause 1. Searches with
errors → cause 2 (the message says which).

### Smaller observations (Verified, lower priority)
- Jobicy is called with the full multi-word query as `tag=`; it may return few/no results
  for phrases. **To verify** once network allows.
- If `SERPAPI_KEY` is missing, SerpAPI silently returns `[]` (no warning to the user).
- `listApplications` / `listAgentLogs` don't filter by user in code; they rely on RLS.
  **To verify** RLS on those tables.

### Open questions for Betel
1. What exactly do you see after clicking search? (exact message / screenshot)
2. Can you share the `scraped_jobs` table definition from the Supabase dashboard
   (Table editor → scraped_jobs → columns + indexes), or let me run a read-only query?
3. Where is the live app hosted (Vercel / Lovable / Cloudflare)?
4. Auto-apply: build real submission, or prepare-and-approve? Meanwhile, OK to change
   the misleading "submitted successfully" text?

### Next step (proposed, needs approval)
Phase 1a: confirm Finding 2 against the live database, then write a short PRD for the
job-search fix. No code changes until approved.

## Phase 1 — Job search (2026-11-28)

### Root cause (Verified via Vercel + Supabase, read-only)
- Live DB is fine: `scraped_jobs` has a UNIQUE index on `url`, the `search_query` /
  `searched_by_user_id` columns, and an UPDATE policy. (Repo migrations don't create these —
  the live DB was changed by hand. Schema drift, to document.)
- **Vercel env var is named `SerpAPI`; the code reads `SERPAPI_KEY`.** So SerpAPI was never
  called and only Jobicy results appeared. Explains "only Jobicy, not relevant".
- Production = commit `794660d` (main), deployed 2026-06-22. Vercel Hobby keeps runtime logs
  1 hour only, so past errors can't be read.

### Fix on branch `fix/serpapi-search` (not deployed)
`src/lib/jobs.functions.ts`:
- Log a warning when `SERPAPI_KEY` is missing; log SerpAPI's `error` field instead of
  failing silently.
- Remote filter also accepts "Anywhere" / "work from home" / `work_from_home` flag.
  Hybrid looks in the description too (was: location only → nearly always empty).
- Removed `num=20` (could not confirm it's supported; serpapi.com blocked from this sandbox).
- Skip Jobicy (remote-only) for on-site / hybrid searches.
Checks: build passes; no new type errors (pre-existing ones in this file unchanged).
Not verified live yet — needs the env var renamed + a deploy.

### Needed from Betel
- Vercel refuses to rename Sensitive vars, so code now reads `SERPAPI_KEY ?? SerpAPI`. Optional cleanup later: recreate the var as `SERPAPI_KEY`.

### Deploy blocker found (Verified, 2026-11-28)
Vercel refuses to build `@tanstack/react-start@1.167.50` (XSS, CVE-2026-102989; needs ≥1.168.60).
This blocks **every** deploy, including from `main`. Upgraded and pinned exactly:
`@tanstack/react-start 1.168.61`, `@tanstack/react-router 1.170.42`,
`@tanstack/router-plugin 1.168.43` (latest 1.169+ needs Vite 8 — not taken).
`package-lock.json` and `bun.lock` both updated; `routeTree.gen.ts` regenerated by the build.
Local build passes; type-error list identical before/after.

### Preview test by Betel (2026-11-28 14:40, Vercel preview of PR #33) — Verified
- Keyword search "software engineer": **SerpAPI 10 + Jobicy 20** saved. Fix works.
- Resume search: query "Software Engineer Web Development SEO" → SerpAPI **timed out (15 s)** →
  only 8 Jobicy jobs.
- "Find My Matches" scores the newest 100 rows of the shared table (mostly Jobicy); it never
  searches. Agent Command page duplicates Job Tracker's Scan + Match.
→ Written up as `docs/prd/01-job-discovery.md` (awaiting approval). Added `CLAUDE.md`.

## M1 — Search quality (2026-11-28) — branch `feature/m1-search-quality`
Betel approved PRD 01 layout, incl. removing the shared feed. Her reason for the feed
(avoid repeat lookups) is now met by a **server-side 24 h cache** instead.
Changes:
- `jobs.functions.ts`: country filter (→ SerpAPI `location`); CV search uses job title only;
  SerpAPI timeout 15 s → 25 s; cache: same query+location type+country within 24 h reuses
  saved rows (≥5) and makes no API call.
- `match.functions.ts`: "Find My Matches" scores only the user's own search results.
- `dashboard.jobs.tsx`: country picker (18 countries + "Any").
- DB: added nullable `scraped_jobs.search_key` + index (migration file + applied to live DB;
  additive, old code unaffected).
Checks: build passes; type errors unchanged (9 pre-existing).
Known limitation: `searched_by_user_id` holds one user, so a shared/cached job moves to the
latest searcher's "My searches". Fix later with a user↔job link table.
To verify on preview: country search returns local jobs; resume search returns SerpAPI jobs;
repeat search logs "Cache hit".

### M1 review (fresh-context agent, 1 round) → fixed
1. Cache + single-owner `searched_by_user_id` let user B "take" user A's jobs; new match filter
   made A's matches vanish. **Fix:** new table `user_scraped_jobs(user_id, job_id, search_query)`,
   RLS own-rows only, backfilled (98 links = 98 owned rows). "My searches", search history and
   Find My Matches now read it. Old column kept but no longer reassigned.
2. Cache path ignored update errors. **Fix:** on link failure, fall through to a fresh fetch.
3. Jobicy has no country filter but was cached under country keys. **Fix:** skip Jobicy when a
   country is chosen.
4. Cache key now collapses repeated spaces.
Checks: build passes; same 9 pre-existing type errors; Supabase security advisor: no new issues
(only existing "leaked password protection disabled" — Auth setting, Betel's call).

## Planning (2026-11-28)
Betel asked for one full plan before more code. Written as `docs/ROADMAP.md` (awaiting approval).
Country finding: remote + "United States" returned only "Anywhere" jobs (DB rows). Branch audit done.

## M2 — Structure + design (2026-11-28) — branch `feature/m2-structure-design`
Roadmap approved. Betel: restructure, don't remove; keep fit % and CV suggestions.
Verified findings:
- `job_applications.status` CHECK allows only queued/processing/submitted/failed. The old
  auto-apply wrote `applied` → insert failed for every "supported" job (all 4 rows "queued").
- Jobs-page notification toggles wrote `profiles.notification_preference`, which nothing reads;
  the sender reads `notify_*` from Settings. So removing them from the jobs page loses nothing.
- No page listed applications before.
Changes:
- **Find Jobs** (`dashboard.jobs.tsx`): one bar (keyword · country · work type), results grouped
  by search, Save to Applications, Add by link.
- **Jobs for my CV** (new `dashboard.matches.tsx`): pick CV → search with that CV's title →
  AI score → fit % + expandable "What to add to your CV" + Save.
- **Applications** (`dashboard.agent.tsx`, same URL): Saved / Applied / Not moving forward,
  counts, Mark applied, "Assisted apply is coming" notice.
- Sidebar + dashboard cards renamed in flow order. Shared code: `lib/job-lists.functions.ts`,
  `components/jobs/shared.tsx`. `extractSearchProfileFromCV` accepts a `cv_id`.
- Remote + country: keeps jobs naming the country or worldwide; hint text explains it.
- **Theme:** neutral slate + one blue accent, Inter font; glass/glow/gradient utilities made solid;
  hard-coded gradients/neon colours replaced in 9 files.
Checks: build passes; type errors 9 → 8 (none new).
Branch clean-up: GitHub refuses tag creation/branch deletion from this session (403). Not deleted;
commands handed to Betel.
### M2 review (fresh-context agent, 1 round) → fixed
1. CV picker mostly ignored (matching skipped jobs scored by any CV; list showed all CVs).
   DB has UNIQUE(user_id, job_id) on job_matches, so: score jobs not yet scored for *this* CV,
   upsert (replaces the older CV's score), list filtered by selected CV (query key per CV).
2. "Add by link" jobs never showed: now linked to the user in `user_scraped_jobs`.
3. Duplicate saves: `.limit(1)` on the existence check + Save disabled while saving.
4. Unscored matches sorted first: `nullsFirst: false`.
Checks: build passes; type errors unchanged (8).

## M3 — Free job sources (2026-11-28) — branch `feature/m3-free-sources`
Betel: no paid APIs before the grant; ReliefWeb appname needs an org email. Extension approved.
Sandbox network extended (new personal environment `ventureapply-ai`) to test sources.
Verified live (Node, through proxy):
- UN Careers RSS: 444 jobs; "officer" → 25, "officer"+Kenya → 6 (Nairobi). Needs a User-Agent.
- ReliefWeb RSS: "data analyst"+Kenya → 4. **Bot protection** answers 406 "Blocked due to bot
  activity" intermittently → best-effort, one retry, other sources still return.
- Greenhouse (19 boards) + Ashby (4): "engineer" → 40; "engineer"+Nigeria → 6 (Moniepoint Lagos,
  Canonical worldwide). ~0.5 MB per Greenhouse board → 8 s timeout each, parallel.
- Not usable: The Muse (403), Lever (per-company, none on list), Himalayas (rate limit w/o key).
Changes: `src/lib/job-sources.ts` (new); `fetchJobs` gathers UN → ReliefWeb → Google → companies →
Jobicy, dedupes, logs per-source counts; `source` filter (all / intl / companies / general) in
UI and cache key; readable "via …" labels.
Checks: build passes; type errors unchanged (8).
### M3 review (fresh-context agent, 1 round) → fixed
1+2. Country filter was a literal substring → "United States" dropped "San Francisco, CA",
   "United Kingdom" dropped "London"; UN station regex was case-sensitive. **Fix:**
   `locationInCountry()` with names, abbreviations, main cities, US state codes; used by all sources.
   Live check: UN "officer"+US → 25 (New York); boards "engineer"+US → 40; 1.9 s.
3. Worst-case time ~65 s. **Fix:** UN 9 s, ReliefWeb 7 s, retry ≤5 s, SerpAPI 18 s, CV fallback
   second pass only if <12 s used.
4. Dedupe merged same-title jobs in different cities. **Fix:** key = URL, else title|company|location.
Minor: default query "software engineer developer" → "software engineer".

## Merge (2026-11-28)
Betel tested #36 (both checks passed) and asked to merge. Merged #33 → #34 → #35 → #36 into
`main` (retargeted each to main first). Production deploy of `2ce55e5` triggered.

## M4 — CV templates (2026-11-28) — branch `feature/m4-cv-templates`
Verified defects in the old export (code): PDF = html2canvas **screenshot** (text unreadable by
ATS), fixed 1123 px height (**page 2+ cut off**), separate hand-written HTML per template (PDF ≠
preview; projects/links missing). Same code copied in Resume Vault.
Changes:
- `cv-templates/print.ts`: export = copy the preview + app CSS into a hidden iframe → browser
  "Save as PDF" (A4, real text, multi-page, identical to preview). Used by CV Builder + Vault.
  ~200 lines of old HTML builders deleted.
- Old `@media print` block in `styles.css` removed: it hid everything except `#cv-preview` and
  made the new export print **blank** (caught by the render test below).
- 4 new templates (`NewThemes.tsx`): ATS Classic, Modern two-column, Europass-style,
  International organisation. Shared `TEMPLATES` list with hints for both pickers.
- CV Builder: optional Location, Links, Languages fields (old CVs unaffected).
Test (scratch harness: server-render each template with a 6-job CV + built CSS → Chromium
screenshot + PDF): 7/7 render; PDFs have embedded fonts and selectable text; 1–3 pages.
Preview image: `docs/templates-preview.png`. Old 3 templates don't show languages/location yet.
Checks: build passes; type errors unchanged (8). Fresh-context review skipped for M4 (token
budget); replaced by the render/PDF test above.

## M4 merged (2026-11-28)
Betel tested #37 on the preview (Amharic language, Save as PDF): passed. Merged → `b4d6c75`.

## M5 — Assisted apply: plan
`docs/prd/02-assisted-apply.md` drafted (browser extension, applicant profile, ask-and-remember,
never auto-submit). Awaiting Betel's approval incl. two new tables.

### PRD 02 amended (Betel, 2026-11-28)
Store portal passwords (browser + encrypted DB), batch apply in the extension, Submit = user's
choice (opt-in "Submit for me"), skip CAPTCHAs, never guess sensitive questions, richer CV +
résumé builder, no daily limit for the demo, UN Careers first then Greenhouse/Lever/Ashby/Workday.

## M5a-1 — Applicant profile + saved answers — branch `feature/m5-assisted-apply`
- DB (applied to live, additive): `applicant_profiles(user_id PK, fields jsonb)`,
  `saved_answers(user_id, question_key UNIQUE per user, question_text, answer)`; RLS own rows.
- `src/lib/applicant-fields.ts`: field definitions (personal, contact, work eligibility, UN,
  voluntary; `sensitive` flag = never guessed) + `questionKey()` — shared with the extension later.
- `src/lib/applicant.functions.ts`: get/save profile, list/save/delete answers.
- New page `/dashboard/applicant` (sidebar "Applicant profile"): sections, languages table
  (read/write/speak/understand), saved answers editor, sticky Save bar.
- types.ts: added `search_history` (verified against live columns) → type errors 8 → 3.
Checks: build passes.

## M5a-2 — Sign-up wizard, CV sections, sidebar (2026-11-28) — same branch / PR #38
Betel: #38 test passed. Asked: (1) sign-up form that fills profile + first CV (copy once, then
independent; name required, rest skippable), (2) more optional CV components like other builders,
(3) sidebar in a correct flow; tiers are names only, everything free → hide labels, "free during beta".
Changes:
- **Onboarding** rewritten: About you → Experience (Upload CV → parse, or manual) → Languages &
  skills → Job preferences. Finish = `completeOnboarding`: profiles update + merge into
  `applicant_profiles` + **first CV** created (only if the user has none) → opens CV Builder.
  Old "Your plan" pricing step removed (everything free in beta). `src/lib/cv-file-text.ts` shared.
- **CV Builder "More sections" tab**: + Add section (Certifications & licences, Courses & trainings,
  Volunteering, Projects, Awards & honours, Publications, Conferences & presentations, Memberships,
  Interests, References, Custom), entries add/remove/move. Source: common builders (Europass, Zety,
  Novoresume, Kickresume, Resume.io) from knowledge, not a fresh web scan. Rendered by all 7 templates.
- **Sidebar**: groups Get started (Dashboard, Applicant profile, CV Builder, AI Tailor, Resume Vault)
  → Find work (Find Jobs, Jobs for my CV) → Apply (Applications); no tier badges; "All features free
  during beta" replaces the trial/upgrade badge (sidebar + dashboard). Tier kept in code.
Test: render harness with 3 extra sections → all 7 PDFs contain them (2–3 pages).
Checks: build passes; type errors 3 (unchanged).
Not verified: the sign-up flow end to end (needs a new account on the preview).

## M5b — Extension v0.1 (2026-11-28) — branch `feature/m5b-extension`
Inspira (UN Careers) under maintenance → Betel: start with UNDP. Uploaded UNDP application page 1.
- **Finding:** UNDP uses **Oracle Recruiting Cloud** (estm.fa.em2.oraclecloud.com, CandidateExperience)
  → reusable adapter. Map in `docs/forms/oracle-recruiting-undp.md`.
- Profile fields added: middle name, title, marital status (sensitive), address line 2, region.
- `extension/` (MV3): popup (sign in with VentureApply account via public key + RLS; Fill this page;
  Needs-you answers saved to `saved_answers`; "I submitted" → job_applications status submitted),
  content script (label-based matcher, Oracle pill Yes/No buttons, never submits/ticks/signs).
  Build: `npm run build:extension` → `extension/dist`. README with Brave install steps.
- **Test on Betel's saved UNDP page (offline, Playwright):** 21 fields filled (name, title, middle,
  phone, DOB, country, address, UN index "N/A", years, education, memberships, publications,
  nationality, summary); saved answer "No" applied to the disciplinary Yes/No pill.
  Test caught and fixed: **conflict-of-interest questions were being filled with memberships**
  (label contained "membership") → legal questions now only from the applicant's saved answer
  to that exact question; phone went into country-code picker; whitespace summary skipped.
- Not verified: popup in a real browser (headless extension loading failed 3 times → stopped);
  Oracle comboboxes accepting typed values (flagged "Check"); live (non-saved) Oracle page.

### M5b round 2 — Betel's live UNDP test → fixes A, B, D (2026-11-28)
Betel (live UNDP, Brave): sign-in and fill work, but **5 of 45** filled. Phone: full "+251…" typed
into the number box while the code picker stayed "+263" → "Enter a valid number". Country stayed
"Zimbabwe" (job country) while City = Addis Ababa. Her profile had only 8 fields.
- **A. Inference (no AI)** `extension/src/infer.ts`: country from city / "City, Country" / phone
  code; phone split into code + local number; years of experience from CV periods (overlaps
  merged); highest education from CV degrees; names/contact from CV; city↔country conflict check.
- **B. Dropdowns**: `pickOption()` opens ARIA/Oracle comboboxes, types, clicks the best option,
  confirms; preselected country that disagrees with the profile is replaced; phone code picker
  gets "+251", number box gets the local number. Fill is now async.
- **D. Missing from your profile**: report lists the profile fields a form needed but the profile
  lacked; popup lets the user add them and saves to `applicant_profiles`; plus "Worked out for
  you" notes and "Check your details" conflicts.
Tests: mock UNDP-style form (code +263, country Zimbabwe preselected) → Ethiopia (+251), 941147708,
Ethiopia, Bachelor's Degree picked. Saved UNDP page (static, dropdowns can't open) → 5 filled +
exact "Check: choose …" items + correct missing list.
Not verified: Oracle's live dropdown markup (needs Betel's live test). Next: C (AI suggestions).
- **C. AI suggestions**: new API route `POST /api/extension/suggest` (src/routes/api.extension.suggest.ts):
  Bearer = extension's Supabase token (verified with Supabase), reads the user's latest CV, drops
  legal/sensitive questions server-side too, ONE AI call (existing Gemini→Groq→OpenRouter) → JSON
  [{answer, reason}]; "Not sure" when the CV doesn't show it. Popup: "Suggest answers with AI" fills
  the answer boxes with reasons; user reviews and saves; nothing filled silently. Manifest v0.2.0
  adds host permission for ventureapply-ai.vercel.app.
  Local check of the built server: OPTIONS 204 + CORS; no token → 401; bad token → 401.
  Needs merge to production before the AI button works (extension calls the live URL).

## #40 merged (2026-11-28) — extension v0.2 (Betel: fills page + missing list, "much better")

## Telegram daily alerts (2026-11-28) — branch `feature/telegram-alerts`
Betel: daily job search → Telegram; user starts the bot (bots can't message first); email later
(needs domain); WhatsApp after grant. She added `SUPABASE_SERVICE_ROLE_KEY` to Vercel.
Found: email + WhatsApp senders were placeholders that returned "sent" (now return false);
Telegram webhook handler existed but nothing called it; daily scan was a stub; Settings asked users to
find their chat ID via @userinfobot; **Settings save wrote non-existent columns (phone, title, summary,
location) → every save failed** (fixed: only real columns; Telegram fields no longer overwritten).
Changes:
- DB (applied): profiles.telegram_link_code/_created_at; `job_alerts` (≤3 per user); `alert_sent_jobs`
  (no repeats). RLS own rows.
- `lib/telegram.server.ts` (send, getMe, webhook secret derived from bot token, ensureWebhook → always
  production URL, service client). `lib/alerts.functions.ts` (status, one-time link, disconnect, alerts CRUD).
- `POST /api/telegram/webhook`: `/start <code>` links (code valid 24 h), `/alerts`, `/stop`, `/resume`.
- `GET /api/cron/daily-alerts` + vercel.json cron `0 5 * * *` (08:00 EAT): per alert search all chosen
  sources (`searchAllSources`, extracted from fetchJobs), send top 5 new jobs, remember them; 50 s budget.
  `CRON_SECRET` created in Vercel (sensitive) by Claude.
- UI: `TelegramConnect` (Settings, sign-up step 4, Find Jobs alerts panel; polls until connected);
  Find Jobs "Daily alert" button + alerts list; Email/WhatsApp shown as coming soon.
Checks: build passes; type errors 3 (unchanged; types.ts gained alert tables + real profile columns).
Local: webhook without/wrong secret → 403; cron without secret → 401; without service key → clear error.
Not verified: linking + sending end to end (needs production: previews are access-protected and Vercel
Cron runs on production only).

### Telegram round 2 (2026-11-29)
Betel: bot token was abused by someone → she revoked it and set a new one in Vercel (also rotated Groq).
Preview test: "Start did nothing" — expected: webhook only reaches production (previews protected) and
#41 isn't merged; the new bot also has no webhook yet (set automatically on first Connect in prod).
Preview error "SUPABASE_SERVICE_ROLE_KEY not set": key was Production-only at build time → empty commit
redeployed the preview.
Changes (Betel's request: new users should get jobs immediately, not at 8:00):
- `lib/alerts.server.ts`: shared `runAlert` / `runAlertsForUser` (cron now uses it).
- Webhook: after "Connected", creates a first alert from target_title if none, then sends today's jobs.
  Telegram retries handled (already-linked chat → no "expired" message).
- `createAlert`: if Telegram connected, sends today's jobs immediately (toast shows how many).
- Sign-up (`completeOnboarding`): creates the first alert from the target job title + preferred country/work type.
- Connect button text: "You'll get a confirmation and your first jobs within a minute".
Checks: build passes; type errors unchanged (3).

## #41 merged (2026-11-29) — Telegram alerts live. Betel: "it worked amazing".

## Extension v0.3 (2026-11-29) — branch `feature/extension-v03`
Betel's questions: (1) is the job saved as in progress? → no, only on "I submitted"; (2) is extension
input saved to the account? → yes for popup answers (profile + saved answers), not for what's typed on
the site; (3) reused next time? → yes, exact wording only; (4) popup closes when clicking away.
Changes:
- **Side panel** instead of popup (manifest `side_panel`, `sidePanel` permission, background worker:
  icon click opens panel). Per-tab last result in `chrome.storage.session`, restored on reopen/tab switch.
- **Auto-fill next steps** (toggle, default on): content script watches URL/field changes after the first
  fill and fills each new step, reporting to the panel. No new host permissions.
- **In progress**: first fill → job_applications `processing` (UNDP step URLs collapse to the job URL);
  "I submitted" → `submitted` on the same row.
- **Save what I typed**: reads the page (profile fields, phone code + number → +251…, DOB parts, typed
  answers, chosen Yes/No) → profile + saved answers.
- **Looser answer matching**: exact wording, else key-word similarity ≥ 0.75 (Jaccard). **Declarations
  exact-match only.**
Tests (mock forms + saved UNDP page): reworded question matched ("No"); step 2 auto-filled City/Address/
Postal code and reported; collect returned phone +251941147708 + answer; legal questions never auto-filled;
exact saved disciplinary answer still applied.
Not verified: side panel in a real browser; UNDP's real multi-step navigation.

### Extension v0.3.1 (2026-11-29) — Betel's test of v0.3
Betel: filling worked, but after leaving and reopening the panel it showed "Fill this page" again
instead of continuing; wants saving what she types to be opt-in automatic (manual button stays).
- Progress stored per **job URL** in `chrome.storage.local` (was per tab in session storage). Reopening
  on a started job renders the last result, says "Resuming your application…" and re-fills what's still
  empty (no AI). Button reads "Fill again".
- **Opt-in autosave** (checkbox, default off): content script debounces change/focus-out/Yes-No clicks →
  background worker saves via shared `saveCollected` (works with the panel closed; worker re-checks opt-in).
- `extension/src/sb.ts`: shared Supabase client, `jobUrl`, `saveCollected` (panel + background).
Tests: autosave on → 1 save message with typed first name; off → none. Earlier tests still pass.
Not verified: Brave side-panel behaviour (why it closed); real UNDP multi-step.

### Extension v0.4 (2026-11-29) — Betel's test of v0.3.1
- Error "Cannot access contents of the page… must request permission": activeTab only lasts for the icon
  click; resume / next-step fills had no grant. **Fix:** `optional_host_permissions` (https/http) requested
  once ("Allow VentureApply on job sites" in setup, or on the first Fill click — inside the user gesture).
  Resume without access asks the user to click Fill again. Missing tab URL (no access) → nothing restored.
- Panel persisted on every tab, no close button. **Fix:** panel opened per tab (`sidePanel.setOptions({tabId})`
  on icon click, global panel disabled) unless "all tabs" chosen; ✕ button (`window.close()`).
- **First-time setup** after sign-in (asked once): allow on job sites, auto-fill next pages, auto-save typing,
  panel scope. Saved locally + in `applicant_profiles.fields` (ext_* keys) → reinstall/new computer skips it.
  "Settings" link reopens it.
Tests: content tests still pass. Not verified in a real browser (Brave side panel + permission prompt).

### Extension v0.5 (2026-11-29) — back to the toolbar popup
Betel (Brave): side panel ignored "this tab only", "Allow on job sites" did nothing, Save and start → Fill
filled nothing. The popup version had worked "marvelously" → reverted to `default_popup` and dropped
side panel + optional host permissions (popup click grants activeTab, like v0.2). Kept: per-job progress
+ auto-resume on reopen, auto-fill of next steps (runs in the page), opt-in autosave (background),
In progress tracking, Save what I typed, fuzzy answer matching, setup (2 choices) saved to account.
Pinning: puzzle icon → pin. Not verified in a real browser (headless extension loading not available).

## #42 merged (2026-11-29) — extension v0.5 (Betel: resumed, filled each page). Extension testing paused
until Inspira maintenance ends; Betel asked to build saved logins + batch apply + smaller items anyway.

## Saved logins, batch apply, smaller items (2026-11-29) — branch `feature/logins-batch`
- **Alerts use free sources**: new JobSource "free" (all but Google/SerpAPI); daily alerts map "all" → "free";
  only alerts set to "General job boards" use Google. Find Jobs searches unchanged.
- **Saved logins**: table `portal_credentials` (applied; RLS own rows); AES-256-GCM in
  `lib/credentials.server.ts`, key `CREDENTIALS_KEY` created in Vercel by Claude (sensitive; rotating it
  invalidates saved logins). `GET/POST /api/extension/logins` (Bearer = extension token). Applicant profile →
  Saved logins (host + username only, delete). Extension: login-page detection, "Save this login",
  "Sign me in" (fills + clicks Sign in), CAPTCHA detection.
- **Batch apply** (`extension/src/batch.ts`, background): Saved jobs (status queued, ≤10) → background tab →
  sign in with saved login if asked → fill (auto next steps) → In progress; CAPTCHA / no login → "Needs you";
  never submits; badge progress; popup shows live status + "Open tab". Manifest v0.6.0 adds install-time
  host permissions (https/http) — runtime prompts failed in Brave.
Tests: encryption round trip (no plain text, random IV, tamper detected); login detect/fill/submit/collect/
CAPTCHA on mock pages; logins endpoint 401 without/with bad token, OPTIONS 204; build passes; type errors 3.
Not verified: batch flow in a real browser (extension testing paused).
Pending for Betel: Supabase Auth → leaked password protection; GitHub → auto-delete merged branches.

## #43 merged UNTESTED (2026-11-29) — at Betel's request
Saved logins + batch apply + free-source alerts went to production without a browser test (extension
testing paused). **First thing when extension testing resumes:** test Save this login / Sign me in,
Fill my saved jobs (incl. CAPTCHA / no-login cases), and the Saved logins list on the Applicant profile.

## Privacy, Terms, landing page (2026-11-29) — branch `feature/legal-landing`
- New `/privacy` and `/terms` (plain language; based on what the app actually stores and the providers it
  uses: Supabase EU/Ireland, Vercel, Gemini/Groq/OpenRouter, Telegram, SerpAPI + job sources). Not legal
  advice — Betel should have them reviewed. `CONTACT_EMAIL` in `src/components/site/legal.tsx` is empty →
  pages say "contact email coming soon" until Betel provides one.
- Landing page rewritten to match the product (how it works, features, sources, responsible-by-design,
  who it helps, free during beta). Removed claims that weren't true ("submits while you sleep", "end-to-end
  encrypted", "24/7 scraping") and unsourced stats ("90% reduction (internal testing)", market numbers),
  plus the comparison table and pricing CTA. Footer with Privacy/Terms on landing + legal pages.
- Sign-up: "By creating an account you agree to the Terms and Privacy Policy".
Checks: build passes; type errors unchanged (3); local render of /, /privacy, /terms OK; no horizontal
scroll at 390 px (header "Sign in" hidden on phones).

## #44 merged (2026-11-29) — Betel tested the landing / privacy / terms pages.

## Handoff (2026-11-29) — project on hold
Betel moved to another project. Docs refreshed: README rewritten for the current product (features,
stack, env vars, run/deploy, docs map); CLAUDE.md status + routes + secrets + decisions; PRD 01 marked
done; ROADMAP gained "Status and open items". Next session: start with ROADMAP open item 1 (test #43).

## Visa sponsorship / relocation search (2026-12-02): branch `feature/relocation-sources`
Idea and site list from Betel and a friend. Research: of the 14 sites, only Arbeitnow has a free public API
(`www.arbeitnow.com/api/job-board-api?visa_sponsorship=true`; its terms, from the API response: free, "please
do not abuse", link back, contact for commercial use). SEEK forbids scraping and needs a contract. AIESEC's API
needs a login token. No free feed was found for the others (not checked directly: the sandbox blocks their hosts).
- New source `searchArbeitnowVisa` (`job-sources.ts`): downloads 2 pages (~600 newest visa-sponsored jobs) at
  most once an hour per server instance, filtered in the app by keyword (title + tags), country and work type.
  Included in "All", "Free" (daily alerts) and the new "Visa sponsorship / relocation" source option.
- "Visa / relocation" badge on job rows (`src/lib/relocation.ts`): Arbeitnow jobs, or postings whose text offers
  visa sponsorship / relocation help; negated wording ("no visa sponsorship", "unable to sponsor") is ignored.
  Computed on the server in `listMyJobs`, which sends only a yes/no flag, not the description.
- Choosing the relocation source shows links to 10 boards (Jaabz, visasponsor.jobs, Relocate.me, Landing.jobs,
  Japan Dev, TokyoDev, VanHack, Work in Lithuania, AIESEC, SEEK). Arbeitnow jobs credit "via Arbeitnow" with a link.
- More city names for country matching (Zürich, München, Köln, Schiphol, Eindhoven…). Landing page lists Arbeitnow.
- Not added: workbeyond.com and globalsponsorhub.com (as proposed).
Checks: build passes; type errors unchanged (3); live feed test: "data" + Netherlands → 20 jobs, "developer"
+ Germany → 1, "manager" remote → 4; badge wording tests pass. No database change needed (no CHECK on source).
Review (fresh-context agent): fixed 3 findings. (1) Negation after the phrase was missed ("Visa sponsorship
is not available"). (2) Negation was too broad ("Non-EU applicants welcome, we provide visa sponsorship" got
no badge). (3) Arbeitnow items without a title or link are skipped. 14 wording tests pass.

## #46 merged (2026-12-02): Betel tested the relocation search on the preview and said "merge".
Note for later: Arbeitnow's terms ask for a monthly fee for commercial use, so contact them before charging users.

## Visa preference (2026-12-02): branch `feature/visa-preference`; Betel approved suggestions 2–4
- Sign-up wizard (step 4) asks "Do you need visa sponsorship?" (optional). Saved to the existing applicant
  profile field `needs_sponsorship` ("Yes"/"No"), only when answered. No database change.
- Find Jobs: if the profile says Yes, the source starts as "Visa sponsorship / relocation" (until the user changes it).
- Find Jobs: "Show only visa / relocation jobs (N)" tick box, shown when any saved job has the badge.
- Telegram alerts: "🌍 Visa / relocation" line under jobs that offer it.
Checks: build passes; type errors unchanged (3).
Review (fresh-context agent): no bugs; applied its tip to refresh the cached profile after sign-up.

## Status summary (2026-12-02): docs only
ROADMAP "Status and open items" rewritten: milestone table (original plan 5/5 done, with what was skipped),
extras beyond the plan, open items with owner and size, 5 proposed suggestions (not approved), known limits
(incl. what "save up to 3 searches" means: 3 different saved searches, up to 5 new jobs each per morning).

## PRD 03 Grant finder drafted (2026-12-02): docs/prd/03-grant-finder.md, waiting for Betel's approval.

## #49 merged (2026-12-02): Betel tested the visa preference on the preview, all passed (Telegram badge not tried: Telegram not connected yet).

## Grant finder G1 (2026-12-02): branch `feature/grant-finder` (PRD 03, approved)
- New page **Find Grants** (`/dashboard/grants`, sidebar group "Funding").
  1. Upload PDF/.txt (reuses `extractCvText`) or paste text. 2. `analyzeProject`: AI project profile (title,
  summary, sector, countries, stage, organisation type, funding needed, 3–5 search words); user can edit the words.
  3. `searchGrants`: Grants.gov `search2` (+ `fetchOpportunity` for amount / eligibility / description) and the EU
  Funding & Tenders search API (open + forthcoming calls; past deadlines and repeated entries removed), up to 4
  words × 2 sources, interleaved, max 40. 4. `rankGrants`: AI fit score 0–100, one-line why, eligibility warning.
  Results with fit 40+ shown, "Show all" for the rest; deadline + days left, amount (Grants.gov), "Open call" link.
- Nothing stored (saving grants, alerts = G2). No database change. Privacy page: one sentence on the grant finder.
- Network: `api.grants.gov` and `api.tech.ec.europa.eu` added to the session environment (Betel approved).
Checks: build passes; type errors unchanged (3). Live source test: "solar energy" → 10 Grants.gov + 6 EU calls
(~1.5 s), "digital skills youth" → 10 + 8. AI steps can only run on the preview (AI keys live in Vercel).
Review (fresh-context agent): fixed all 5 findings. (1) EU topic links pointed to a JSON data file → now the
portal's topic page. (2+3) AI reply parsing: handles prose with brackets and `{"results":[...]}` wrappers,
no crash. (4) Grants.gov funder shows the agency name (`agency`), not its code. (5) `rankGrants` validates and
trims its input; only grants.gov / ec.europa.eu links are kept. Also: EU page size raised (many "open" calls
are past their deadline and are filtered out); days-left counted by calendar date.
Betel's preview test (2026-12-02): the full flow works (profile read correctly for VentureApply itself), but
matches were weak (best 20/100: Grants.gov/EU mostly fund research, US organisations, EU consortia).
Follow-ups: upload now also accepts PowerPoint (.pptx) and Word (.docx) (`src/lib/office-text.ts`, browser
built-in unzip, no new dependency; slides + speaker notes; old .ppt/.doc refused with a clear message). Search
words now asked in funders' theme words ("youth employment", "entrepreneurship"), not product features.
HTML entities in Grants.gov titles decoded. Better-fitting sources for African startups = G2 (see chat).

## AI fallback fix (2026-12-02): branch `fix/ai-models`
Betel hit "All AI providers failed" on the grant finder: Gemini 503 (overloaded, temporary), and both backups
were broken: Groq retired `llama-3.3-70b-versatile`, OpenRouter retired `anthropic/claude-3-haiku`. So any busy
moment for Gemini broke every AI feature (CV import, matching, tailoring, extension suggestions, grants).
- `src/lib/ai.router.ts`: each provider tries a model list; busy (429/503) → one retry after 1.5 s; retired /
  other error → next model. Defaults: Gemini `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`, `gemini-2.5-flash`;
  Groq `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `llama-3.1-8b-instant`; OpenRouter `anthropic/claude-haiku-4.5`
  (the model OpenRouter's error recommends; paid per use from the OpenRouter credit, only reached when all
  others fail). Vercel env vars `GEMINI_MODELS` / `GROQ_MODELS` / `OPENROUTER_MODELS` (comma-separated) put
  other models first without a code change. 30 s timeout per call.
- Users now see "The AI service is busy or unavailable right now. Please try again in a minute."; full details
  go to the server log (`[ai]`).
Checks: build passes; type errors unchanged (3); fallback order tested with fake responses (4 scenarios).
**To verify on the preview:** the new Groq/OpenRouter model ids (no keys in the sandbox to check them).

## #52 merged (2026-12-02): Betel tested the AI fallback fix on the preview ("worked well"). Merged into feature/grant-finder too.

## G2 research (2026-12-02): docs/research/grant-funders-2026-12.md + shareable page. Recommendation: curated funder list; no reusable free feed of open calls. Waiting for Betel.

## Grant finder G2 (2026-12-02): same branch `feature/grant-finder`; Betel accepted the recommendation
- `src/lib/grant-programmes.ts`: the 24 researched programmes (funder, type, amount, eligibility, themes, usual
  window months, official link, notes such as "Ethiopia likely not eligible" or "unconfirmed"). Reviewed date
  shown on the page; review about twice a year.
- Every search adds them to the Grants.gov / EU results (databases capped at 36); the AI ranks all together and
  now also checks country, age and organisation type against eligibility (clear mismatch = below 30).
- Programme rows show "Usually Jan – Mar" and a green "Usually open now" when this month is in the window
  (windows over New Year handled). Source label "VentureApply list".
- `rankGrants` takes hand-picked programmes from the server's own list by id, never from the client.
Checks: build passes; type errors unchanged (3); list logic tested (24 programmes, ids unique, Dec–Jan window).
Review (fresh-context agent): fixed both findings. Hand-picked ids are de-duplicated (a crafted request could repeat one thousands of times). Ranking now runs in parallel batches of 20 (2048 output tokens each), so each prompt fits Groq's free-tier limit and answers cannot be cut off; a failed batch marks only its own items "Not ranked".

## PRD 04 approved (2026-12-02): Betel: "I agree … go ahead with 1, 2, 3" (tables, name "VentureApply Grant Assistant", concept note in P2)
### P1 My projects: branch `feature/grant-projects`
- DB (applied live + `supabase/migrations/20261202000000_grant_projects_proposals.sql`): `grant_projects`,
  `grant_proposals`, RLS own rows only. Types added to `src/integrations/supabase/types.ts`.
- `src/lib/grant-project-fields.ts`: 35 fields in 6 sections (organisation, team, problem/solution/market,
  traction & impact, money & plan, links); `projectAsText` for AI prompts.
- `src/lib/grant-projects.functions.ts`: list / save (max 10 projects) / delete; `extractProjectFields`: AI fills
  the profile from a document, facts only.
- Page **My projects** (`/dashboard/projects`, sidebar Funding): project tabs, "Fill from a document" (PDF, pptx,
  docx, txt) or "Paste text" (fills only empty fields), sticky save bar with filled count.
- Find Grants: "Save as a project" (fills and saves the full profile from the same text).
- AI JSON helpers moved to `src/lib/ai-json.ts`. Privacy page: one line on projects and proposals.
Checks: build passes; type errors unchanged (3).

### P2 Proposals: branch `feature/proposals` (built on `feature/grant-projects`)
- `src/lib/proposals.functions.ts`: list / get / save (max 50) / delete; `analyzeCall` (title, funder, deadline,
  amount, eligibility, summary, criteria, questions with limits + guidance; suggests sections when the call has
  no questions); `draftAnswers` (from the project profile only, `[add: …]` for missing facts, limit-aware,
  parallel batches of ≤4 questions, long answers alone); `reviseAnswer` (shorter / stronger / simpler / fit the
  limit); `checkAnswer` (reviewer score 0–10, strengths, improvements against the criteria). Optional 2-page
  concept note = an extra question.
- Page **Proposals** (`/dashboard/proposals`): list with progress; new proposal (paste / upload call PDF, Word,
  pptx → check details, edit questions and limits, concept note, choose project); editor with live word/char
  counter, Draft / Redraft / Fit the limit / Shorter / Stronger / Simpler / Check / Copy / Undo per answer,
  "Draft empty answers", status, Word export (`src/lib/docx-export.ts`, no library; checked with LibreOffice
  and python-docx), Copy all, AI-use disclosure sentence when AI was used.
- Find Grants: "Tailor a proposal" on each grant (sessionStorage hand-off). My projects: "Write a proposal".
Checks: build passes; type errors unchanged (3).

Review (fresh-context agent) fixes: saving a new project put the editor on an empty form (next save would wipe it) → saved row goes into the cache first; deleting re-selected the deleted project → selection set from the remaining list.
Review (fresh-context agent) fixes for P2: "Draft empty answers" merges into the current state and only into still-empty answers (no lost typing); "saved" only when nothing changed during the request, plus a leave-page warning; an answer is read-only while the AI works on it; saveProposal only links the user's own projects.

### P3 VentureApply Grant Assistant: branch `feature/grant-assistant` (built on `feature/proposals`)
- Separate extension `extension-grants/` (v0.1.0, `npm run build:grant-extension`; activeTab only, no
  all-sites host permission). Popup: sign in, choose a proposal, **Fill this page**, report (filled / too long /
  yours to answer / needs an answer), **Draft these with AI** for unmatched questions, answer list with
  **Insert** (into the field the user clicked) and **Copy**.
- Content script: fills EMPTY fields only; short organisation fields from the project (name, website,
  countries, year founded, registration, legal form, team size, stage, sector, one-liner, amount, links;
  select options matched); long questions from the proposal's answers by question-wording similarity, else
  the closest project field; respects word / character limits (reports instead of cutting); skips
  declarations, consents, certifications, signatures, checkboxes and submit buttons.
- `POST /api/extension/grant-draft` (Bearer token, RLS): drafts answers for unmatched form questions from the
  project and saves them into the proposal. Drafting core shared with the Proposals page:
  `src/lib/proposal-drafting.ts` (output budget now has headroom for "thinking" models).
Checks: build passes; type errors unchanged (3); extension builds and type-checks; sample-form test in
headless Chromium: 6 fields filled (4 project + 2 tailored), declaration checkbox and signature untouched,
user's text kept, too-long answer reported, Insert works in a contenteditable editor, nothing submitted.
Review (fresh-context agent), all 7 fixed: rich-text writes select only inside the target editor and only
fill empty editors (no page-wide select-all, no textContent wipe); Insert adds at the cursor and never replaces
text; the draft route re-reads and appends (no lost web edits) and reports `saved` honestly (40-question cap);
saveProposal keeps questions added elsewhere and the editor merges them on refetch; select options: exact,
number-in-range (15 → "11-50", not "151-200") or clear prefix only; one-word labels ("Budget") can match;
listener re-registers after an extension reload. Also: wrapper editors use their inner editor, labels are not
taken from a whole form block. Browser test re-run: all cases pass (range select, one-word match, insert keeps
text, declaration and signature untouched, nothing submitted).

## #54–56 merged (2026-12-03): Betel looked through the preview ("everything looks correct") and asked to merge; full testing pending. PRD 05 drafted: Jobs | Funding sections + website update.

## PRD 05 Jobs | Funding sections + website (2026-12-03): branch `feature/jobs-funding-sections`; approved by Betel
Wording rule (Betel): never "fund your idea" / "fund": VentureApply helps people FIND funding and apply.
- `src/lib/sections.ts` + sidebar: **Jobs | Funding** switch; each section shows its own pages (Jobs: Jobs home,
  Applicant profile, CV Builder, AI Tailor, Resume Vault, Find Jobs, Jobs for my CV, Applications; Funding: Funding
  home, My projects, Find Grants, Proposals, Grant Assistant). Follows the current page, remembers the last choice
  (localStorage); shared pages (Settings) keep it. Nothing is locked.
- New **Funding home** (`dashboard.funding.tsx`): 4 steps with "done" marks, proposals in progress, projects with
  % filled, programmes usually open this month / next month, links.
- New **Grant Assistant** page (`dashboard.grant-assistant.tsx`): what it does / never does, before you start,
  install steps (beta: zip shared by the team; not in the Chrome Web Store yet).
- Jobs home: label "Jobs", "Applications" instead of the inaccurate "Auto-Applied", link to Funding; first landing
  per browser session opens Funding home for Funding users.
- Sign-up wizard: "What brings you here? A job / Funding / Both" (sets the first section; Funding users can finish
  after their name and land on My projects).
- Website (`src/routes/index.tsx`): headline "Find jobs and funding that fit you. Apply with less effort.", tabs
  "I'm looking for a job" / "I'm looking for funding" with their own steps, features, sources and "who it helps";
  `/#jobs` and `/#funding` open the right tab; note "VentureApply doesn't give grants…"; new principle "Facts, not
  inventions"; page title / description updated. README, Privacy (grant sources) and Terms (we don't give grants
  or decide) updated.
Checks: build passes; type errors unchanged (3); landing checked in Chromium at 1280 px and 390 px (tabs, hash
links, no sideways scroll, no console errors).
Review (fresh-context agent), 3 fixed: the sidebar remembered "jobs" on Jobs home before the first-landing check (Funding users never reached Funding home) → Jobs home no longer overwrites the remembered section; sidebar starts from the URL (no Jobs-menu flash on Funding pages); Funding home computes the month after mount (no server/client mismatch).
