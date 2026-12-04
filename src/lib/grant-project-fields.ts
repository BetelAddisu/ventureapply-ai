// Grant project profile (PRD 04 P1): the facts a user writes once and reuses in every proposal.
// Stored in grant_projects.fields (jsonb). Single source of truth for the page, the AI extraction,
// proposal drafting (P2) and the Grant Assistant extension (P3).

export type ProjectFieldDef = {
  key: string;
  label: string;
  long?: boolean; // textarea
  placeholder?: string;
  help?: string;
};

export type ProjectSection = { id: string; title: string; desc: string; fields: ProjectFieldDef[] };

export const PROJECT_SECTIONS: ProjectSection[] = [
  {
    id: "org",
    title: "Organisation",
    desc: "Asked on almost every application form.",
    fields: [
      { key: "org_name", label: "Organisation or business name" },
      { key: "country", label: "Country of registration", placeholder: "Ethiopia" },
      { key: "operating_countries", label: "Countries where you work", placeholder: "Ethiopia, Kenya" },
      { key: "legal_form", label: "Legal form", placeholder: "PLC, NGO, sole proprietor, not yet registered…" },
      { key: "registration_number", label: "Registration number" },
      { key: "year_founded", label: "Year founded" },
      { key: "website", label: "Website" },
      { key: "team_size", label: "Team size (full-time / part-time)" },
      { key: "stage", label: "Stage", placeholder: "idea, prototype, pilot, early revenue, scaling" },
      { key: "sector", label: "Sector", placeholder: "edtech, agriculture, clean energy…" },
      { key: "leadership_diversity", label: "Women / youth in ownership or leadership", placeholder: "e.g. founder is a woman under 35; 60% women staff" },
    ],
  },
  {
    id: "team",
    title: "Team",
    desc: "Short bios. Funders back people as much as ideas.",
    fields: [
      { key: "founders", label: "Founders and key team", long: true, placeholder: "Name, role, 2–3 lines on relevant experience. One person per paragraph." },
      { key: "advisors", label: "Advisors, board or mentors", long: true },
    ],
  },
  {
    id: "story",
    title: "Problem, solution and market",
    desc: "Use real figures with their source where you can.",
    fields: [
      { key: "one_liner", label: "One-sentence description", placeholder: "We help … to … by …" },
      { key: "problem", label: "Problem", long: true, help: "Who has the problem, how big is it (with a source), why it matters now." },
      { key: "solution", label: "Solution", long: true, help: "What you do and how it works." },
      { key: "innovation", label: "What is new or different", long: true },
      { key: "beneficiaries", label: "Customers / beneficiaries", long: true, help: "Who you serve, how many, where." },
      { key: "market", label: "Market size and competitors", long: true },
      { key: "business_model", label: "Business model and pricing", long: true, help: "Who pays, how much, how you make money or sustain the work." },
    ],
  },
  {
    id: "progress",
    title: "Traction and impact",
    desc: "Numbers with dates make the strongest answers.",
    fields: [
      { key: "traction", label: "Traction so far", long: true, placeholder: "e.g. 1,200 users by Nov 2026; revenue $3,000/month; pilot with …" },
      { key: "impact", label: "Impact and theory of change", long: true, help: "Activities → results → long-term change." },
      { key: "indicators", label: "Impact indicators", long: true, placeholder: "Indicator — baseline → target by date (source). One per line." },
      { key: "gender_inclusion", label: "Gender, youth and inclusion", long: true },
      { key: "environment", label: "Environmental / climate effects", long: true },
      { key: "awards_partners", label: "Awards, partners and press", long: true },
    ],
  },
  {
    id: "money",
    title: "Money and plan",
    desc: "Sized to the grant later, in each proposal.",
    fields: [
      { key: "funding_raised", label: "Funding raised so far", long: true, placeholder: "Source, amount, type (grant, prize, equity, loan), year." },
      { key: "funding_needed", label: "Funding needed", placeholder: "e.g. $50,000 over 12 months" },
      { key: "use_of_funds", label: "Use of funds / main budget lines", long: true },
      { key: "milestones", label: "Milestones for the next 12–24 months", long: true },
      { key: "risks", label: "Main risks and how you handle them", long: true },
      { key: "sustainability", label: "Sustainability after the grant", long: true },
    ],
  },
  {
    id: "links",
    title: "Links",
    desc: "Things forms often ask you to attach or link.",
    fields: [
      { key: "deck_url", label: "Pitch deck link" },
      { key: "video_url", label: "Pitch video link" },
      { key: "contact", label: "Contact person, email and phone" },
    ],
  },
];

export const PROJECT_FIELDS = PROJECT_SECTIONS.flatMap((s) => s.fields);
export const PROJECT_KEYS = PROJECT_FIELDS.map((f) => f.key);
export type ProjectFields = Record<string, string>;

/** Keep only known keys with string values, trimmed and size-limited. */
export function cleanProjectFields(input: unknown): ProjectFields {
  const out: ProjectFields = {};
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  for (const f of PROJECT_FIELDS) {
    const v = src[f.key];
    if (typeof v === "string" && v.trim()) out[f.key] = v.trim().slice(0, f.long ? 6000 : 500);
  }
  return out;
}

/** The project as plain text for AI prompts (only filled fields). */
export function projectAsText(name: string, fields: ProjectFields) {
  const lines = [`Project: ${name}`];
  for (const s of PROJECT_SECTIONS) {
    const filled = s.fields.filter((f) => fields[f.key]);
    if (!filled.length) continue;
    lines.push(`\n## ${s.title}`);
    for (const f of filled) lines.push(`${f.label}: ${fields[f.key]}`);
  }
  return lines.join("\n");
}

export const filledCount = (fields: ProjectFields) => PROJECT_KEYS.filter((k) => fields[k]).length;
