// VentureApply Grant Assistant — popup. Sign in, choose a proposal, fill the open grant form,
// draft missing answers (saved back to the proposal), insert or copy answers into any field.
import { createClient } from "@supabase/supabase-js";
import type { FillPayload, FillReport, Unmatched } from "./content";

declare const chrome: any;

const SUPABASE_URL = "https://kbnyuzkaqojydujotars.supabase.co";
const SUPABASE_KEY = "sb_publishable_5OfsCi8OhSTNQKDXt7Mp7Q_Bt3fhz9J"; // public by design
const APP_URL = "https://ventureapply-ai.vercel.app";

const storage = {
  getItem: async (k: string) => (await chrome.storage.local.get(k))[k] ?? null,
  setItem: async (k: string, v: string) => chrome.storage.local.set({ [k]: v }),
  removeItem: async (k: string) => chrome.storage.local.remove(k),
};
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

type Proposal = {
  id: string;
  title: string;
  funder: string | null;
  project_id: string | null;
  questions: { id: string; text: string }[];
  answers: Record<string, { text: string }>;
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);
const msg = (t: string) => ($("msg").textContent = t);

let proposals: Proposal[] = [];
let project: Record<string, string> = {};
let drafted: { question: string; answer: string }[] = [];

const current = () => proposals.find((p) => p.id === ($("proposal") as HTMLSelectElement).value);
const answersOf = (p?: Proposal) =>
  p ? p.questions.map((q) => ({ question: q.text, answer: p.answers?.[q.id]?.text ?? "" })).filter((a) => a.answer.trim()) : [];

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) throw new Error("Open the grant application form in this tab first.");
  return tab;
}
async function send<T>(message: unknown): Promise<T> {
  const tab = await activeTab();
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  return chrome.tabs.sendMessage(tab.id, message);
}

// ─── Auth ───────────────────────────────────────────────────────────────────
async function start() {
  const { data } = await sb.auth.getSession();
  if (!data.session) {
    show("login", true);
    show("app", false);
    show("signout", false);
    return;
  }
  show("login", false);
  show("app", true);
  show("signout", true);
  $("who").textContent = `Signed in as ${data.session.user.email}`;
  await loadProposals();
}

$("signin").addEventListener("click", async () => {
  $("loginMsg").textContent = "Signing in…";
  const { error } = await sb.auth.signInWithPassword({
    email: ($("email") as HTMLInputElement).value.trim(),
    password: ($("password") as HTMLInputElement).value,
  });
  $("loginMsg").textContent = error ? error.message : "";
  if (!error) start();
});
$("signout").addEventListener("click", async () => {
  await sb.auth.signOut();
  start();
});

