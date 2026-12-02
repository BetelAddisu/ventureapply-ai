# PRD 03: Grant finder

Status: **Approved** (2026-12-02). Betel: "what you came up with is good"; regions: any funding that is found
(no regional limit). Betel shared the Grants.gov API docs: `search2` and `fetchOpportunity`, both POST to
`https://api.grants.gov/v1/api/...`, no authentication. Start with G1.
Tags: **Stated** = Betel said it. **Proposed** = my suggestion. **To verify** = check during the build.

## Idea (Stated)
A new "Grants" tab. A person attaches a document about their project (concept note, pitch, proposal)
and gets a list of grants that fit. Betel competed for a grant herself and wants this for her own search too.

## Is Google search the right tool? (Proposed)
Google search can find grant pages, but on its own it is a weak fit:
- **Cost:** we reach Google only through SerpAPI (no other Google search key exists). Its free plan
  allows few searches per month (exact number **To verify** on the SerpAPI dashboard), and job search
  already uses it. Each grant search needs 3–5 Google queries, so a handful of users would use up the month.
- **Quality:** Google returns articles, blog lists and expired calls mixed with real calls. Deadlines
  and amounts are not in the results. We would have to open each page and ask the AI to read it.
- **Google's own search API** (Custom Search JSON API): as far as I know it no longer accepts new
  customers. **To verify.**

Better: use the **free, structured grant databases first**, and Google (SerpAPI) only as an optional
extra, like jobs today.

## Sources (Proposed; all free; reachability **To verify**, the sandbox blocks these hosts)
| Source | What | Access |
|---|---|---|
| Grants.gov | US federal grants (some open to non-US organisations) | Free public search API, no key |
| EU Funding & Tenders portal | Horizon Europe, EU programmes | Free public search API |
| UKRI / GOV.UK find-a-grant | UK funding | Public pages / feeds |
| Foundation and challenge calls (curated) | e.g. Mastercard Foundation, GIZ, Africa-focused prizes, accelerators | A small hand-kept list with links, like the relocation boards |
| Google via SerpAPI (optional) | Anything else | Uses the SerpAPI quota; off by default |

## How it works (Proposed)
1. **Upload:** PDF / Word / text, or paste text. We reuse the CV text extraction.
2. **Read the project:** the AI (same Gemini → Groq → OpenRouter router) writes a short project
   profile: sector, country, stage (idea / pilot / scaling), organisation type, amount needed, keywords.
   The user can correct it before searching.
3. **Search** the sources with those keywords; keep only open calls (deadline in the future).
4. **Rank:** the AI scores each grant against the profile (0–100) with one line saying why, and flags
   eligibility doubts (for example "for US non-profits only").
5. **Results:** title, funder, amount, deadline, fit score, "why", link to the call. Save a grant;
   optional Telegram alert for new matching grants (reuses the job alerts).

## Rules (from existing decisions)
- Free sources only before the grant; Google/SerpAPI optional and limited.
- We never apply for the user and never answer eligibility declarations for them.
- The project document stays private to the user (same rules as CVs; mention it in the Privacy page).
- Show the deadline and "check eligibility on the funder's page". The AI's fit score is a hint, not advice.

## Milestones (Proposed)
- **G1** Upload + project profile + Grants.gov and EU search + ranked list (preview for Betel).
- **G2** Save grants, curated foundation list, deadline reminders / Telegram alerts.
- **G3** Optional Google (SerpAPI) extra search; more sources if G1 proves useful.

## Database (Proposed; check the live schema first)
`grant_projects` (user's project profiles) and `saved_grants`, both with row-level security (own rows only).

## Questions for Betel
1. Which regions and funders matter most to your users (Africa, EU, US, UN/foundations)?
2. Start with G1 only, so you can test before more is built?
3. Is Google (SerpAPI) needed at the start, or only if the free databases are not enough?
