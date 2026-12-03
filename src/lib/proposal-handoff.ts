// Find Grants → Proposals hand-off ("Tailor a proposal"), kept in sessionStorage (too long for a URL).
export const HANDOFF_KEY = "va-proposal-call";
export type CallHandoff = { title: string; funder: string; deadline: string; url: string; text: string };

export function storeHandoff(h: CallHandoff) {
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(h));
    return true;
  } catch {
    return false;
  }
}

export function takeHandoff(): CallHandoff | null {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(HANDOFF_KEY);
    const h = JSON.parse(raw);
    const s = (v: unknown) => String(v ?? "");
    return { title: s(h.title), funder: s(h.funder), deadline: s(h.deadline), url: s(h.url), text: s(h.text) };
  } catch {
    return null;
  }
}
