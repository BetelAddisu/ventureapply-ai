// Background worker: opt-in autosave of what the applicant types on application forms,
// even while the popup is closed.
import { saveCollected } from "./sb";

declare const chrome: any;

chrome.runtime.onMessage.addListener((msg: any) => {
  if (msg?.type !== "VA_AUTOSAVE") return;
  chrome.storage.local.get("va_autosave").then(({ va_autosave }: any) => {
    if (va_autosave !== true) return; // opt-in only
    saveCollected(msg.data).catch((e) => console.warn("[autosave]", e?.message));
  });
});
