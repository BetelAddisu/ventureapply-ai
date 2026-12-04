# VentureApply Grant Assistant (browser extension) — v0.1

Fills grant application forms from your VentureApply **project** (My projects) and a **tailored proposal**
(Proposals). **It never submits, never ticks boxes, never fills declarations, consents, certifications or
signatures, and never overwrites what you typed.** You review and submit. Separate from the job assistant.

## Install in Brave / Chrome / Edge (developer mode)
1. Get the folder: unzip `ventureapply-grant-assistant.zip` (or build it: `npm ci && npm run build:grant-extension`
   → `extension-grants/dist`).
2. Open `brave://extensions` (Chrome: `chrome://extensions`, Edge: `edge://extensions`), turn on **Developer mode**.
3. **Load unpacked** → choose the folder with `manifest.json`. Pin it (puzzle-piece icon → pin).

## Use
1. In VentureApply: fill **My projects**, then in **Proposals** paste the funding call, pick the project and
   **Draft empty answers**. Check and edit them.
2. Open the funder's application form, click the extension icon, sign in, choose the proposal → **Fill this page**.
   - Empty fields are filled: organisation details from the project; long questions with the matching tailored
     answer (by question wording), otherwise with the closest project field (marked "from your project").
   - Filled fields are outlined in green. Answers too long for a field are listed, not cut.
   - **Needs an answer**: questions with no matching answer → **Draft these with AI from my project**. The drafts
     are saved to the proposal; press **Fill this page** again.
   - **Insert**: click into any field on the form, then press Insert next to an answer. **Copy** for editors
     inside frames (paste with Ctrl+V).
3. Check everything, answer the declarations yourself, and submit on the site.

Permissions: only the active tab, when you click (no access to other sites in the background), plus VentureApply
and its database. Your proposals are read with your own sign-in (row-level security).
