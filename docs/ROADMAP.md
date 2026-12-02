# VentureApply AI — Roadmap

## Status and open items (2026-11-29, project on hold)
**Done and live:** search fixes + security upgrade (#33), search quality / country / cache (#34), page
structure + professional theme (#35), free sources (#36), CV templates + PDF export (#37), applicant profile,
sign-up wizard, CV sections, sidebar (#38), Google link fix (#39), extension v0.1–v0.2 (#40), Telegram
alerts (#41), extension v0.5 (#42), saved logins + batch apply + free-source alerts (#43, **untested**),
privacy / terms / landing (#44).

**Also live (2026-12-02):** visa sponsorship / relocation search (#46): Arbeitnow source, "Visa / relocation" badge,
links to 10 relocation boards that have no free feed. Idea from Betel's friend. Tested by Betel. If the app ever
charges users, email Arbeitnow first (their API terms ask for a fee for commercial use).

**Open items, in order:**
1. Test #43 in Brave: Save this login / Sign me in, Fill my saved jobs (CAPTCHA + no-login cases), Saved logins list.
2. UN Careers (Inspira) form map, when its maintenance ends (Betel saves the application pages).
3. UNDP "Add" dialogs (work history, education, languages, licences).
4. Contact email for Privacy/Terms (`CONTACT_EMAIL` in `src/components/site/legal.tsx`).
5. Betel: Supabase leaked-password protection (plan permitting); GitHub "Automatically delete head branches";
   delete old branches (script in PROGRESS.md / M0).
6. Later: email alerts (needs domain), WhatsApp (after grant), Chrome Web Store ($5, after grant),
   usage metrics for incubators, automated tests, the 3 remaining type errors.
7. Known limits: Vercel Hobby keeps logs 1 h; ReliefWeb RSS is best-effort (bot protection); Google Jobs uses
   SerpAPI quota (alerts avoid it by default).

---
 (approved by Betel 2026-11-28, with clarifications below)

Goal: a professional, demo-ready job platform (competition follow-up), then assisted auto-apply.
Tags: **Verified** = checked in code/DB/logs. **Unconfirmed** = must be checked during the build.

## What we know (Verified)
- **Country "didn't work":** your test "backend | remote | United States" returned 10 Google
  jobs all located "Anywhere". Google treats *remote + country* as "remote, anywhere". Country
  only narrows on-site/hybrid. The UI also mixes "Any location" (work type) with country.
- **Agent Command duplicates Job Tracker** (same Scan + Match panels; no applying).
- **CV templates:** 3 exist (Minimalist, Executive, Creative) in `src/components/cv-templates/`.
  The PDF export uses a separate HTML copy (`buildCleanHTML`), so preview and PDF can differ.
  Exact breakage is **unconfirmed**. Reproduce first.
- **Job sources** (desk research, see table at the end): ReliefWeb has a real API for
  UN/NGO/international-org jobs; UN Careers has an RSS feed; Greenhouse/Lever/Ashby company boards
  are open; Adzuna is a broad API with a free key. **EU (EPSO/EURES), African Union, UNDP,
  UNICEF, WHO, World Bank, AfDB have no public API.** Scraping them breaks their terms.
- **No source lets a third party submit applications by API.** UN/EU/AU portals need the
  applicant's own account.

## 1. Look & feel: professional, not "AI glitter"
Neutral palette (white/slate, one accent colour), no glass/gradients/glow, one font (Inter),
consistent spacing, plain icons, no emoji in UI copy. Done through theme tokens in `styles.css`
plus removing `glass`/gradient classes page by page.

## Betel's clarifications (2026-11-28)
- **Restructure, never remove.** CV-based job finding stays, including the fit % and the
  "what to add to your CV" suggestions. They move to their own page.
- Branch clean-up approved, but nothing integral may be deleted.
- ReliefWeb: Betel registers. Adzuna: Betel registers when told how.

## 2. Structure: one job per page
| Sidebar | Purpose |
|---|---|
| Dashboard | Status: searches, matches, applications |
| **Find Jobs** | Keyword search only |
| **Jobs for my CV** (`/dashboard/matches`) | Jobs ranked against a chosen CV: fit %, "what to add to your CV", save |
| **Applications** | Tracker + assisted apply (replaces Agent Command) |
| CV Builder | Templates |
| AI Tailor · Resume Vault | unchanged for now |

**Filters on Find Jobs (one row, top of page):** Keyword · **Country** (Anywhere / list,
defaults to profile country) · **Work type** (Any / Remote / Hybrid / On-site) · **Source**
(All / International organisations / Companies / General).
Rules: "Anywhere" means no country. *Remote + country* means remote jobs open to that country
(keep a job if its location names the country or says worldwide). The old "Any location" option
is gone.

## 3. Job sources
**Update 2026-11-28 (Betel):** no paid APIs before the grant; ReliefWeb appname needs an
organisation email. Replaced with free, key-less feeds verified from this sandbox:
UN Careers RSS (~440 jobs), ReliefWeb **RSS** (keyword; country + organisation per job; bot
protection → best-effort), Greenhouse + Ashby boards (19 + 4 companies incl. Moniepoint, Jumia,
Andela). Adzuna dropped. Himalayas needs a free key for real use (rate-limited without).
Assisted apply: **browser extension** approved.

Original plan:
| Source | Covers | Access | Action |
|---|---|---|---|
| Google Jobs (SerpAPI) | Broad | Key (have) | Keep as main |
| **ReliefWeb API** | UN agencies, NGOs, intl orgs (incl. many in Africa) | Free `appname`, **Betel registers** | Add |
| **UN Careers RSS** | UN Secretariat | Open | Add |
| **Greenhouse / Lever / Ashby** | Curated "companies people love" list (~30 boards) | Open | Add |
| **Adzuna** | Broad national coverage, ~20 countries | Free key, **Betel registers** | Add |
| Himalayas | Remote | Open, needs attribution | Replaces Jobicy |
| EU (EPSO, EURES), AU, UNDP, UNICEF, WHO, World Bank, AfDB | Institutions | No API | **"Career portals" page**: curated links that open each portal, no scraping |

## 4. CV templates
Fix the 3 existing ones first (preview = PDF from one source). Then add 4: **ATS Classic**
(single column, recruiter-safe), **Modern two-column**, **Europass-style** (EU applications),
**International-organisation** (competency-based, for UN/AU-style applications).

## 5. Assisted auto-apply (design now, build last; its own PRD 02)
Recommended: a **browser extension** ("VentureApply Assistant").
1. The applicant logs into the job portal **themselves**. We never store their portal passwords.
2. The extension fills the form from their profile and CV, with AI drafts for open questions.
3. If something is missing (work permit, salary, notice period, languages, nationality), it
   **asks the applicant**, then saves the answer for next time.
4. The applicant reviews and clicks **Submit**. The app logs it under Applications.
Alternative (later, optional): a server-side browser for Greenhouse/Lever forms that need no
login. Costs money per run and fails on CAPTCHAs.
Prerequisite: an **Applicant profile** page with standard application fields + saved answers.

## 6. Branch clean-up (Verified via GitHub compare)
| Branch | State | Proposal |
|---|---|---|
| devin/…-fix-5-urgent-issues, devin/…-pdfjs-worker-cdn, devin/…-agent-rls-fix, fix/job-scan-ai-fallback, fix/state-persistence-onboarding-ai-routing, signup-fix-along-side-other-bugs | fully in `main` | **Delete** |
| feature/architecture-refactor | 2 commits not in main (RLS migration, log message); superseded by live DB + #33 | **Delete** |
| bugfix/core-features | 2 commits: local pdf.js worker; Gemini 1.5 downgrade (outdated) | Check pdf.js part in M4, then delete |
| trae/solo-agent-P3g2Ju | 3 "Emergency restoration" commits, many files | **Delete** (stale, conflicts with current code) |
| vercel/install-vercel-web-analytics-… | 1 commit, analytics | Merge in M0 if wanted |
| docs/phase-0-progress | contained in fix/serpapi-search | Delete after #33 merges |
| fix/serpapi-search (#33), feature/m1-search-quality (#34) | open | **Merge #33 → #34** |
Rule from now on: one branch per milestone, PR → preview test → Betel merges → branch deleted.

## Milestones (order)
- **M0 Housekeeping:** merge #33, #34; delete branches above.
- **M2 Structure + design:** new sidebar/pages, filter row + country rules, professional theme.
- **M3 Sources:** ReliefWeb, UN RSS, company boards, Adzuna, Himalayas, Career portals page.
- **M4 CV templates:** fix 3, add 4.
- **M5 Applicant profile + assisted apply:** PRD 02 first, then build.
Each milestone: build + type check → Vercel preview → one fresh-context review → max 3 fix
rounds → Betel tests and merges. PROGRESS.md updated each time.

## Source research (summary, 2026-11-28; some from search summaries, re-check at build)
ReliefWeb API v2 `/jobs` (query + country filters; appname required since Nov 2025) · UN
careers.un.org/jobfeed RSS · Adzuna (`what`/`where`, country in path) · Himalayas (keyword +
country, attribution) · Remotive (≈4 calls/day, no country filter: not used) · Greenhouse/Lever/
Ashby: per-company, apply API needs the *employer's* key · Devex: terms ban scraping ·
EPSO/EURES/AU/UNDP/UNICEF/WHO/World Bank/AfDB: no public feed found.
