// Free, deterministic inference (no AI): fill gaps in the applicant profile from what we
// already know, and spot details that disagree. Everything inferred is reported to the user.

type Country = { name: string; dial: string; cities: string[] };

// Dial codes and main cities for the countries users pick most (extend as needed).
export const COUNTRY_DATA: Country[] = [
  { name: "Ethiopia", dial: "+251", cities: ["addis ababa", "adama", "bahir dar", "hawassa", "mekelle", "dire dawa", "gondar"] },
  { name: "Kenya", dial: "+254", cities: ["nairobi", "mombasa", "kisumu", "nakuru"] },
  { name: "Uganda", dial: "+256", cities: ["kampala", "entebbe", "gulu"] },
  { name: "Rwanda", dial: "+250", cities: ["kigali"] },
  { name: "Tanzania", dial: "+255", cities: ["dar es salaam", "dodoma", "arusha"] },
  { name: "Somalia", dial: "+252", cities: ["mogadishu", "hargeisa"] },
  { name: "South Sudan", dial: "+211", cities: ["juba"] },
  { name: "Sudan", dial: "+249", cities: ["khartoum"] },
  { name: "Nigeria", dial: "+234", cities: ["lagos", "abuja", "ibadan", "kano", "port harcourt"] },
  { name: "Ghana", dial: "+233", cities: ["accra", "kumasi"] },
  { name: "Senegal", dial: "+221", cities: ["dakar"] },
  { name: "Egypt", dial: "+20", cities: ["cairo", "alexandria"] },
  { name: "South Africa", dial: "+27", cities: ["johannesburg", "cape town", "pretoria", "durban"] },
  { name: "Zimbabwe", dial: "+263", cities: ["harare", "bulawayo"] },
  { name: "Zambia", dial: "+260", cities: ["lusaka"] },
  { name: "Mozambique", dial: "+258", cities: ["maputo"] },
  { name: "Morocco", dial: "+212", cities: ["rabat", "casablanca"] },
  { name: "United Kingdom", dial: "+44", cities: ["london", "manchester", "edinburgh", "birmingham"] },
  { name: "United States", dial: "+1", cities: ["new york", "washington", "san francisco", "boston", "chicago", "seattle", "los angeles"] },
  { name: "Canada", dial: "+1", cities: ["toronto", "montreal", "vancouver", "ottawa"] },
  { name: "Germany", dial: "+49", cities: ["berlin", "bonn", "munich", "hamburg", "frankfurt"] },
  { name: "France", dial: "+33", cities: ["paris", "lyon"] },
  { name: "Netherlands", dial: "+31", cities: ["amsterdam", "the hague", "rotterdam"] },
  { name: "Switzerland", dial: "+41", cities: ["geneva", "zurich", "bern", "lausanne"] },
  { name: "Italy", dial: "+39", cities: ["rome", "milan"] },
  { name: "Spain", dial: "+34", cities: ["madrid", "barcelona"] },
  { name: "Ireland", dial: "+353", cities: ["dublin"] },
  { name: "Sweden", dial: "+46", cities: ["stockholm"] },
  { name: "Denmark", dial: "+45", cities: ["copenhagen"] },
  { name: "Austria", dial: "+43", cities: ["vienna"] },
  { name: "India", dial: "+91", cities: ["new delhi", "delhi", "mumbai", "bangalore", "bengaluru"] },
  { name: "United Arab Emirates", dial: "+971", cities: ["dubai", "abu dhabi"] },
  { name: "Thailand", dial: "+66", cities: ["bangkok"] },
  { name: "Lebanon", dial: "+961", cities: ["beirut"] },
  { name: "Australia", dial: "+61", cities: ["sydney", "melbourne", "canberra"] },
];

