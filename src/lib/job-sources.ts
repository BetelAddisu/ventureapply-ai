// Free, key-less job sources (verified reachable 2026-11-28):
//  - ReliefWeb jobs RSS  — UN agencies, NGOs, international organisations
//  - UN Careers RSS      — UN Secretariat
//  - Greenhouse / Ashby  — public job boards of a curated company list
// Each returns NormalizedJob[] and never throws (errors are logged, [] returned).

export type WorkType = "any" | "remote" | "hybrid" | "onsite";

export type NormalizedJob = {
  job_title: string;
  company: string;
  job_description: string;
  url: string | null;
  salary_range: string | null;
  location: string | null;
  source: string;
};

const UA = "Mozilla/5.0 (compatible; VentureApply/1.0; +https://ventureapply.ai)";

async function getText(url: string, ms = 12_000, retry = true): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, application/json;q=0.9, */*;q=0.8" },
      signal: AbortSignal.timeout(ms),
    });
    // ReliefWeb occasionally answers 406/429 to back-to-back requests: retry once.
    if ((res.status === 406 || res.status === 429) && retry) {
      await new Promise((r) => setTimeout(r, 1500));
      return getText(url, Math.min(ms, 5_000), false);
    }
    if (!res.ok) {
      console.error(`[sources] ${url} → HTTP ${res.status}`);
      return null;
    }
    return await res.text();
  } catch (e: any) {
    console.error(`[sources] ${url} failed: ${e.message}`);
    return null;
  }
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#8211;/g, "–")
    .replace(/&amp;/g, "&");
const stripTags = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (xml: string, name: string) =>
  [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map((m) => decode(m[1]).trim());

/** All words of the query appear in the text (case-insensitive). */
function matchesQuery(text: string, query: string) {
  const t = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .every((w) => t.includes(w));
}

// Location text rarely names the country ("San Francisco, CA", "London"), so match
// a country by its common names and main cities. Keys are lower-case country names.
const COUNTRY_ALIASES: Record<string, string[]> = {
  "united states": ["united states", "usa", "u.s.", " us", "us-", "us ", "san francisco", "new york", "seattle", "austin", "boston", "chicago", "los angeles", "denver", "washington", "atlanta", "miami", "remote - us", "remote, us"],
  "united kingdom": ["united kingdom", " uk", "uk ", "u.k.", "england", "london", "manchester", "edinburgh", "scotland"],
  germany: ["germany", "deutschland", "berlin", "munich", "münchen", "cologne", "köln", "stuttgart", "düsseldorf", "hamburg", "frankfurt", "bonn"],
  netherlands: ["netherlands", "amsterdam", "schiphol", "eindhoven", "utrecht", "the hague", "rotterdam"],
  france: ["france", "paris", "lyon"],
  ireland: ["ireland", "dublin"],
  spain: ["spain", "madrid", "barcelona"],
  sweden: ["sweden", "stockholm"],
  switzerland: ["switzerland", "zurich", "zürich", "geneva", "lausanne"],
  canada: ["canada", "toronto", "vancouver", "montreal", "ottawa"],
  australia: ["australia", "sydney", "melbourne"],
  india: ["india", "bangalore", "bengaluru", "mumbai", "delhi", "hyderabad", "pune"],
  "united arab emirates": ["united arab emirates", "uae", "dubai", "abu dhabi"],
  "south africa": ["south africa", "cape town", "johannesburg", "pretoria"],
  kenya: ["kenya", "nairobi"],
  nigeria: ["nigeria", "lagos", "abuja"],
  ethiopia: ["ethiopia", "addis ababa"],
  rwanda: ["rwanda", "kigali"],
  egypt: ["egypt", "cairo"],
  ghana: ["ghana", "accra"],
  uganda: ["uganda", "kampala", "entebbe"],
};

/** True when the location text points to the country (names, abbreviations, main cities, US state codes). */
export function locationInCountry(loc: string, country: string) {
  const l = ` ${loc.toLowerCase()} `;
  const c = country.toLowerCase();
  if (l.includes(c)) return true;
  if (c === "united states" && /,\s*[A-Z]{2}\b/.test(loc)) return true; // "Austin, TX"
  return (COUNTRY_ALIASES[c] ?? []).some((a) => l.includes(a));
}

const looksRemote = (s: string) => /\b(remote|home[- ]based|anywhere|work from home)\b/i.test(s);

function workTypeOk(workType: WorkType, locationText: string) {
  if (workType === "remote") return looksRemote(locationText);
  if (workType === "onsite") return !looksRemote(locationText);
  return true; // any / hybrid: these feeds rarely say "hybrid", so don't filter
}

// ─── ReliefWeb (RSS; the JSON API now needs an approved appname) ────────────