// ─── Proposals ──────────────────────────────────────────────────────────────
async function loadProposals() {
  const { data, error } = await sb
    .from("grant_proposals")
    .select("id, title, funder, project_id, questions, answers")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) return msg(error.message);
  proposals = (data ?? []) as Proposal[];
  const sel = $("proposal") as HTMLSelectElement;
  sel.innerHTML = proposals.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}${p.funder ? ` · ${esc(p.funder)}` : ""}</option>`).join("");
  show("noProposals", !proposals.length);
  show("proposal", proposals.length > 0);
  ($("fill") as HTMLButtonElement).disabled = !proposals.length;
  const { vg_last } = await chrome.storage.local.get("vg_last");
  if (vg_last && proposals.some((p) => p.id === vg_last)) sel.value = vg_last;
  await onProposalChange();
}

async function onProposalChange() {
  const p = current();
  drafted = [];
  $("result").innerHTML = "";
  project = {};
  if (p) chrome.storage.local.set({ vg_last: p.id });
  if (p?.project_id) {
    const { data } = await sb.from("grant_projects").select("fields").eq("id", p.project_id).maybeSingle();
    project = (data?.fields as Record<string, string>) ?? {};
  }
  renderAnswers();
}
$("proposal").addEventListener("change", onProposalChange);

function renderAnswers() {
  const list = [...answersOf(current()), ...drafted];
  $("answers").innerHTML = list.length
    ? list
        .map(
          (a, i) => `<div class="item"><p><b>${esc(a.question.slice(0, 160))}</b></p><div class="answer">${esc(a.answer)}</div>
          <div class="row"><button class="small" data-insert="${i}">Insert</button><button class="small" data-copy="${i}">Copy</button></div></div>`,
        )
        .join("")
    : `<p class="muted">No answers yet. Draft them in VentureApply → Proposals.</p>`;
  $("answers").querySelectorAll<HTMLButtonElement>("[data-insert]").forEach((b) =>
    b.addEventListener("click", () => insertText(list[Number(b.dataset.insert)].answer)),
  );
  $("answers").querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((b) =>
    b.addEventListener("click", () => copyText(list[Number(b.dataset.copy)].answer)),
  );
}

async function insertText(text: string) {
  try {
    const r = await send<{ ok: boolean; error?: string }>({ type: "VG_INSERT", text });
    msg(r?.ok ? "Inserted. Check it on the form." : (r?.error ?? "Could not insert."));
  } catch (e: any) {
    msg(e.message ?? String(e));
  }
}
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    msg("Copied. Paste it into the form (Ctrl+V).");
  } catch {
    msg("Copy was blocked. Select the text in the box and copy it.");
  }
}

// ─── Fill ───────────────────────────────────────────────────────────────────
$("fill").addEventListener("click", async () => {
  const p = current();
  if (!p) return;
  const btn = $("fill") as HTMLButtonElement;
  btn.disabled = true;
  msg("Filling…");
  try {
    const payload: FillPayload = { answers: [...answersOf(p), ...drafted], project };
    const report = await send<FillReport>({ type: "VG_FILL", payload });
    renderReport(report);
    msg("");
  } catch (e: any) {
    msg(e.message ?? String(e));
  } finally {
    btn.disabled = false;
  }
});

function renderReport(r: FillReport) {
  const fromProposal = r.filled.filter((f) => f.from === "proposal").length;
  const parts = [
    `<p class="ok">Filled ${r.filled.length} field${r.filled.length === 1 ? "" : "s"}${r.filled.length ? ` (${fromProposal} tailored answers, ${r.filled.length - fromProposal} from your project)` : ""}.</p>`,
  ];
  if (r.tooLong.length)
    parts.push(`<div class="item"><span class="tag warn">Too long for the field</span>${r.tooLong.map((l) => `<p>${esc(l)}</p>`).join("")}<p class="muted">Shorten the answer in VentureApply (Shorter / Fit the limit), then fill again.</p></div>`);
  if (r.skipped.length)
    parts.push(`<div class="item"><span class="tag warn">Yours to answer</span><p class="muted">Declarations, consents and certifications are never filled for you:</p>${r.skipped.slice(0, 6).map((l) => `<p>${esc(l)}</p>`).join("")}</div>`);
  if (r.unmatched.length) {
    parts.push(
      `<div class="item"><span class="tag">Needs an answer</span>${r.unmatched.map((u) => `<p>${esc(u.label.slice(0, 200))}${u.limit ? ` <span class="muted">(${u.limit} ${u.unit})</span>` : ""}</p>`).join("")}
      <button id="draftMissing" class="primary">Draft these with AI from my project</button>
      <p class="muted">Drafts are saved to this proposal in VentureApply. Check them before you submit.</p></div>`,
    );
  }
  if (r.editors) parts.push(`<p class="muted">This page has embedded editors or frames. If a field was not filled, click into it and use Insert or Copy below.</p>`);
  $("result").innerHTML = parts.join("");
  $("draftMissing")?.addEventListener("click", () => draftMissing(r.unmatched));
}

async function draftMissing(items: Unmatched[]) {
  const p = current();
  if (!p) return;
  const btn = $("draftMissing") as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = "Drafting…";
  try {
    const { data } = await sb.auth.getSession();
    const res = await fetch(`${APP_URL}/api/extension/grant-draft`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ proposal_id: p.id, questions: items.slice(0, 8).map((u) => ({ text: u.label, limit: u.limit, unit: u.unit })) }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
    drafted = [...drafted, ...(body.answers ?? []).map((a: any) => ({ question: String(a.text), answer: String(a.answer) }))];
    renderAnswers();
    msg(
      `Drafted ${body.answers?.length ?? 0} answers${body.saved ? " and saved them to the proposal" : " (not all could be saved to the proposal: it may be full, so copy what you need)"}. Press Fill this page again to put them in, then check each one.`,
    );
    btn.textContent = "Drafted";
  } catch (e: any) {
    msg(e.message ?? String(e));
    btn.disabled = false;
    btn.textContent = "Draft these with AI from my project";
  }
}

start();
