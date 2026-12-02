// Grant finder (PRD 03, step G1): read a project → search free grant databases → AI fit ranking.
// Three separate calls so each stays short and the page can show progress. Nothing is stored yet (G2).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAIText } from "@/lib/ai.router";
import { searchEuFunding, searchGrantsGov, type Grant } from "@/lib/grant-sources";

export type { Grant };

export type ProjectProfile = {
  title: string;
  summary: string;
  sector: string;
  countries: string;
  stage: string;
  organisation_type: string;
  funding_needed: string;
  keywords: string[]; // 3–5 short search phrases
};

export type RankedGrant = Grant & { score: number; why: string; eligibility_note: string | null };

function parseJson<T>(raw: string): T {
  const clean = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  // Some models add a sentence before the JSON: take the outermost object/array.
  const start = clean.search(/[[{]/);
  const end = Math.max(clean.lastIndexOf("}"), clean.lastIndexOf("]"));
  return JSON.parse(start >= 0 && end > start ? clean.slice(start, end + 1) : clean) as T;
}

// ─── 1. Read the project document ───────────────────────────────────────────
export const analyzeProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { text: string }) => {
    const text = String(d.text ?? "").trim();
    if (text.length < 80) throw new Error("Please add a bit more about the project (at least a few sentences).");
    return { text: text.slice(0, 20_000) };
  })
  .handler(async ({ data }) => {
    const system = `You read project documents (concept notes, pitches, proposals) for a grant search.
Return ONLY a JSON object, no markdown:
{"title":"","summary":"","sector":"","countries":"","stage":"","organisation_type":"","funding_needed":"","keywords":[]}
Rules:
- summary: 2-3 plain sentences on what the project does and for whom.
- stage: one of "idea", "pilot", "early revenue", "scaling", "research", or "" if unclear.
- organisation_type: e.g. "startup", "NGO / non-profit", "university", "social enterprise", "individual", or "".
- countries: where the project works, comma-separated.
- funding_needed: amount and currency if stated, else "".
- keywords: 3 to 5 short English search phrases (1-3 words each) a grant database would match,
  e.g. "solar energy", "smallholder farmers", "digital skills". No country names, no generic words like "project".
- Use only what the document says. Use "" when something is not stated. Never invent facts.`;
    const raw = await callAIText(`Project document:\n\n${data.text}`, system, { maxOutputTokens: 1024 });
    let p: ProjectProfile;
    try {
      p = parseJson<ProjectProfile>(raw);
    } catch {
      throw new Error("Could not read the project. Please try again, or paste a shorter text.");
    }
    const keywords = (Array.isArray(p.keywords) ? p.keywords : [])
      .map((k) => String(k).trim())
      .filter(Boolean)
      .slice(0, 5);
    if (!keywords.length) throw new Error("Could not find search words in the project. Add a sentence on what it does.");
    const s = (v: unknown) => String(v ?? "").trim();
    return {
      title: s(p.title),
      summary: s(p.summary),
      sector: s(p.sector),
      countries: s(p.countries),
      stage: s(p.stage),
      organisation_type: s(p.organisation_type),
      funding_needed: s(p.funding_needed),
      keywords,
    } satisfies ProjectProfile;
  });

// ─── 2. Search the grant databases ──────────────────────────────────────────
export const searchGrants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { keywords: string[] }) => ({
    keywords: (d.keywords ?? []).map((k) => String(k).trim().slice(0, 60)).filter(Boolean).slice(0, 4),
  }))
  .handler(async ({ data }) => {
    if (!data.keywords.length) throw new Error("Add at least one search word.");
    const lists = await Promise.all(
      data.keywords.flatMap((k) => [searchGrantsGov(k, 8), searchEuFunding(k, 8)]),
    );
    // Interleave so every keyword and source is represented, then de-duplicate.
    const out: Grant[] = [];
    const seen = new Set<string>();
    for (let i = 0; out.length < 40 && lists.some((l) => i < l.length); i++) {
      for (const l of lists) {
        const g = l[i];
        if (!g || seen.has(g.id)) continue;
        seen.add(g.id);
        out.push(g);
      }
    }
    console.log(`[grants] keywords=${JSON.stringify(data.keywords)} candidates=${out.length}`);
    return out.slice(0, 40);
  });

// ─── 3. Rank by fit with the AI ─────────────────────────────────────────────
export const rankGrants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { profile: ProjectProfile; grants: Grant[] }) => ({
    profile: d.profile,
    grants: (d.grants ?? []).slice(0, 40),
  }))
  .handler(async ({ data }): Promise<RankedGrant[]> => {
    if (!data.grants.length) return [];
    const p = data.profile;
    const list = data.grants
      .map(
        (g) =>
          `[${g.id}] ${g.title} | ${g.funder} | deadline ${g.deadline ?? "n/a"} | ${g.amount ?? ""}\n` +
          `Eligibility: ${(g.eligibility ?? "see call").slice(0, 250)}\nAbout: ${g.description.slice(0, 350)}`,
      )
      .join("\n\n");
    const system = `You match funding calls to a project. Be strict and honest.
Return ONLY a JSON array, no markdown: [{"id":"","score":0,"why":"","eligibility_note":""}]
- One entry per call listed, same ids.
- score 0-100: how well the call's topic and target fit the project. Unrelated topic = below 20.
- why: one short plain sentence (max 20 words) on the fit or the mismatch.
- eligibility_note: a short warning if the call looks limited to applicants the project may not be
  (e.g. "US organisations only", "EU-based consortium required", "universities only"), else "".
- Never invent requirements that are not in the text.`;
    const prompt =
      `Project: ${p.title}\n${p.summary}\nSector: ${p.sector}\nCountries: ${p.countries}\nStage: ${p.stage}\n` +
      `Organisation: ${p.organisation_type}\nFunding needed: ${p.funding_needed}\n\nCalls:\n\n${list}`;
    let scores: { id: string; score: number; why: string; eligibility_note?: string }[] = [];
    try {
      scores = parseJson(await callAIText(prompt, system, { maxOutputTokens: 4096 }));
    } catch (e: any) {
      console.error("[grants] ranking failed:", e?.message);
    }
    const byId = new Map(scores.map((s) => [String(s.id), s]));
    return data.grants
      .map((g) => {
        const s = byId.get(g.id);
        return {
          ...g,
          score: Math.max(0, Math.min(100, Math.round(Number(s?.score ?? 0)))),
          why: String(s?.why ?? (scores.length ? "" : "Not ranked: the AI was unavailable. Check the call yourself.")),
          eligibility_note: s?.eligibility_note ? String(s.eligibility_note) : null,
        };
      })
      .sort((a, b) => b.score - a.score);
  });
