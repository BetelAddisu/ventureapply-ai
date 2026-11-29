// Background worker:
//  - Toolbar icon opens the side panel for THIS tab only (hidden on other tabs), unless the user
//    chose "keep the panel on all tabs".
//  - Opt-in autosave of what the applicant types, even while the panel is closed.
import { saveCollected } from "./sb";

declare const chrome: any;
const PANEL = "popup.html";

chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
chrome.runtime.onInstalled.addListener(() => chrome.sidePanel?.setOptions({ enabled: false }).catch(() => {}));

chrome.action.onClicked.addListener((tab: any) => {
  // Keep sidePanel.open() inside the click (user gesture): don't await before it.
  chrome.storage.local.get("va_panel_all_tabs").then(({ va_panel_all_tabs }: any) => {
    if (va_panel_all_tabs === true) chrome.sidePanel.setOptions({ enabled: true, path: PANEL });
  });
  chrome.sidePanel.setOptions({ tabId: tab.id, path: PANEL, enabled: true });
  chrome.sidePanel.open({ tabId: tab.id }).catch((e: unknown) => console.error("[panel]", e));
});

chrome.runtime.onMessage.addListener((msg: any) => {
  if (msg?.type === "VA_PANEL_MODE") {
    // Switching to "this tab only" hides the global panel on other tabs.
    chrome.sidePanel.setOptions({ enabled: msg.allTabs === true, path: PANEL });
  }
  if (msg?.type !== "VA_AUTOSAVE") return;
  chrome.storage.local.get("va_autosave").then(({ va_autosave }: any) => {
    if (va_autosave !== true) return; // opt-in only
    saveCollected(msg.data).catch((e) => console.warn("[autosave]", e?.message));
  });
});
