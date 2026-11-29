// Clicking the toolbar icon opens the side panel (stays open while you fill the form).
declare const chrome: any;
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((e: unknown) => console.error(e));
