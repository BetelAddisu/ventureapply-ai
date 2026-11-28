// VentureApply Assistant — popup. Signs in with the user's VentureApply account (Supabase,
// public publishable key), loads ONLY their own profile/CV/answers (row-level security),
// injects the content script into the active tab on click, and saves new answers.
import { createClient } from "@supabase/supabase-js";
import type { NeedsYou, Report } from "./content";

declare const chrome: any;

const SUPABASE_URL = "https://kbnyuzkaqojydujotars.supabase.co";
const SUPABASE_KEY = "sb_publishable_5OfsCi8OhSTNQKDXt7Mp7Q_Bt3fhz9J"; // public by design
const APP_URL = "https://ventureapply-ai.vercel.app";

// Keep the session in extension storage (not shared with websites).
const storage = {
  getItem: async (k: string) => (await chrome.storage.local.get(k))[k] ?? null,
  setItem: async (k: string, v: string) => chrome.storage.local.set({ [k]: v }),
  removeItem: async (k: string) => chrome.storage.local.remove(k),
};
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab as { id: number; url?: string; title?: string };
}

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

async function runFill() {
  $("msg").textContent = "";
  $("result").innerHTML = '<p class="muted">Filling…</p>';
  try {
    const tab = await activeTab();
    const { payload } = await loadData();
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const report: Report = await chrome.tabs.sendMessage(tab.id, { type: "VA_FILL", payload });
    render(report);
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
      const key = needs[i].label.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
      const { error } = await sb.from("saved_answers").upsert(
        { user_id: u.user!.id, question_key: key, question_text: needs[i].label, answer, updated_at: new Date().toISOString() },
        { onConflict: "user_id,question_key" },
      );
      b.textContent = error ? "Error: " + error.message : "Saved ✓";
    }),
  );
  document.getElementById("refill")?.addEventListener("click", runFill);
}

async function markSubmitted() {
  const tab = await activeTab();
  const { userId } = await loadData();
  const url = tab.url ?? null;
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
  if (signedIn) $("who").textContent = `Signed in as ${data.session!.user.email}`;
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
$("fill").addEventListener("click", runFill);
$("submitted").addEventListener("click", markSubmitted);
init();
