// VentureApply Assistant — side panel (stays open while you work on the form). Signs in with the user's VentureApply account (Supabase,
// public publishable key), loads ONLY their own profile/CV/answers (row-level security),
// injects the content script into the active tab on click, and saves new answers.
import type { NeedsYou, Report } from "./content";
import { questionKey } from "../../src/lib/applicant-fields";
import { jobUrl, saveCollected, sb } from "./sb";
import type { Collected } from "./content";

declare const chrome: any;

const APP_URL = "https://ventureapply-ai.vercel.app";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab as { id: number; url?: string; title?: string };
}


// Progress is kept per JOB (not per tab) in permanent extension storage, so closing the
// panel, switching tabs or restarting the browser doesn't lose your place.
const jobKey = (url?: string) => `va_job_${jobUrl(url) ?? "none"}`;
const saveJobState = (url: string | undefined, report: Report) =>
  url ? chrome.storage.local.set({ [jobKey(url)]: { report, at: Date.now() } }) : Promise.resolve();
async function restoreTab(resume = true) {
  if (!$("setup").classList.contains("hidden")) return; // finish setup first
  const tab = await activeTab();
  if (!tab.url) {
    // Without site access the browser hides the address: nothing to restore yet.
    $("fill").textContent = "Fill this page";
    $("result").innerHTML = "";
    return;
  }
  const st = (await chrome.storage.local.get(jobKey(tab.url)))[jobKey(tab.url)] as { report: Report; at: number } | undefined;
  $("fill").textContent = st ? "Fill again" : "Fill this page";
  if (!st) {
    $("result").innerHTML = "";
    return;
  }
  render(st.report);
  // Started this application before? Continue filling automatically (no AI, uses your saved data).
  if (resume && (await autoOn()) && (await sb.auth.getSession()).data.session) {
    if (!(await hasAccess())) {
      $("msg").textContent = "Click “Fill again” to continue (the browser needs your OK for this site).";
      return;
    }
    $("msg").textContent = "Resuming your application…";
    runFill(true);
  }
}
const autoSaveOn = async () => (await chrome.storage.local.get("va_autosave")).va_autosave === true;

// ─── Site access: one-time "Allow on job sites" (optional host permission) ──────
const ORIGINS = { origins: ["https://*/*", "http://*/*"] };
const hasAccess = () => chrome.permissions.contains(ORIGINS) as Promise<boolean>;
// Must be called directly inside a click handler (user gesture), before any await.
const requestAccess = () => chrome.permissions.request(ORIGINS) as Promise<boolean>;

// ─── Preferences: asked once in setup, kept locally AND in the account ─────────
type Prefs = { auto: boolean; autosave: boolean; allTabs: boolean; done: boolean };
async function localPrefs(): Promise<Prefs> {
  const v = await chrome.storage.local.get(["va_auto", "va_autosave", "va_panel_all_tabs", "va_setup_done"]);
  return { auto: v.va_auto !== false, autosave: v.va_autosave === true, allTabs: v.va_panel_all_tabs === true, done: v.va_setup_done === true };
}
async function applyPrefs(p: Prefs, toAccount: boolean) {
  await chrome.storage.local.set({ va_auto: p.auto, va_autosave: p.autosave, va_panel_all_tabs: p.allTabs, va_setup_done: p.done });
  chrome.runtime.sendMessage({ type: "VA_PANEL_MODE", allTabs: p.allTabs }).catch?.(() => {});
  if (toAccount) {
    const yn = (b: boolean) => (b ? "Yes" : "No");
    await saveProfileFields({ ext_autofill: yn(p.auto), ext_autosave: yn(p.autosave), ext_panel_all_tabs: yn(p.allTabs), ext_setup_done: "Yes" }).catch(() => {});
  }
}
/** Reinstalled / new computer: take the choices already saved in the account. */
async function prefsFromAccount(): Promise<Prefs | null> {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data } = await sb.from("applicant_profiles").select("fields").eq("user_id", u.user.id).maybeSingle();
  const f = (data?.fields ?? {}) as Record<string, string>;
  if (f.ext_setup_done !== "Yes") return null;
  return { auto: f.ext_autofill !== "No", autosave: f.ext_autosave === "Yes", allTabs: f.ext_panel_all_tabs === "Yes", done: true };
}
async function showSetup() {
  const p = await localPrefs();
  ($("s_auto") as HTMLInputElement).checked = p.auto;
  ($("s_save") as HTMLInputElement).checked = p.autosave;
  (document.querySelector(`input[name="s_panel"][value="${p.allTabs ? "all" : "tab"}"]`) as HTMLInputElement).checked = true;
  $("grantMsg").textContent = (await hasAccess()) ? "Allowed ✓" : "";
  show("setup", true);
  show("app", false);
}
const autoOn = async () => (await chrome.storage.local.get("va_auto")).va_auto !== false;

