// Background worker: batch apply + opt-in autosave of what the applicant types on application forms,
// even while the popup is closed.
import { saveCollected } from "./sb";
import { runBatch } from "./batch";

declare const chrome: any;

chrome.runtime.onMessage.addListener((msg: any) => {
  if (msg?.type === "VA_BATCH_START") {
    runBatch().catch((e) => chrome.storage.local.set({ va_batch: { running: false, items: [], error: e?.message ?? String(e) } }));
    return;
  }
  if (msg?.type !== "VA_AUTOSAVE") return;
  chrome.storage.local.get("va_autosave").then(({ va_autosave }: any) => {
    if (va_autosave !== true) return; // opt-in only
    saveCollected(msg.data).catch((e) => console.warn("[autosave]", e?.message));
  });
});
