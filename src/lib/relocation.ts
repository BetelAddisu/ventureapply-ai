// Visa / relocation helpers shared by server and UI.

// Wording that says the employer sponsors a visa or helps people move.
// Kept strict: "relocation" alone also appears in unrelated text ("office relocation").
const RELOCATION_RE =
  /\b(visa sponsorship|sponsor(?:s|ed|ing)? (?:your |a |the |work )?visas?|visas? (?:support|sponsorship|assistance)|work permit (?:support|sponsorship|assistance)|relocation (?:support|package|assistance|bonus|budget|allowance|help)|relocation is (?:offered|provided|available|supported)|help(?:s)? (?:you )?relocate|we (?:will |can )?(?:help with|support) (?:your )?relocation)\b/gi;
// Negation close by in the same clause (punctuation, "and" and "but" end a clause):
// before: "No visa sponsorship", "we are unable to sponsor visas", "without relocation support"
const NEG_BEFORE_RE = /\b(no|not|unable to|cannot|can't|can not|won't|without|don't|doesn't|do not|does not)\b[^.,;:!?\n]{0,15}$/i;
// after: "Visa sponsorship is not available", "Relocation support: not provided", "... unavailable"
const NEG_AFTER_RE = /^[^.,;!?\n]{0,25}\b(not|unavailable|none|n\/a)\b/i;

/** True when the job is from a visa-sponsorship feed or its text promises visa / relocation help. */
export function offersRelocation(source: string | null | undefined, text: string | null | undefined) {
  if (source === "arbeitnow") return true; // only the visa-sponsorship feed is used
  if (!text) return false;
  for (const m of text.matchAll(RELOCATION_RE)) {
    const at = m.index ?? 0;
    // "and" / "but" also start a new clause: "no dress code and we offer visa sponsorship".
    const before = text.slice(Math.max(0, at - 60), at).split(/\b(?:and|but|while)\b/i).pop() ?? "";
    const after = text.slice(at + m[0].length, at + m[0].length + 40);
    if (!NEG_BEFORE_RE.test(before) && !NEG_AFTER_RE.test(after)) return true;
  }
  return false;
}

/**
 * Relocation job boards that have no free feed we may use (checked 2026-12-02).
 * Shown as links so users can search them directly.
 */
export const RELOCATION_BOARDS: { name: string; url: string; note: string }[] = [
  { name: "Jaabz", url: "https://jaabz.com/", note: "Visa-sponsored jobs worldwide" },
  { name: "visasponsor.jobs", url: "https://visasponsor.jobs/", note: "Jobs with visa sponsorship" },
  { name: "Relocate.me", url: "https://relocate.me/", note: "Tech jobs with relocation packages" },
  { name: "Landing.jobs", url: "https://landing.jobs/", note: "Tech jobs in Europe, many with relocation" },
  { name: "Japan Dev", url: "https://japan-dev.com/japan-jobs-relocation", note: "Japan jobs with relocation support" },
  { name: "TokyoDev", url: "https://www.tokyodev.com/", note: "Developer jobs in Japan" },
  { name: "VanHack", url: "https://vanhack.com/movetocanada", note: "Tech jobs with a move to Canada" },
  { name: "Work in Lithuania", url: "https://workinlithuania.com/", note: "Jobs in Lithuania for international talent" },
  { name: "AIESEC Global Talent", url: "https://aiesec.org/", note: "Paid professional internships abroad (18–30)" },
  { name: "SEEK", url: "https://www.seek.com.au/", note: "Australia's main job board" },
];
