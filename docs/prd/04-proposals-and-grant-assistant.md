# PRD 04: Proposal tailoring and grant-filling assistant

Status: **Approved** (2026-12-02). Betel: "I agree … go ahead with 1, 2, 3" (two tables, the three milestones, the name, the concept note). Built as PRs 54–56.
Tags: **Stated** = Betel said it. **Proposed** = my suggestion. **To verify** = check during the build.
Research: `docs/research/grant-applications-2026-12.md`.

## Idea (Stated)
Like CV tailoring for jobs, but for grants: the user adds the grant information (copy-paste or PDF) and gets a
proposal tailored to that grant. Plus a **separate** browser extension (not mixed into the job one) that helps
fill grant application forms.

## What applications have in common (from research)
Most ask the same ~15 things (problem, solution, market, business model, traction, team, impact & indicators,
workplan, budget & use of funds, sustainability, risks, gender & inclusion…) under different wording and limits
(often 100–500 words per question). Reviewers reward answering the exact question in the call's own words, with
evidence and measurable outcomes. So: **write the facts once, tailor the wording per call.**

## Features (Proposed)

### P1 · Project profile (fill once, reuse everywhere)
- New page **My projects**: one or more projects. Fields: organisation (name, country, legal form, registration,
  year founded, website, team size, % women / youth leadership), founders and team (short bios), and narrative
  blocks: one-liner, problem (with figures and sources), solution, innovation, beneficiaries, market, business
  model, traction (dated numbers), impact & theory of change, indicators (baseline → target → date), budget lines,
  risks, sustainability, partners, awards.
- **Fill it from a document:** upload a concept note / pitch deck (PDF, PowerPoint, Word, text) → AI fills the
  fields; the user checks. Empty fields stay empty: the AI never invents facts.
- The grant finder's "Read my project" can save straight into a project.

### P2 · Proposal tailoring
- New page **Proposals** (and a **Tailor a proposal** button on each grant in Find Grants).
- Step 1: paste the call or upload its PDF. AI extracts: funder, deadline, eligibility, **the questions** with
  word/character limits, and **scoring criteria**. The user can edit, add or remove questions (or paste the form's
  questions directly).
- Step 2: pick a project. AI drafts each answer from the project profile only: mirrors the call's wording, keeps
  within the limit (live word count), and marks missing facts as **[add: …]** instead of inventing them.
- Step 3: review per answer: edit, **Rewrite shorter / stronger / simpler**, **Check against the criteria**
  (score + what's missing), and "Eligibility check" for the call.
- Save drafts (status: draft → ready → submitted), copy one answer or all, download as Word (.docx) or text.
- **AI-use note:** some funders (e.g. UKRI, Wellcome, EU) ask applicants to disclose AI use; the page shows a
  ready disclosure sentence and reminds users the text must be checked and owned by them.

### P3 · VentureApply Grant Assistant (separate browser extension)
- Own extension, own icon and popup; built from the same code base and form engine as the job assistant.
- Sign in with the same account. Choose a saved proposal → on the funder's form, **Fill this page**: matches each
  form question to the closest drafted answer (by question text) and fills organisation fields from the project
  profile. Works with plain fields and rich-text editors; **Insert into the field I clicked** as a fallback
  (portals with iframes or unusual editors).
- Questions with no draft → **Draft with AI** from the profile, saved back to the proposal.
- Never creates accounts, never submits, never ticks declarations or signs certifications
  (e.g. SF-424 certification, EU Declaration of Honour). CAPTCHAs are left to the user.

## Rules
- Facts only from the user's own profile and documents; missing facts are flagged, never made up.
- The user reviews every answer; the app never submits.
- Project documents and proposals are private to the user (row-level security), mentioned in the Privacy page.
- Free AI providers only (same router as today).

## Database (Proposed; checked live schema: none of these exist yet)
- `grant_projects` (id, user_id, name, fields jsonb, updated_at)
- `grant_proposals` (id, user_id, project_id, title, funder, deadline, call_text, questions jsonb, answers jsonb,
  status, updated_at)
Both with RLS "own rows only".

## Milestones (Proposed), each with a preview for Betel to test
1. **P1 Project profile** (+ save from Find Grants).
2. **P2 Proposal tailoring** (+ Tailor button in Find Grants, Word export).
3. **P3 Grant Assistant extension** v0.1 (fill from a proposal, insert-into-field, draft missing answers).

## Questions for Betel
1. Approve the two new tables and the three milestones in this order?
2. Extension name: "VentureApply Grant Assistant", OK?
3. Should a proposal also produce a 2-page concept note (a common first step with foundations)? I suggest yes, in P2.