export async function searchReliefWeb(query: string, country?: string, workType: WorkType = "any") {
  const q = country ? `${query} ${country}` : query;
  const xml = await getText(`https://reliefweb.int/jobs/rss.xml?search=${encodeURIComponent(q)}`, 7_000);
  if (!xml) return [];
  const jobs: NormalizedJob[] = [];
  for (const item of tag(xml, "item")) {
    const title = tag(item, "title")[0];
    const link = tag(item, "link")[0];
    const cats = tag(item, "category"); // [country, organisation, theme..., "Job"]
    const jobCountry = cats[0] ?? null;
    const org = cats[1] ?? "ReliefWeb";
    const desc = stripTags(tag(item, "description")[0] ?? "");
    if (!title || !link) continue;
    if (country && jobCountry && !locationInCountry(jobCountry, country)) continue;
    if (!workTypeOk(workType, `${jobCountry ?? ""} ${desc.slice(0, 400)}`)) continue;
    jobs.push({
      job_title: title.slice(0, 255),
      company: org.slice(0, 255),
      job_description: desc.slice(0, 8000),
      url: link,
      salary_range: null,
      location: jobCountry,
      source: "reliefweb",
    });
  }
  return jobs.slice(0, 25);
}

// ─── UN Careers (RSS of all open Secretariat jobs) ────────────────────────

