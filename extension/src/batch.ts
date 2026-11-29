// Batch apply (background worker): open the user's Saved jobs one by one in background tabs,
// sign in with a saved login when the page asks, fill the form, mark the job In progress.
// Never submits. Skips pages with a CAPTCHA ("Needs you").
import { jobUrl, sb } from "./sb";

declare const chrome: any;
const APP_URL = "https://ventureapply-ai.vercel.app";
const MAX = 10;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type BatchItem = { title: string; url: string; status: "waiting" | "filling" | "filled" | "needs_you" | "failed"; note?: string; tabId?: number; filled?: number };
export type BatchState = { running: boolean; items: BatchItem[]; startedAt: number };

const setState = (st: BatchState) => chrome.storage.local.set({ va_batch: st });

function waitComplete(tabId: number, timeout = 30_000) {
  return new Promise<void>((resolve) => {
    const done = () => {
      chrome.tabs.onUpdated.removeListener(on);
      clearTimeout(t);
      resolve();
    };
    const on = (id: number, info: any) => id === tabId && info.status === "complete" && done();
    const t = setTimeout(done, timeout);
    chrome.tabs.onUpdated.addListener(on);
  });
}

async function inject(tabId: number) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
}

export async function runBatch() {
  const { data: s } = await sb.auth.getSession();
  if (!s.session) throw new Error("Not signed in.");
  const uid = s.session.user.id;
  const token = s.session.access_token;
  const [apps, profile, cv, answers, prefs] = await Promise.all([
    sb.from("job_applications").select("id, title, url").eq("user_id", uid).eq("status", "queued").not("url", "is", null).order("created_at").limit(MAX),
    sb.from("applicant_profiles").select("fields").eq("user_id", uid).maybeSingle(),
    sb.from("cvs").select("raw_json_data").eq("user_id", uid).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("saved_answers").select("question_text, answer").eq("user_id", uid),
    chrome.storage.local.get(["va_autosave"]),
  ]);
  const payload = { profile: profile.data?.fields ?? {}, cv: cv.data?.raw_json_data ?? {}, answers: answers.data ?? [] };
  const st: BatchState = {
    running: true,
    startedAt: Date.now(),
    items: (apps.data ?? []).map((a: any) => ({ title: a.title, url: a.url, status: "waiting" as const, id: a.id })),
  };
  await setState(st);

  for (let i = 0; i < st.items.length; i++) {
    const it = st.items[i] as BatchItem & { id: string };
    chrome.action.setBadgeText({ text: `${i + 1}/${st.items.length}` });
    it.status = "filling";
    await setState(st);
    try {
      const tab = await chrome.tabs.create({ url: it.url, active: false });
      it.tabId = tab.id;
      await waitComplete(tab.id);
      await sleep(1500);
      await inject(tab.id);
      let info = await chrome.tabs.sendMessage(tab.id, { type: "VA_LOGIN_INFO" });
      if (info?.captcha) {
        it.status = "needs_you";
        it.note = "CAPTCHA on the page: open the tab and continue yourself.";
        continue;
      }
      if (info?.login) {
        const r = await fetch(`${APP_URL}/api/extension/logins?host=${encodeURIComponent(info.host)}`, { headers: { authorization: `Bearer ${token}` } });
        const cred = await r.json().catch(() => ({}));
        if (!cred.found) {
          it.status = "needs_you";
          it.note = `Sign-in needed on ${info.host}. Sign in once and choose "Save this login".`;
          continue;
        }
        await chrome.tabs.sendMessage(tab.id, { type: "VA_LOGIN_FILL", username: cred.username, password: cred.password, submit: true });
        await waitComplete(tab.id, 20_000);
        await sleep(2000);
        await inject(tab.id);
        info = await chrome.tabs.sendMessage(tab.id, { type: "VA_LOGIN_INFO" });
        if (info?.login || info?.captcha) {
          it.status = "needs_you";
          it.note = info.captcha ? "CAPTCHA after sign-in: continue yourself." : "Sign-in didn't go through: check the saved login.";
          continue;
        }
      }
      const report = await chrome.tabs.sendMessage(tab.id, { type: "VA_FILL", payload, auto: true, autoSave: prefs.va_autosave === true });
      const finalTab = await chrome.tabs.get(tab.id);
      await chrome.storage.local.set({ [`va_job_${jobUrl(finalTab.url) ?? "none"}`]: { report, at: Date.now() } });
      await sb.from("job_applications").update({ status: "processing" }).eq("id", it.id);
      it.status = "filled";
      it.filled = report?.filled?.length ?? 0;
      it.note = report?.needsYou?.length ? `${report.needsYou.length} item(s) need you.` : "Ready for your review.";
    } catch (e: any) {
      it.status = "failed";
      it.note = e?.message ?? String(e);
    } finally {
      await setState(st);
    }
  }
  st.running = false;
  await setState(st);
  chrome.action.setBadgeText({ text: "✓" });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 60_000);
}
