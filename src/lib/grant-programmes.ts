// Hand-picked funding programmes for early-stage African founders (grant finder G2).
// Researched 2026-12-02: docs/research/grant-funders-2026-12.md. Review about twice a year:
// check each programme still runs, its amount, window and link. "unconfirmed" = not seen on the
// funder's own page. Months are 1–12; a window may wrap the year end (e.g. [12, 1]).
import type { Grant } from "@/lib/grant-sources";

export type Programme = {
  id: string;
  name: string;
  funder: string;
  kind: string; // Grant, Prize, Fellowship, Accelerator, Credits…
  amount: string;
  eligibility: string;
  themes: string;
  window: [number, number] | null; // usual application months, null = rolling / thematic calls
  windowText: string;
  url: string;
  note?: string; // eligibility warning or open question shown to users
};

export const PROGRAMMES_REVIEWED = "2026-12-02";

export const PROGRAMMES: Programme[] = [
  { id: "tef", name: "Tony Elumelu Foundation Entrepreneurship Programme", funder: "Tony Elumelu Foundation", kind: "Grant + training", amount: "$5,000 seed (non-refundable)", eligibility: "Founders 18+ with a business 0–3 years old, or an idea; all 54 African countries", themes: "any sector, entrepreneurship", window: [1, 3], windowText: "Usually 1 Jan – 1 Mar", url: "https://www.tonyelumelufoundation.org" },
  { id: "abh", name: "Africa's Business Heroes", funder: "Jack Ma Foundation", kind: "Prize", amount: "$1.5M pool; top prize $300,000", eligibility: "African citizens or residents with a registered business in Africa and at least 3 years of traction", themes: "any sector, impact, growth", window: [3, 5], windowText: "Usually Mar – May", url: "https://www.africabusinessheroes.org" },
  { id: "anzisha", name: "Anzisha Venture Building Fellowship", funder: "African Leadership Academy / Mastercard Foundation", kind: "Fellowship + prize", amount: "$50,000 shared pool", eligibility: "African founders aged 15–22 with a running venture", themes: "youth entrepreneurship", window: [9, 11], windowText: "Usually late Sep – Nov", url: "https://anzishaprize.org" },
  { id: "raeng", name: "Africa Prize for Engineering Innovation", funder: "Royal Academy of Engineering", kind: "Prize + training", amount: "£50,000 for the winner", eligibility: "Individuals or small teams in sub-Saharan Africa with an engineering innovation", themes: "engineering, technology, climate, health, energy", window: [7, 9], windowText: "Usually mid-Jul – Sep", url: "https://africaprize.raeng.org.uk" },
  { id: "cartier", name: "Cartier Women's Initiative", funder: "Cartier", kind: "Prize + fellowship", amount: "Up to $150,000 (unconfirmed)", eligibility: "Women-led impact businesses, any country", themes: "women founders, social and environmental impact", window: [4, 6], windowText: "Usually Apr – Jun", url: "https://www.cartierwomensinitiative.com" },
  { id: "gsma", name: "GSMA Innovation Fund", funder: "GSMA (funded by UK FCDO)", kind: "Grant", amount: "£100,000–200,000, with 25% match", eligibility: "For-profit small and medium companies in low and middle-income countries", themes: "mobile technology, AI, financial health, climate resilience", window: null, windowText: "Thematic rounds (AI financial-health round closes 17 Dec 2026)", url: "https://www.gsma.com/solutions-and-impact/connectivity-for-good/mobile-for-development/gsma-innovation-fund/" },
  { id: "unicef", name: "UNICEF Venture Fund", funder: "UNICEF", kind: "Equity-free investment", amount: "Up to $100,000", eligibility: "Open-source, frontier-technology startups in UNICEF programme countries", themes: "technology for children, climate, health, education, blockchain, AI", window: null, windowText: "Thematic calls", url: "https://www.unicef.org/innovation/venturefund" },
  { id: "echoing", name: "Echoing Green Fellowship", funder: "Echoing Green", kind: "Fellowship", amount: "Stipend and support (amount unconfirmed)", eligibility: "Social entrepreneurs 18+, any country, early stage", themes: "social enterprise, justice, any sector", window: [8, 10], windowText: "Usually Aug – Oct", url: "https://echoinggreen.org/apply" },
  { id: "react", name: "REACT 2.0 Ethiopia", funder: "AECF with Sida", kind: "Matching grant", amount: "Up to $400,000, 1:1 match (unconfirmed)", eligibility: "Early-stage companies in Ethiopia", themes: "solar energy, productive use of energy, agriculture", window: null, windowText: "Competition; deadline 31 Dec 2026 per one listing (unconfirmed)", url: "https://www.aecfafrica.org/approach/our-programmes/renewable-energy/react-2-0-ethiopia/" },
  { id: "gif", name: "Global Innovation Fund", funder: "Global Innovation Fund", kind: "Grant, loan or equity", amount: "$50,000 – $15M", eligibility: "Any organisation type with an innovation that can reduce poverty at scale", themes: "poverty, development innovation, any sector", window: null, windowText: "Rolling (2026 status unconfirmed)", url: "https://www.globalinnovation.fund" },
  { id: "mcf-edtech", name: "Mastercard Foundation EdTech Fellowship, Ethiopia", funder: "Mastercard Foundation with Reach for Change", kind: "Grant + support", amount: "$60,000 equity-free", eligibility: "Edtech companies incorporated in Ethiopia, Ethiopian (co-)owner, operating 2+ years", themes: "education technology, youth, skills", window: [12, 1], windowText: "Usually Dec – Jan", url: "https://mastercardfdn.org/en/where-we-work/ethiopia/", note: "The 2026 cohort was announced as the last; a new round is unconfirmed" },
  { id: "google", name: "Google for Startups Accelerator: Africa", funder: "Google", kind: "Accelerator (no cash)", amount: "Mentoring and cloud credits, equity-free", eligibility: "Growth-stage tech and AI startups in Africa", themes: "technology, AI", window: null, windowText: "Yearly intake", url: "https://startup.google.com/programs/accelerator/africa/" },
  { id: "hult", name: "Hult Prize", funder: "Hult Prize Foundation", kind: "Prize", amount: "$1M", eligibility: "University student teams", themes: "social enterprise, SDGs, youth", window: null, windowText: "Campus rounds; 2027 deadline reported as 15 Dec 2026 (unconfirmed)", url: "https://www.hultprize.org" },
  { id: "visa", name: "Visa Africa Fintech Accelerator", funder: "Visa", kind: "Accelerator", amount: "Cash grant unconfirmed", eligibility: "Africa-based fintech startups", themes: "fintech, payments", window: [4, 5], windowText: "Usually Apr – May", url: "https://africa.visa.com/visa-everywhere/innovation/visa-accelerator.html" },
  { id: "mest", name: "MEST Africa Challenge", funder: "MEST (Meltwater)", kind: "Prize", amount: "$50,000 (unconfirmed)", eligibility: "African tech startups", themes: "technology, fintech", window: [8, 8], windowText: "Around Aug", url: "https://meltwater.org/mac/", note: "2026 edition unconfirmed" },
  { id: "ayute", name: "AYuTe Africa Challenge", funder: "Heifer International", kind: "Prize", amount: "Up to $40,000 per country", eligibility: "Agritech founders aged 18–35, national rounds in several African countries", themes: "agriculture, agritech, smallholder farmers, youth", window: null, windowText: "Varies by country", url: "https://www.heifer.org", note: "Ethiopia's inclusion unconfirmed" },
  { id: "villgro", name: "Villgro Africa programmes", funder: "Villgro Africa", kind: "Incubator + grant", amount: "Varies", eligibility: "Health and life-science startups, mostly East Africa", themes: "health, medtech, life sciences", window: null, windowText: "Several calls a year", url: "https://villgroafrica.org" },
  { id: "grand", name: "Grand Challenges", funder: "Gates Foundation, Grand Challenges Canada, Science for Africa", kind: "Grant", amount: "Varies", eligibility: "Researchers and innovators in low and middle-income countries", themes: "global health, climate and health, research", window: null, windowText: "Thematic calls", url: "https://gcgh.grandchallenges.org" },
  { id: "ashoka", name: "Ashoka Venture and Fellowship", funder: "Ashoka", kind: "Fellowship", amount: "Stipend (unconfirmed)", eligibility: "Systems-changing social entrepreneurs, by nomination", themes: "social innovation, any sector", window: null, windowText: "Rolling nominations", url: "https://www.ashoka.org/en-za/recommend" },
  { id: "orange", name: "Orange Social Venture Prize", funder: "Orange", kind: "Prize", amount: "Up to €70,000 (unconfirmed)", eligibility: "Startups under 5 years old in countries where Orange operates", themes: "digital technology for social impact", window: [3, 5], windowText: "Usually Mar – May", url: "https://www.orange.com/en/osvp", note: "Only countries where Orange operates; Ethiopia is likely not eligible" },
  { id: "undp-eth", name: "UNDP Ethiopia Inclusive Insurance Challenge Fund", funder: "UNDP Ethiopia", kind: "Challenge fund", amount: "Unconfirmed", eligibility: "Insurtech, fintech, agritech and healthtech companies in Ethiopia", themes: "insurance, fintech, agriculture, health", window: [9, 9], windowText: "Sep (2026 call)", url: "https://www.undp.org/ethiopia" },
  { id: "a4a", name: "Aqua for All Ethiopia call", funder: "Aqua for All", kind: "Grant / blended finance", amount: "Unconfirmed", eligibility: "Water and sanitation enterprises in Ethiopia", themes: "water, sanitation, WASH", window: [5, 6], windowText: "2026 call closed in Jun", url: "https://aquaforall.org/ethiopia-call-for-applications/" },
  { id: "microsoft", name: "Microsoft for Startups", funder: "Microsoft", kind: "Cloud credits", amount: "$5,000 Azure credits, more over time", eligibility: "For-profit software startups", themes: "software, cloud, AI", window: null, windowText: "Always open", url: "https://learn.microsoft.com/en-us/startups/" },
  { id: "aws", name: "AWS Activate Founders", funder: "Amazon Web Services", kind: "Cloud credits", amount: "$1,000 (some up to $5,000)", eligibility: "Self-funded startups before Series B", themes: "software, cloud", window: null, windowText: "Always open", url: "https://aws.amazon.com/startups/credits" },
];

/** True when today's month falls in the usual window (handles windows over the year end). */
export function inWindow(w: [number, number] | null, month = new Date().getMonth() + 1) {
  if (!w) return false;
  const [a, b] = w;
  return a <= b ? month >= a && month <= b : month >= a || month <= b;
}

export function programmeToGrant(p: Programme): Grant {
  return {
    id: `cur:${p.id}`,
    title: p.name,
    funder: p.funder,
    source: "curated",
    deadline: null,
    amount: p.amount,
    eligibility: p.eligibility + (p.note ? `. Note: ${p.note}` : ""),
    description: `${p.kind}. Themes: ${p.themes}. ${p.windowText}.`,
    url: p.url,
    window: p.windowText,
    open_now: inWindow(p.window),
    note: p.note ?? null,
  };
}

export const curatedGrants = () => PROGRAMMES.map(programmeToGrant);
