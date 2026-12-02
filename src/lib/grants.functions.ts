// Grant finder (PRD 03, step G1): read a project → search free grant databases → AI fit ranking.
// Three separate calls so each stays short and the page can show progress. Nothing is stored yet (G2).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAIText } from "@/lib/ai.router";
import { searchEuFunding, searchGrantsGov, type Grant } from "@/lib/grant-sources";
import { curatedGrants } from "@/lib/grant-programmes";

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
  try {
    return JSON.parse(clean) as T;
  } catch {
    // Some models add prose around the JSON (which may itself contain brackets):
    // try each "{" / "[" in turn up to the last closing bracket.
    const end = Math.max(clean.lastIndexOf("}"), clean.lastIndexOf("]"));
    for (let i = 0; i < clean.length && i < end; i++) {
      if (clean[i] !== "{" && clean[i] !== "[") continue;
      try {
        return JSON.parse(clean.slice(i, end + 1)) as T;
      } catch {
        /* try the next bracket */
      }
    }
    throw new Error("No JSON in the AI reply");
  }
}

/** The ranking reply should be an array, but models sometimes wrap it: {"results":[...]}. */
function asArray(v: unknown): any[] {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") {
    const inner = Object.values(v).find(Array.isArray);
    if (inner) return inner as any[];
  }
  return [];
}

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);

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
- keywords: 3 to 5 short English search phrases (1-3 words each) in the words FUNDERS use for their
  themes, not product features: e.g. "youth employment", "digital skills", "entrepreneurship",
  "workforce development", "solar energy", "smallholder farmers". Start with the broadest theme.
  No country names, no brand names, no generic words like "project" or "platform".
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
    for (let i = 0; out.length < 36 && lists.some((l) => i < l.length); i++) {
      for (const l of lists) {
        const g = l[i];
        if (!g || seen.has(g.id)) continue;
        seen.add(g.id);
        out.push(g);
      }
    }
    // Plus the hand-picked programmes for African founders (small list, always included; the AI ranks them).
    const curated = curatedGrants();
    console.log(`[grants] keywords=${JSON.stringify(data.keywords)} databases=${Math.min(out.length, 36)} curated=${curated.length}`);
    return [...out.slice(0, 36), ...curated];
  });

// ─── 3. Rank by fit with the AI ─────────────────────────────────────────────
export const rankGrants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { profile: ProjectProfile; grants: Grant[] }) => {
    const p: any = d?.profile ?? {};
    const profile: ProjectProfile = {
      title: str(p.title, 200),
      summary: str(p.summary, 1000),
      sector: str(p.sector, 200),
      countries: str(p.countries, 300),
      stage: str(p.stage, 50),
      organisation_type: str(p.organisation_type, 100),
      funding_needed: str(p.funding_needed, 100),
      keywords: (Array.isArray(p.keywords) ? p.keywords : []).map((k: unknown) => str(k, 60)).slice(0, 5),
    };
    // Hand-picked programmes come from the server's own list, never from the client.
    const curated = new Map(curatedGrants().map((g) => [g.id, g]));
    const sent: any[] = Array.isArray(d?.grants) ? d.grants : [];
    const curatedIds = [...new Set(sent.map((g) => String(g?.id ?? "")).filter((id) => curated.has(id)))];
    const fromList = curatedIds.map((id) => curated.get(id)!);
    const grants: Grant[] = sent.filter((g) => !String(g?.id ?? "").startsWith("cur:")).slice(0, 40).map((g: any) => ({
      id: str(g?.id, 200),
      title: str(g?.title, 400),
      funder: str(g?.funder, 200),
      source: g?.source === "eu" ? "eu" : "grants_gov",
      deadline: g?.deadline ? str(g.deadline, 10) : null,
      amount: g?.amount ? str(g.amount, 100) : null,
      eligibility: g?.eligibility ? str(g.eligibility, 600) : null,
      description: str(g?.description, 1500),
      // Only links to the two sources' own sites are shown.
      url: /^https:\/\/(www\.grants\.gov|ec\.europa\.eu)\//.test(String(g?.url ?? "")) ? str(g.url, 500) : "",
    }));
    return { profile, grants: [...grants.filter((g) => g.id && g.title && g.url), ...fromList] };
  })
  .handler(async ({ data }): Promise<RankedGrant[]> => {
    if (!data.grants.length) return [];
    const p = data.profile;
    const system = `You match funding calls to a project. Be strict and honest.
Return ONLY a JSON array, no markdown: [{"id":"","score":0,"why":"","eligibility_note":""}]
- One entry per call listed, same ids.
- score 0-100: how well the call's topic and target fit the project. Unrelated topic = below 20.
- why: one short plain sentence (max 20 words) on the fit or the mismatch.
- eligibility_note: a short warning if the call looks limited to applicants the project may not be
  (e.g. "US organisations only", "EU-based consortium required", "universities only"), else "".
- Check the project's country, organisation type and stage against each call's eligibility text
  (e.g. age limits, "Ethiopia", "sub-Saharan Africa", "women-led"); a clear mismatch = score below 30.
- Never invent requirements that are not in the text.`;
    const project =
      `Project: ${p.title}\n${p.summary}\nSector: ${p.sector}\nCountries: ${p.countries}\nStage: ${p.stage}\n` +
      `Organisation: ${p.organisation_type}\nFunding needed: ${p.funding_needed}`;
    const describe = (g: Grant) =>
      `[${g.id}] ${g.title} | ${g.funder} | ${g.window ?? `deadline ${g.deadline ?? "n/a"}`} | ${g.amount ?? ""}\n` +
      `Eligibility: ${(g.eligibility ?? "see call").slice(0, 220)}\nAbout: ${g.description.slice(0, 280)}`;
    // Batches of 20 in parallel: each prompt stays small enough for every provider's limits
    // (Groq's free tier counts input + max tokens per minute) and its answer can't be cut off.
    const batches: Grant[][] = [];
    for (let i = 0; i < data.grants.length; i += 20) batches.push(data.grants.slice(i, i + 20));
    type Score = { id: string; score: number; why: string; eligibility_note?: string };
    const results = await Promise.all(
      batches.map(async (batch): Promise<Score[]> => {
        try {
          const prompt = `${project}\n\nCalls:\n\n${batch.map(describe).join("\n\n")}`;
          return asArray(parseJson(await callAIText(prompt, system, { maxOutputTokens: 2048 })));
        } catch (e: any) {
          console.error("[grants] ranking batch failed:", e?.message);
          return [];
        }
      }),
    );
    const scores = results.flat();
    const byId = new Map(scores.filter((s) => s && typeof s === "object").map((s) => [String(s.id), s]));
    return data.grants
      .map((g) => {
        const s = byId.get(g.id);
        return {
          ...g,
          score: Math.max(0, Math.min(100, Math.round(Number(s?.score ?? 0)))),
          why: s ? String(s.why ?? "") : "Not ranked: the AI was unavailable. Check the call yourself.",
          eligibility_note: s?.eligibility_note ? String(s.eligibility_note) : null,
        };
      })
      .sort((a, b) => b.score - a.score);
  });