async function loadData() {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error("Not signed in.");
  const [profile, cv, answers] = await Promise.all([
    sb.from("applicant_profiles").select("fields").eq("user_id", u.user.id).maybeSingle(),
    sb.from("cvs").select("raw_json_data").eq("user_id", u.user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("saved_answers").select("question_text, answer").eq("user_id", u.user.id),
  ]);
  return {
    userId: u.user.id,
    payload: { profile: profile.data?.fields ?? {}, cv: cv.data?.raw_json_data ?? {}, answers: answers.data ?? [] },
  };
}

async function runFill(resuming = false) {
  if (!resuming) {
    $("msg").textContent = "";
    $("result").innerHTML = '<p class="muted">Filling…</p>';
  }
  try {
    const tab = await activeTab();
    const { payload } = await loadData();
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const report: Report = await chrome.tabs.sendMessage(tab.id, { type: "VA_FILL", payload, auto: await autoOn(), autoSave: await autoSaveOn() });
    render(report);
    saveJobState(tab.url, report);
    $("fill").textContent = "Fill again";
    if (resuming) $("msg").textContent = "Resumed: filled what was still empty.";
    markInProgress(tab).catch(() => {});
  } catch (e: any) {
    $("result").innerHTML = `<p class="muted">Could not fill this page: ${esc(e.message ?? String(e))}</p>`;
  }
}

async function saveProfileFields(values: Record<string, string>) {
  const { data: u } = await sb.auth.getUser();
  const { data: row } = await sb.from("applicant_profiles").select("fields").eq("user_id", u.user!.id).maybeSingle();
  const fields = { ...((row?.fields as Record<string, unknown>) ?? {}), ...values };
  return sb.from("applicant_profiles").upsert({ user_id: u.user!.id, fields, updated_at: new Date().toISOString() });
}

function render(r: Report) {
  const needs = r.needsYou;
  const missingHtml = r.missing.length
    ? `<div class="item"><span class="tag check">Missing from your profile</span>
        <p class="muted">Add these once to fill ${r.missing.length} more field(s) here and on future applications.</p>
        ${r.missing
          .map(
            (m) =>
              `<label class="muted">${esc(m.label)}</label><input data-missing="${esc(m.key)}" ${m.key === "date_of_birth" ? 'type="date"' : ""} />`,
          )
          .join("")}
        <button id="saveMissing">Save to my profile</button></div>`
    : "";
  const notes =
    (r.conflicts.length ? r.conflicts.map((c) => `<div class="item"><span class="tag legal">Check your details</span><div>${esc(c)}</div></div>`).join("") : "") +
    (r.inferred.length ? `<p class="muted">Worked out for you: ${r.inferred.map(esc).join(" · ")}</p>` : "");
  const items = needs
    .map((n: NeedsYou, i: number) => {
      const tag = n.kind === "legal" ? "Declaration: your answer" : n.kind === "check" ? "Check" : "Needs your answer";
      const box =
        n.kind === "check"
          ? ""
          : `<textarea rows="2" data-i="${i}" placeholder="Your answer (e.g. Yes / No)"></textarea><button data-save="${i}">Save answer</button>`;
      return `<div class="item"><span class="tag ${n.kind}">${tag}</span><div>${esc(n.label)}</div>${box}</div>`;
    })
    .join("");
  $("result").innerHTML =
    `<p><span class="ok">Filled ${r.filled.length} field${r.filled.length === 1 ? "" : "s"}</span> <span class="muted">· ${esc(r.platform)}</span></p>` +
    notes +
    missingHtml +
    (needs.length ? `<p class="muted">${needs.length} item(s) need you. Answers you save here are reused next time.</p>${items}` : "") +
    (needs.some((n) => n.kind === "question")
      ? `<button id="suggestAI">Suggest answers with AI (from your CV)</button><span id="aiMsg" class="muted"></span>`
      : "") +
    (needs.some((n) => n.kind !== "check") || r.missing.length ? `<button id="refill" class="primary">Fill again with my answers</button>` : "");
  document.getElementById("suggestAI")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const msg = $("aiMsg");
    btn.disabled = true;
    msg.textContent = " Thinking…";
    try {
      const { data: s } = await sb.auth.getSession();
      const tab = await activeTab();
      const idx = needs.map((n, i) => (n.kind === "question" ? i : -1)).filter((i) => i >= 0);
      const res = await fetch(`${APP_URL}/api/extension/suggest`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
        body: JSON.stringify({ questions: idx.map((i) => needs[i].label), job: tab.title ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      let n = 0;
      for (const sug of data.suggestions as { question: string; answer: string; reason: string }[]) {
        const i = needs.findIndex((x) => x.label === sug.question);
        const ta = $("result").querySelector<HTMLTextAreaElement>(`textarea[data-i="${i}"]`);
        if (!ta || /^not sure$/i.test(sug.answer)) continue;
        ta.value = sug.answer;
        ta.insertAdjacentHTML("afterend", `<p class="muted">AI suggestion: ${esc(sug.reason)}. Check it, then Save.</p>`);
        n++;
      }
      msg.textContent = ` ${n} suggestion(s) added. Review each and click Save answer.`;
    } catch (e: any) {
      msg.textContent = ` ${e.message ?? e}`;
      btn.disabled = false;
    }
  });
  document.getElementById("saveMissing")?.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const values: Record<string, string> = {};
    $("result").querySelectorAll<HTMLInputElement>("input[data-missing]").forEach((i) => {
      if (i.value.trim()) values[i.dataset.missing!] = i.value.trim();
    });
    if (!Object.keys(values).length) return;
    const { error } = await saveProfileFields(values);
    btn.textContent = error ? "Error: " + error.message : "Saved ✓ — click Fill again";
  });
  $("result").querySelectorAll<HTMLButtonElement>("button[data-save]").forEach((b) =>
    b.addEventListener("click", async () => {
      const i = Number(b.dataset.save);
      const answer = ($("result").querySelector(`textarea[data-i="${i}"]`) as HTMLTextAreaElement).value.trim();
      if (!answer) return;
      const { data: u } = await sb.auth.getUser();
      const key = questionKey(needs[i].label);
      const { error } = await sb.from("saved_answers").upsert(
        { user_id: u.user!.id, question_key: key, question_text: needs[i].label, answer, updated_at: new Date().toISOString() },
        { onConflict: "user_id,question_key" },
      );
      b.textContent = error ? "Error: " + error.message : "Saved ✓";
    }),
  );
  document.getElementById("refill")?.addEventListener("click", runFill);
}

