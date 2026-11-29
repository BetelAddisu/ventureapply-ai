// Background worker: opens the side panel on icon click, and (when the applicant opted in)
// saves what they type on application forms, even while the panel is closed.
import { saveCollected } from "./sb";

declare const chrome: any;
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch((e: unknown) => console.error(e));

chrome.runtime.onMessage.addListener((msg: any) => {
  if (msg?.type !== "VA_AUTOSAVE") return;
  chrome.storage.local.get("va_autosave").then(({ va_autosave }: any) => {
    if (va_autosave !== true) return; // opt-in only
    saveCollected(msg.data).catch((e) => console.warn("[autosave]", e?.message));
  });
});
