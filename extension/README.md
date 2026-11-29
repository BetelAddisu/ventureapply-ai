# VentureApply Assistant (browser extension) — v0.5

Fills job application forms from your VentureApply Applicant profile, latest CV and saved
answers. **It never submits, never ticks declarations, never signs.** You review and submit.

## Install in Brave / Chrome / Edge (developer mode)
1. Get the folder: download `ventureapply-assistant.zip` and unzip it
   (or build it: `npm ci && npm run build:extension` → `extension/dist`).
2. Open `brave://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the unzipped folder (the one with `manifest.json`).
5. Pin it: click the puzzle-piece icon in the toolbar → the pin next to "VentureApply Assistant".
   Clicking the icon opens the assistant; clicking on the page closes it, and reopening continues
   where you were (progress is remembered per job).

## Use
1. Click the icon → sign in with your VentureApply email and password, then answer the **quick setup**
   once (auto-fill next pages; auto-save typing). Your choices are saved to your account; change them
   via **Settings**.
   Sign in
   (magic-link-only accounts: set a password in VentureApply first).
2. Open a job application form (e.g. a UNDP application page) → **Fill this page**.
3. Check the blue-outlined fields. Answer the "Needs you" items in the popup → **Save answer**
   → **Fill again with my answers**. Saved answers are reused on later applications.
   - **Missing from your profile**: type the listed details once → **Save to my profile**.
   - **Suggest answers with AI**: for job-specific questions (not declarations) the AI drafts an
     answer from your CV with a reason. Check each, then **Save answer**. One AI call per page.
   - **Fill each new page automatically** (on by default): multi-step forms such as UNDP's are filled
     step by step without clicking again. The panel remembers each tab's result.
   - **Automatically save what I type** (opt-in, off by default): what you type on the form is saved to
     your profile as you go, even with the panel closed. Or click **Save what I typed** when you want.
   - Progress is remembered per job: reopen the panel on a job you started and it resumes filling.
   - The job appears in VentureApply → Applications as **In progress** after the first fill.
4. Submit on the site yourself, then click **I submitted this application** → it appears in
   VentureApply → Applications as Applied.

## Supported (v0.1)
- Oracle Recruiting Cloud (UNDP Careers and others): personal, contact, address, date of birth,
  UN index number, experience years, education, memberships/publications, summary, saved
  Yes/No answers. Dropdowns are flagged "Check" (pick the value if the site didn't take it).
- Other sites (Greenhouse, Lever, Ashby, Workday, …): generic matching by field labels.
- Worked out automatically (no AI): country from city/phone, phone split into country code + local
  number, years of experience and highest education from your CV; city/country mismatches flagged.
- Dropdowns: opens the list and picks the option; if it can't, shows "Check: choose …".
- Not yet: "Add" dialogs (work history, languages, licences), file uploads, logins, batch apply.

## Privacy
Signs in to VentureApply's database with the public key; row-level security means it can only
read and write your own data. Runs only on the tab you click it on (`activeTab`).