/** First fill of a job's form → it appears in Applications as "In progress". */
async function markInProgress(tab: { url?: string; title?: string }) {
  const { data: u } = await sb.auth.getUser();
  const url = jobUrl(tab.url);
  if (!u.user || !url) return;
  const { data: existing } = await sb.from("job_applications").select("id, status").eq("user_id", u.user.id).eq("url", url).limit(1).maybeSingle();
  if (existing) {
    if (existing.status === "queued") await sb.from("job_applications").update({ status: "processing" }).eq("id", existing.id);
    return;
  }
  await sb.from("job_applications").insert({
    user_id: u.user.id,
    title: (tab.title ?? "Job application").replace(/\s*[-|–]\s*[^-|–]*careers?.*$/i, "").slice(0, 255),
    company: new URL(url).hostname.replace(/^www\./, ""),
    url,
    status: "processing",
    note: "Started with the VentureApply Assistant.",
  });
}

/** Read what you typed on the page and save it to your profile + saved answers. */
async function saveTyped() {
  const msg = $("msg");
  try {
    const tab = await activeTab();
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const got: Collected = await chrome.tabs.sendMessage(tab.id, { type: "VA_COLLECT" });
    const n = await saveCollected(got);
    msg.textContent = `Saved ${n.profile} profile detail(s) and ${n.answers} answer(s). They'll be filled for you next time.`;
  } catch (e: any) {
    msg.textContent = `Could not save: ${e.message ?? e}`;
  }
}

