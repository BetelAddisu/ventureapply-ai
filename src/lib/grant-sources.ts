// Free grant databases (checked 2026-12-02, no key needed):
//  - Grants.gov search2 + fetchOpportunity (US federal; some open to non-US organisations)
//  - EU Funding & Tenders portal search API (Horizon Europe and other EU programmes)
// Each returns Grant[] and never throws (errors are logged, [] returned).

export type Grant = {
  id: string; // "gg:<id>", "eu:<identifier>" or "cur:<programme id>"
  title: string;
  funder: string;
  source: "grants_gov" | "eu" | "curated";
  deadline: string | null; // ISO date (yyyy-mm-dd) or null when open-ended / unknown
  amount: string | null;
  eligibility: string | null;
  description: string; // plain text, trimmed
  url: string;
  // Hand-picked programmes only (src/lib/grant-programmes.ts):
  window?: string; // "Usually Jan – Mar"
  open_now?: boolean;
  note?: string | null;
};

const UA = "Mozilla/5.0 (compatible; VentureApply/1.0; +https://ventureapply-ai.vercel.app)";
const stripTags = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;|&mdash;/g, "–")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

async function postJson(url: string, body: BodyInit, headers: Record<string, string>, ms = 12_000): Promise<any | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "User-Agent": UA, Accept: "application/json", ...headers },
      body,
      signal: AbortSignal.timeout(ms),
    });
    if (!res.ok) {
      console.error(`[grants] ${url} → HTTP ${res.status}`);
      return null;
    }
    return await res.json();
  } catch (e: any) {
    console.error(`[grants] ${url} failed: ${e.message}`);
    return null;
  }
}

const usd = (n: string | number | null | undefined) => {
  const v = Number(n);
  return v > 0 ? `$${v.toLocaleString("en-US")}` : null;
};

// ─── Grants.gov ─────────────────────────────────────────────────────────────
const GG = "https://api.grants.gov/v1/api";

/** "09/29/2029" → "2029-09-29" */
const mdyToIso = (s: string | undefined) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s ?? "");
  return m ? `${m[3]}-${m[1]}-${m[2]}` : null;
};

export async function searchGrantsGov(keyword: string, rows = 15): Promise<Grant[]> {
  const d = await postJson(
    `${GG}/search2`,
    JSON.stringify({ rows, keyword, oppStatuses: "forecasted|posted" }),
    { "Content-Type": "application/json" },
  );
  const hits: any[] = d?.data?.oppHits ?? [];
  // Details (amount, eligibility, description) for each hit, in parallel.
  const details = await Promise.all(
    hits.map((h) =>
      postJson(`${GG}/fetchOpportunity`, JSON.stringify({ opportunityId: Number(h.id) }), { "Content-Type": "application/json" }, 8_000),
    ),
  );
  return hits.map((h, i) => {
    const s = details[i]?.data?.synopsis ?? details[i]?.data?.forecast ?? {};
    const lo = usd(s.awardFloor);
    const hi = usd(s.awardCeiling);
    const types = (s.applicantTypes ?? []).map((t: any) => t.description).filter(Boolean);
    return {
      id: `gg:${h.id}`,
      title: stripTags(String(h.title ?? "")),
      funder: String(h.agency ?? h.agencyName ?? h.agencyCode ?? "US government").trim(),
      source: "grants_gov" as const,
      deadline: mdyToIso(h.closeDate),
      amount: lo && hi && lo !== hi ? `${lo} – ${hi}` : (hi ?? lo),
      eligibility: [types.join("; "), s.applicantEligibilityDesc].filter(Boolean).join(". ").slice(0, 600) || null,
      description: stripTags(String(s.synopsisDesc ?? s.forecastDesc ?? "")).slice(0, 1500),
      url: `https://www.grants.gov/search-results-detail/${h.id}`,
    };
  });
}

// ─── EU Funding & Tenders portal ────────────────────────────────────────────
const EU_URL = "https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=SEDIA";
// type 1 = tender, 2 = call for proposals topic, 8 = cascade funding; status 31094501 = forthcoming, 31094502 = open
const EU_QUERY = { bool: { must: [{ terms: { type: ["1", "2", "8"] } }, { terms: { status: ["31094501", "31094502"] } }] } };
const first = (v: any) => (Array.isArray(v) ? v[0] : v);

export async function searchEuFunding(keyword: string, rows = 15): Promise<Grant[]> {
  const form = new FormData();
  form.append("query", new Blob([JSON.stringify(EU_QUERY)], { type: "application/json" }));
  form.append("languages", new Blob([JSON.stringify(["en"])], { type: "application/json" }));
  const d = await postJson(`${EU_URL}&text=${encodeURIComponent(keyword)}&pageSize=${rows * 4}&pageNumber=1`, form, {});
  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set<string>();
  const out: Grant[] = [];
  // Many calls stay marked "open" after their last deadline, hence the larger page and the date filter below.
  for (const r of d?.results ?? []) {
    const m = r.metadata ?? {};
    const ident = String(first(m.identifier) ?? r.reference ?? "");
    // Topics come with a link to a JSON data file: link to the portal page instead.
    let url = String(r.url ?? first(m.url) ?? "");
    if (/\.json($|\?)/i.test(url)) {
      url = ident ? `https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/${encodeURIComponent(ident)}` : "";
    }
    if (!url || seen.has(url)) continue; // the API repeats one call once per language/version
    seen.add(url);
    // Next deadline that is still in the future (calls can have several cut-off dates).
    const deadlines: string[] = (m.deadlineDate ?? []).map((x: string) => String(x).slice(0, 10)).sort();
    const next = deadlines.find((x) => x >= today) ?? null;
    if (deadlines.length && !next) continue; // all deadlines passed
    const title = stripTags(String(first(m.title) ?? first(m.callTitle) ?? r.summary ?? ""));
    if (!title) continue;
    out.push({
      id: `eu:${ident || url}`,
      title: ident ? `${title} (${ident})` : title,
      funder: "European Commission",
      source: "eu",
      deadline: next,
      amount: null, // budget is in a nested JSON field that varies per programme: shown on the call page
      eligibility: null,
      description: stripTags(String(first(m.description) ?? r.content ?? r.summary ?? "")).slice(0, 1500),
      url,
    });
    if (out.length >= rows) break;
  }
  return out;
}
