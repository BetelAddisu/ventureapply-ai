# PRD 02 — Assisted apply (browser extension)

Status: **Approved with changes** (2026-11-28). Changes below override the original text.

## Betel's decisions (2026-11-28)
- **Logins:** store portal passwords so applicants don't log in again and again. Kept in the
  browser (extension) **and** encrypted in our DB (AES-GCM, key in Vercel env; RLS own rows;
  decrypted only for the owner's extension).
- **Submit:** the applicant's choice. Default = review first; optional "Submit for me".
- **Batch apply** in the extension (works while the browser is open); server robot after grant.
- **CAPTCHA:** skip the job, mark "Needs you". Never try to solve it.
- **Sensitive/legal questions:** never guessed.
- **CV side:** richer CV sections + a **résumé builder** (short version from the same data).
- **No daily limit for the demo** (keep it configurable).
- **Priority portal: UN Careers.** Then Greenhouse, Lever, Ashby, Workday.
- Browser: Brave/Chrome (load unpacked). Chrome Web Store later; Edge store for the demo.
- Tables approved: `applicant_profiles`, `saved_answers` (+ `portal_credentials`,
  `application_runs` when their milestones start).

## Revised milestones
- **M5a-1** Applicant profile + saved answers (incl. UN fields: per-language read/write/speak,
  nationality, relatives in the UN, UN staff index).
- **M5a-2** Richer CV sections (certifications, projects, volunteering, awards, publications,
  references) + résumé builder.
- **M5b** Extension v1: fill one form — UN Careers first, then Greenhouse/Lever/Ashby/Workday.
- **M5c** Saved logins (encrypted) + AI drafts + ask-and-remember.
- **M5d** Batch apply + "Submit for me" + CAPTCHA skip + `application_runs` log.

---
Original draft:
Decision already made: browser extension (Betel, 2026-11-28). No paid services before the grant.

## Problem (Verified)
- The old "Auto-Apply" never contacted any job site; it only wrote a DB row (and that write
  failed because of the status CHECK). Applications now track jobs honestly (M2).
- No job source lets a third party submit applications by API (Greenhouse/Lever need the
  *employer's* key). UN, EU and AU portals need the applicant's own account.
- So the only honest way to "auto-apply" is to help the applicant **inside their own browser,
  while they are logged in**, and let them press Submit.

## Goal
On a job's application form, one click fills in everything VentureApply knows, drafts answers
to open questions, **asks the applicant for anything missing** (and remembers it), and logs the
application. The applicant always reviews and submits.

## User flow
1. In VentureApply: Applications → "Apply with assistant" opens the posting.
2. On the employer's form, the extension shows a small panel: **Fill this form**.
3. It fills known fields (name, email, phone, location, links, work history, education,
   languages), uploads the chosen CV PDF where the form allows, and drafts free-text answers
   ("Why do you want this role?") from the CV + job description.
4. Fields it cannot answer (work permit, salary, notice period, nationality, disability/EEO
   questions) are listed in the panel: **"I need your answer"**. The answer is saved to the
   applicant profile for next time. Sensitive questions are never guessed.
5. Applicant reviews and clicks the site's own **Submit**. The panel asks "Did you submit?" and
   marks the job **Applied** in VentureApply.

## Scope by milestone
- **M5a — Applicant profile** (web app). New page in Settings: standard application fields
  (work authorisation by country, salary expectation, notice period, nationality, languages,
  preferred pronouns optional, links) + **Saved answers** list (question → answer, editable).
  *Accept:* fields save/load; answers editable and deletable.
- **M5b — Extension v1** (Chrome / Edge, Manifest V3):
  - Signs in through the web app (the user is already logged in to VentureApply; no extra
    password; token kept in extension storage, revocable).
  - Form filling for **Greenhouse, Lever, Ashby** forms + a generic matcher (label / name /
    autocomplete attributes) for other sites.
  - "Did you submit?" → marks Applied.
  *Accept:* on 3 real public postings (one per ATS) every standard field is filled; nothing is
  submitted by the extension.
- **M5c — AI drafts + ask-and-remember:** server endpoint drafts open answers using the existing
  AI router (Gemini → Groq → OpenRouter, free tiers); missing-field questions saved to profile.
  *Accept:* second application on a similar form asks nothing already answered.
- **M5d — Harder portals (best effort):** Workday (used by UNHCR and many large orgs), UN
  Inspira / careers.un.org, EU/AU portals. These are long multi-page forms; v1 fills what it can
  and lists the rest. *Accept:* documented coverage per portal, honestly.

## Data (schema change — needs approval)
- `applicant_profiles` (user_id PK → auth.users, fields jsonb, updated_at). RLS: own row only.
- `saved_answers` (id, user_id, question_key, question_text, answer, updated_at). RLS: own rows.
- No portal passwords are ever stored. CV PDFs are generated on demand (M4 export).

## Safety and trust rules
- The extension **never clicks Submit**, never creates accounts, never solves CAPTCHAs.
- Runs only when the user clicks it; only on the open tab (`activeTab`), not on every site.
- Sensitive / legal questions (EEO, disability, criminal record, visa sponsorship) are never
  auto-answered: always asked.
- Every filled field is highlighted so the applicant can check it.

## Distribution and cost
- Demo and testing: **load unpacked** (free; Chrome "Developer mode").
- Chrome Web Store listing needs a **one-time $5 developer fee** → after the grant.
  Edge Add-ons store is free (optional earlier).

## Testing
- Playwright with the extension loaded against real public postings (Greenhouse/Lever/Ashby),
  filling only, never submitting; screenshots of filled forms in PROGRESS.md.
- One fresh-context review per milestone; Betel tests each step before merge.

## Out of scope (for now)
Auto-submitting, LinkedIn Easy Apply (LinkedIn's terms forbid automation), mobile.

## Open questions for Betel
1. Approve the two new tables (applicant_profiles, saved_answers)?
2. Chrome/Edge only for v1 (Firefox later)?
3. OK to build in order M5a → M5b → M5c, then M5d best effort?