// Duty station → country for the filter. Unknown stations are kept only when
// no country is chosen.
const DUTY_STATIONS: Record<string, string> = {
  "NEW YORK": "United States", WASHINGTON: "United States", GENEVA: "Switzerland",
  VIENNA: "Austria", NAIROBI: "Kenya", "ADDIS ABABA": "Ethiopia", ENTEBBE: "Uganda",
  KAMPALA: "Uganda", KIGALI: "Rwanda", ABUJA: "Nigeria", ACCRA: "Ghana", CAIRO: "Egypt",
  PRETORIA: "South Africa", JOHANNESBURG: "South Africa", DAKAR: "Senegal", PARIS: "France",
  BONN: "Germany", "THE HAGUE": "Netherlands", MADRID: "Spain", LONDON: "United Kingdom",
  "NEW DELHI": "India", "ABU DHABI": "United Arab Emirates", DUBAI: "United Arab Emirates",
  MONTREAL: "Canada", TORONTO: "Canada", BANGKOK: "Thailand", BEIRUT: "Lebanon", ROME: "Italy",
  COPENHAGEN: "Denmark", STOCKHOLM: "Sweden", SANTIAGO: "Chile", BRINDISI: "Italy",
};

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export async function searchUnCareers(query: string, country?: string, workType: WorkType = "any") {
  const xml = await getText("https://careers.un.org/jobfeed", 9_000);
  if (!xml) return [];
  const jobs: NormalizedJob[] = [];
  for (const item of tag(xml, "item")) {
    const title = tag(item, "title")[0];
    const link = tag(item, "link")[0];
    const desc = stripTags(tag(item, "description")[0] ?? "");
    if (!title || !link || !matchesQuery(`${title} ${desc}`, query)) continue;
    const station = desc.match(/Duty Station\s*:\s*([A-Za-z ,.'-]+?)\s+Staffing/i)?.[1]?.trim() ?? "";
    const office = desc.match(/Department\/Office\s*:\s*(.+?)\s+Duty Station/)?.[1]?.trim() ?? "United Nations";
    const deadline = desc.match(/Deadline\s*:\s*([0-9/]+)/)?.[1];
    const stationCountry = DUTY_STATIONS[station.toUpperCase()];
    if (country && !locationInCountry(`${station} ${stationCountry ?? ""}`, country)) continue;
    if (!workTypeOk(workType, `${station} ${desc.slice(0, 400)}`)) continue;
    const loc = station ? `${titleCase(station)}${stationCountry ? `, ${stationCountry}` : ""}` : null;
    const niceTitle = title === title.toUpperCase() ? titleCase(title) : title;
    jobs.push({
      job_title: niceTitle.slice(0, 255),
      company: office.slice(0, 255),
      job_description: `${desc}${deadline ? ` Deadline: ${deadline}.` : ""}`.slice(0, 8000),
      url: link,
      salary_range: null,
      location: loc,
      source: "un_careers",
    });
  }
  return jobs.slice(0, 25);
}

// ─── Company boards (Greenhouse + Ashby, public, no key) ──────────────────

// Curated, verified-reachable boards. Add a board token here to include a company.
const GREENHOUSE_BOARDS = [
  "airbnb", "stripe", "figma", "duolingo", "mozilla", "wikimedia", "gitlab", "dropbox", "reddit",
  "discord", "coinbase", "databricks", "cloudflare", "twilio", "asana", "khanacademy",
  "moniepoint", "jumia", "canonical",
];
const ASHBY_BOARDS = ["openai", "notion", "andela", "ramp"];

function boardLocationOk(loc: string, remote: boolean, country?: string, workType: WorkType = "any") {
  if (workType === "remote" && !remote) return false;
  if (workType === "onsite" && remote) return false;
  if (!country) return true;
  return locationInCountry(loc, country) || (remote && /\b(anywhere|worldwide|global)\b/i.test(loc));
}

export async function searchCompanyBoards(query: string, country?: string, workType: WorkType = "any") {
  const gh = GREENHOUSE_BOARDS.map(async (board) => {
    const txt = await getText(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs`, 8_000);
    if (!txt) return [];
    try {
      const jobs: any[] = JSON.parse(txt).jobs ?? [];
      return jobs
        .filter((j) => matchesQuery(j.title ?? "", query))
        .filter((j) => {
          const loc = j.location?.name ?? "";
          return boardLocationOk(loc, looksRemote(loc), country, workType);
        })
        .slice(0, 5)
        .map<NormalizedJob>((j) => ({
          job_title: String(j.title).slice(0, 255),
          company: String(j.company_name ?? titleCase(board)).slice(0, 255),
          job_description: `${j.title} at ${j.company_name ?? board}. Location: ${j.location?.name ?? "n/a"}.`,
          url: j.absolute_url ?? null,
          salary_range: null,
          location: j.location?.name ?? null,
          source: "greenhouse",
        }));
    } catch {
      return [];
    }
  });
  const ashby = ASHBY_BOARDS.map(async (board) => {
    const txt = await getText(`https://api.ashbyhq.com/posting-api/job-board/${board}`, 8_000);
    if (!txt) return [];
    try {
      const jobs: any[] = JSON.parse(txt).jobs ?? [];
      return jobs
        .filter((j) => j.isListed !== false && matchesQuery(j.title ?? "", query))
        .filter((j) => {
          const loc = [j.location, ...(j.secondaryLocations ?? []).map((s: any) => s.location)].join(" ");
          return boardLocationOk(loc, !!j.isRemote || j.workplaceType === "Remote", country, workType);
        })
        .slice(0, 5)
        .map<NormalizedJob>((j) => ({
          job_title: String(j.title).trim().slice(0, 255),
          company: board === "openai" ? "OpenAI" : titleCase(board),
          job_description: String(j.descriptionPlain ?? j.title).slice(0, 8000),
          url: j.jobUrl ?? j.applyUrl ?? null,
          salary_range: null,
          location: j.location ?? null,
          source: "ashby",
        }));
    } catch {
      return [];
    }
  });
  return (await Promise.all([...gh, ...ashby])).flat().slice(0, 40);
}

// ─── Arbeitnow (free public API, visa-sponsorship jobs, mostly Europe) ──────
// Terms (in the API's own response): free, "please do not abuse", link back to
// arbeitnow.com. The feed has no keyword or country search, so we download it at
// most once an hour per server instance and filter here. Each job is credited
// "via Arbeitnow" in the UI and links to its arbeitnow.com page.
const ARBEITNOW_URL = "https://www.arbeitnow.com/api/job-board-api?visa_sponsorship=true";
const ARBEITNOW_PAGES = 2; // ~600 newest jobs
let arbeitnowCache: { at: number; jobs: any[] } | null = null;

async function arbeitnowFeed(): Promise<any[]> {
  if (arbeitnowCache && Date.now() - arbeitnowCache.at < 60 * 60 * 1000) return arbeitnowCache.jobs;
  const jobs: any[] = [];
  for (let page = 1; page <= ARBEITNOW_PAGES; page++) {
    const txt = await getText(`${ARBEITNOW_URL}&page=${page}`, 8_000, false);
    if (!txt) break;
    try {
      const d = JSON.parse(txt);
      jobs.push(...(d.data ?? []));
      if (!d.links?.next) break;
    } catch {
      break;
    }
  }
  if (jobs.length) arbeitnowCache = { at: Date.now(), jobs };
  return jobs.length ? jobs : (arbeitnowCache?.jobs ?? []);
}

export async function searchArbeitnowVisa(query: string, country?: string, workType: WorkType = "any") {
  const feed = await arbeitnowFeed();
  return feed
    .filter((j) => j.title && j.url)
    .filter((j) => matchesQuery(`${j.title ?? ""} ${(j.tags ?? []).join(" ")}`, query))
    .filter((j) => {
      const loc = String(j.location ?? "");
      return boardLocationOk(loc, !!j.remote || looksRemote(loc), country, workType);
    })
    .slice(0, 20)
    .map<NormalizedJob>((j) => ({
      job_title: String(j.title).trim().slice(0, 255),
      company: String(j.company_name ?? "Arbeitnow").slice(0, 255),
      job_description: `Visa sponsorship offered (listed on Arbeitnow). ${stripTags(decode(String(j.description ?? "")))}`.slice(0, 8000),
      url: j.url ?? null,
      salary_range: null,
      location: j.remote && !looksRemote(String(j.location ?? "")) ? `${j.location ?? ""} (remote)`.trim() : (j.location ?? null),
      source: "arbeitnow",
    }));
}