const byName = (n?: string) => COUNTRY_DATA.find((c) => c.name.toLowerCase() === (n ?? "").trim().toLowerCase());
const byCity = (city?: string) => {
  const c = (city ?? "").toLowerCase();
  return c ? COUNTRY_DATA.find((x) => x.cities.some((name) => c.includes(name))) : undefined;
};
/** Longest matching dial code at the start of an international number. */
export function splitPhone(raw?: string, fallbackCountry?: Country): { code?: string; national?: string; country?: Country } {
  if (!raw) return {};
  let s = raw.replace(/[^\d+]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (s.startsWith("+")) {
    const hits = COUNTRY_DATA.filter((c) => s.startsWith(c.dial)).sort((a, b) => b.dial.length - a.dial.length);
    const c = hits[0];
    if (c) return { code: c.dial, national: s.slice(c.dial.length).replace(/^0/, ""), country: c };
    return { national: s.replace(/^\+/, "") };
  }
  // Local number: use the residence country's code, drop the trunk 0 ("0941…" → "941…").
  return { code: fallbackCountry?.dial, national: s.replace(/^0/, ""), country: fallbackCountry };
}

function yearsFromCv(cv: any): number | undefined {
  const now = new Date().getFullYear();
  const spans = (cv?.experiences ?? [])
    .map((e: any) => {
      const ys = String(e.period ?? "").match(/(19|20)\d{2}/g)?.map(Number) ?? [];
      const present = /present|current|now/i.test(e.period ?? "");
      if (!ys.length) return null;
      return [Math.min(...ys), present ? now : Math.max(...ys)] as [number, number];
    })
    .filter(Boolean) as [number, number][];
  if (!spans.length) return undefined;
  // Merge overlapping periods, then add them up.
  spans.sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [s, e] = spans[0];
  for (const [a, b] of spans.slice(1)) {
    if (a <= e) e = Math.max(e, b);
    else {
      total += e - s;
      [s, e] = [a, b];
    }
  }
  total += e - s;
  return total > 0 ? total : undefined;
}

function educationFromCv(cv: any): string | undefined {
  const t = (cv?.education ?? []).map((e: any) => `${e.degree ?? ""}`).join(" ").toLowerCase();
  if (/ph\.?d|doctor/.test(t)) return "Doctorate";
  if (/master|\bm\.?sc\b|\bm\.?a\b|\bmba\b|\bmph\b|\bllm\b/.test(t)) return "Master's";
  if (/bachelor|\bb\.?sc\b|\bb\.?a\b|\bbeng\b|\bllb\b/.test(t)) return "Bachelor's";
  if (/diploma|certificate/.test(t)) return "Diploma";
  return undefined;
}

export type Enriched = {
  p: Record<string, any>;
  inferred: string[]; // human-readable notes, shown in the popup
  conflicts: string[];
};

export function enrich(profile: Record<string, any>, cv: any): Enriched {
  const p: Record<string, any> = { ...profile };
  const inferred: string[] = [];
  const conflicts: string[] = [];
  const note = (key: string, value: unknown, why: string) => {
    if (value === undefined || value === "" || p[key]) return;
    p[key] = String(value);
    inferred.push(`${why}`);
  };

  // Names / contact from the CV when the profile is empty.
  const [first, ...rest] = String(cv?.profile?.name ?? "").trim().split(/\s+/);
  note("legal_first_name", first, "First name taken from your CV");
  note("legal_last_name", rest.join(" "), "Last name taken from your CV");
  note("email", cv?.profile?.email, "Email taken from your CV");
  note("phone", cv?.profile?.phone, "Phone taken from your CV");

  // "Addis Ababa, Ethiopia" typed into City → split.
  const loc = String(p.city || cv?.profile?.location || "");
  if (loc.includes(",")) {
    const parts = loc.split(",").map((x) => x.trim()).filter(Boolean);
    const maybeCountry = byName(parts[parts.length - 1]);
    if (maybeCountry) {
      p.city = parts.slice(0, -1).join(", ");
      note("country_of_residence", maybeCountry.name, `Country "${maybeCountry.name}" taken from your location`);
    } else if (!profile.city) note("city", parts[0], "City taken from your CV location");
  } else if (!p.city && loc) note("city", loc, "City taken from your CV location");

  const cityCountry = byCity(p.city);
  const phoneParts0 = splitPhone(p.phone);
  note("country_of_residence", cityCountry?.name, `Country "${cityCountry?.name}" worked out from your city (${p.city})`);
  note("country_of_residence", phoneParts0.country?.name, `Country "${phoneParts0.country?.name}" worked out from your phone code`);

  const residence = byName(p.country_of_residence);
  if (cityCountry && residence && cityCountry.name !== residence.name) {
    conflicts.push(`Your city (${p.city}) is in ${cityCountry.name}, but your country of residence is ${residence.name}.`);
  }

  // Phone → country code + local number (for forms with a separate code picker).
  const ph = splitPhone(p.phone, residence ?? cityCountry);
  if (ph.code) {
    p.phone_country_code = ph.code;
    p.phone_country_name = ph.country?.name ?? residence?.name;
    p.phone_national = ph.national;
  }

  const yrs = yearsFromCv(cv);
  note("years_experience", yrs, `About ${yrs} years of experience, counted from your CV`);
  const edu = educationFromCv(cv);
  note("highest_education", edu, `Highest education "${edu}", from your CV`);

  return { p, inferred, conflicts };
}