async function markSubmitted() {
  const tab = await activeTab();
  const { userId } = await loadData();
  const url = jobUrl(tab.url);
  const { data: existing } = await sb.from("job_applications").select("id").eq("user_id", userId).eq("url", url).limit(1).maybeSingle();
  const now = new Date().toISOString();
  const res = existing
    ? await sb.from("job_applications").update({ status: "submitted", applied_at: now }).eq("id", existing.id)
    : await sb.from("job_applications").insert({
        user_id: userId,
        title: (tab.title ?? "Job application").slice(0, 255),
        company: url ? new URL(url).hostname.replace(/^www\./, "") : "Unknown",
        url,
        status: "submitted",
        applied_at: now,
        note: "Marked as submitted from the VentureApply Assistant.",
      });
  $("msg").textContent = res.error ? `Could not save: ${res.error.message}` : "Saved to Applications as Applied.";
}

async function init() {
  const { data } = await sb.auth.getSession();
  const signedIn = !!data.session;
  show("login", !signedIn);
  show("app", signedIn);
  show("signout", signedIn);
  show("settingsBtn", signedIn);
  if (signedIn) {
    $("who").textContent = `Signed in as ${data.session!.user.email}`;
    let p = await localPrefs();
    if (!p.done) {
      const fromAccount = await prefsFromAccount();
      if (fromAccount) await applyPrefs((p = fromAccount), false);
    }
    if (!p.done) await showSetup();
  }
}

$("signin").addEventListener("click", async () => {
  $("loginMsg").textContent = "Signing in…";
  const { error } = await sb.auth.signInWithPassword({
    email: ($("email") as HTMLInputElement).value.trim(),
    password: ($("password") as HTMLInputElement).value,
  });
  $("loginMsg").textContent = error ? error.message : "";
  init();
});
$("signout").addEventListener("click", async () => {
  await sb.auth.signOut();
  init();
});
$("fill").addEventListener("click", () => {
  requestAccess().then((ok) => (ok ? runFill() : ($("result").innerHTML = '<p class="muted">The assistant needs your OK to fill forms on this site. Click Fill again and choose Allow.</p>')));
});
$("grant").addEventListener("click", () => {
  requestAccess().then((ok) => ($("grantMsg").textContent = ok ? "Allowed ✓" : "Not allowed. You can allow it later when you click Fill."));
});
$("saveSetup").addEventListener("click", async () => {
  const p: Prefs = {
    auto: ($("s_auto") as HTMLInputElement).checked,
    autosave: ($("s_save") as HTMLInputElement).checked,
    allTabs: (document.querySelector('input[name="s_panel"]:checked') as HTMLInputElement)?.value === "all",
    done: true,
  };
  await applyPrefs(p, true);
  show("setup", false);
  show("app", true);
  restoreTab();
});
$("settingsBtn").addEventListener("click", showSetup);
$("close").addEventListener("click", () => window.close());
$("submitted").addEventListener("click", markSubmitted);
$("collect").addEventListener("click", saveTyped);
// The content script fills each new step of a multi-page form and reports here.
chrome.runtime.onMessage.addListener(async (msg: any, sender: any) => {
  if (msg?.type !== "VA_REPORT" || !sender.tab) return;
  saveJobState(sender.tab.url, msg.report);
  const tab = await activeTab();
  if (tab.id === sender.tab.id) render(msg.report);
});
// Switching tabs shows that tab's last result.
chrome.tabs.onActivated.addListener(() => restoreTab(false));
init().then(restoreTab);
