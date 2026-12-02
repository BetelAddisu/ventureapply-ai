// Visa / relocation helpers shared by server and UI.

// Wording that says the employer sponsors a visa or helps people move.
// Kept strict: "relocation" alone also appears in unrelated text ("office relocation").
const RELOCATION_RE =
  /\b(visa sponsorship|sponsor(?:s|ed|ing)? (?:your |a |the |work )?visas?|visas? (?:support|sponsorship|assistance)|work permit (?:support|sponsorship|assistance)|relocation (?:support|package|assistance|bonus|budget|allowance|help)|relocation is (?:offered|provided|available|supported)|help(?:s)? (?:you )?relocate|we (?:will |can )?(?:help with|support) (?:your )?relocation)\b/gi;
// "No visa sponsorship", "we are unable to sponsor visas", "without relocation support"…
const NEGATION_RE = /\b(no|not|non|unable|cannot|can't|can not|won't|without|don't|doesn't|do not|does not)\b[^.!?\n]{0,40}$/i;

/** True when the job is from a visa-sponsorship feed or its text promises visa / relocation help. */
export function offersRelocation(source: string | null | undefined, text: string | null | undefined) {
  if (source === "arbeitnow") return true; // only the visa-sponsorship feed is used
  if (!text) return false;
  for (const m of text.matchAll(RELOCATION_RE)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 60), m.index);
    if (!NEGATION_RE.test(before)) return true;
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
