// VentureApply Assistant — content script. Injected into the active tab only when the user
// clicks "Fill this page". Fills fields it is sure about (incl. picking dropdown options),
// never submits, never touches declarations/signatures, and reports what still needs the
// applicant plus which profile fields are missing.
import { questionKey } from "../../src/lib/applicant-fields";
import { enrich } from "./infer";

export type Payload = {
  profile: Record<string, any>;
  cv: any;
  answers: { question_text: string; answer: string }[];
};
export type NeedsYou = { label: string; kind: "legal" | "question" | "check" };
export type Missing = { key: string; label: string };
export type Report = {
  platform: string;
  filled: string[];
  needsYou: NeedsYou[];
  missing: Missing[];
  inferred: string[];
  conflicts: string[];
};

// Declarations and sensitive questions: filled ONLY from the applicant's own saved answer to that
// question — never from profile data or guesses.
const LEGAL = /conflict of interest|disciplinary|misconduct|criminal|convicted|arrest|indict|court|investigation|separat(ed|ion) from service|resigned|harass|exploitation|abuse|work permit|legal authori[sz]ation|visa|sponsor|disab|accommodation|veteran|certify|declar|consent|agree|terms|signature|objection|inquir|disqualif|you understand/i;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").replace(/\*/g, "").trim();

function platform(): string {
  const h = location.href;
  if (/oraclecloud\.com\/hcmUI\/CandidateExperience/i.test(h) || document.querySelector("[name^='ZW-STANDARD-ORA_']")) return "Oracle Recruiting (UNDP and others)";
  if (/greenhouse\.io/i.test(h)) return "Greenhouse";
  if (/lever\.co/i.test(h)) return "Lever";
  if (/ashbyhq\.com/i.test(h)) return "Ashby";
  if (/myworkdayjobs\.com/i.test(h)) return "Workday";
  return "Other site";
}

function labelOf(el: HTMLElement): string {
  const id = el.getAttribute("id");
  if (id) {
    const l = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (l) return clean(l.textContent);
  }
  const by = el.getAttribute("aria-labelledby");
  if (by) return clean(by.split(/\s+/).map((x) => document.getElementById(x)?.textContent).join(" "));
  return clean(el.getAttribute("aria-label") || el.closest("label")?.textContent || el.getAttribute("placeholder") || el.getAttribute("name"));
}

const outline = (el: HTMLElement) => {
  el.style.outline = "2px solid #2563eb";
  el.style.outlineOffset = "1px";
};

function typeInto(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  // Native setter so React/Knockout/Oracle JET notice the change.
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  if (el instanceof HTMLSelectElement) {
    const opt = [...el.options].find((o) => clean(o.text).toLowerCase() === value.toLowerCase())
      ?? [...el.options].find((o) => clean(o.text).toLowerCase().includes(value.toLowerCase()));
    if (!opt) return false;
    el.value = opt.value;
  } else typeInto(el, value);
  for (const t of ["change", "blur"]) el.dispatchEvent(new Event(t, { bubbles: true }));
  outline(el);
  return true;
}

const isCombobox = (el: HTMLElement) =>
  el.getAttribute("role") === "combobox" ||
  el.hasAttribute("aria-autocomplete") ||
  !!el.getAttribute("aria-controls") ||
  !!el.closest(".input-row--has-picker, [role='combobox'], oj-select-single, oj-combobox-one");

const visible = (e: Element) => {
  const r = (e as HTMLElement).getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/** Open a combobox, type to filter, click the best matching option, and confirm it stuck. */
async function pickOption(el: HTMLInputElement, candidates: string[]): Promise<boolean> {
  const wanted = candidates.filter(Boolean).map((c) => c.toLowerCase());
  if (!wanted.length) return false;
  el.focus();
  el.click();
  typeInto(el, candidates[0]);
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  for (let i = 0; i < 12; i++) {
    await sleep(150);
    const listId = el.getAttribute("aria-controls") || el.getAttribute("aria-owns");
    const scope = (listId && document.getElementById(listId)) || document;
    const opts = [...scope.querySelectorAll<HTMLElement>("[role='option'], li.oj-listbox-result, .oj-listbox-result-label")].filter(visible);
    if (!opts.length) continue;
    const text = (o: HTMLElement) => clean(o.textContent).toLowerCase();
    const best =
      opts.find((o) => wanted.includes(text(o))) ??
      opts.find((o) => wanted.some((w) => text(o).startsWith(w))) ??
      opts.find((o) => wanted.some((w) => text(o).includes(w)));
    if (!best) return false;
    best.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    best.click();
    await sleep(200);
    el.dispatchEvent(new Event("change", { bubbles: true }));
    outline(el);
    return true;
  }
  return false;
}

const sectionText = (cv: any, type: string) =>
  (cv?.sections ?? [])
    .filter((s: any) => s.type === type)
    .flatMap((s: any) => s.items)
    .filter((i: any) => i.title)
    .map((i: any) => [i.title, i.subtitle, i.date].filter(Boolean).join(", "))
    .join("; ");

// Rules: [pattern on "id name label", profile key (for "missing"), friendly label, value getter]
type Rule = [RegExp, string | null, string, (p: any, cv: any) => string | string[] | undefined];
const dobPart = (p: any, i: number) => (/^\d{4}-\d{2}-\d{2}$/.test(p.date_of_birth ?? "") ? p.date_of_birth.split("-")[i] : undefined);
const RULES: Rule[] = [
  [/^month-.*date_of_birth|birth.*month/, "date_of_birth", "Date of birth", (p) => {
    const m = dobPart(p, 1);
    return m ? [MONTHS[Number(m) - 1], m, String(Number(m))] : undefined;
  }],
  [/^day-.*date_of_birth|birth.*day/, "date_of_birth", "Date of birth", (p) => {
    const d = dobPart(p, 2);
    return d ? [String(Number(d)), d] : undefined;
  }],
  [/^year-.*date_of_birth|birth.*year/, "date_of_birth", "Date of birth", (p) => dobPart(p, 0)],
  [/date of birth|birth ?date|\bdob\b/, "date_of_birth", "Date of birth", (p) => p.date_of_birth],
  [/firstname|first name|given name/, "legal_first_name", "First name", (p) => p.legal_first_name],
  [/lastname|last name|surname|family name/, "legal_last_name", "Last name", (p) => p.legal_last_name],
  [/middle/, "middle_name", "Middle name", (p) => p.middle_name],
  [/^title\b|salutation/, "salutation", "Title (Ms/Mr…)", (p) => p.salutation],
  [/e-?mail/, "email", "Email", (p) => p.email],
  [/addressline1|address line 1|street/, "address_line", "Street address", (p) => p.address_line],
  [/addressline2|address line 2/, null, "Address line 2", (p) => p.address_line_2],
  [/\bcity\b|town/, "city", "City", (p) => p.city],
  [/postal|zip/, "postal_code", "Postal code", (p) => p.postal_code],
  [/region2|\bstate\b|province|region/, "region", "State / region", (p) => p.region],
  [/^country\b|country of residence|\bcountry\b/, "country_of_residence", "Country of residence", (p) => p.country_of_residence],
  [/linkedin/, "linkedin", "LinkedIn", (p) => p.linkedin],
  [/github/, null, "GitHub", (p) => p.github],
  [/website|portfolio/, null, "Website", (p) => p.website],
  [/ora_gender|\bgender\b/, "gender", "Gender (optional)", (p) => p.gender], // sensitive: own answer only
  [/marital/, "marital_status", "Marital status (optional)", (p) => p.marital_status],
  [/nationality/, "nationality", "Nationality", (p) => p.nationality],
  [/un index number/, "un_staff", "Are you UN staff? (Yes/No)", (p) => p.un_index_number || (p.un_staff === "No" ? "N/A" : undefined)],
  [/experience in years|years of (relevant )?experience/, "years_experience", "Years of experience", (p) => p.years_experience],
  [/highest education/, "highest_education", "Highest education", (p) => p.highest_education],
  [/professional societies|membership/, null, "Memberships", (_p, cv) => sectionText(cv, "memberships") || undefined],
  [/publications|special recognition/, null, "Publications", (_p, cv) => [sectionText(cv, "publications"), sectionText(cv, "awards")].filter(Boolean).join("; ") || undefined],
  [/salary/, "salary_expectation", "Salary expectation", (p) => p.salary_expectation],
  [/notice period/, "notice_period", "Notice period", (p) => p.notice_period],
  [/work-summary|summary/, null, "Summary", (_p, cv) => cv?.profile?.summary],
];
const ruleFor = (k: string) => RULES.find(([re]) => re.test(k.toLowerCase()));

function questionText(el: HTMLElement): string {
  const rg = el.closest("[role='radiogroup'][aria-labelledby]");
  const named = rg && clean(document.getElementById(rg.getAttribute("aria-labelledby")!)?.textContent);
  if (named) return named.slice(0, 300);
  const box = el.closest("fieldset, [role='radiogroup'], .input-row, li, div") as HTMLElement | null;
  let t = "";
  for (let n: HTMLElement | null = box; n && t.length < 20; n = n.parentElement) {
    t = clean((n.querySelector("legend, label")?.textContent ?? n.textContent ?? "").replace(/\b(Yes|No)\b/g, ""));
  }
  return t.slice(0, 300);
}

export async function fill(payload: Payload): Promise<Report> {
  const { p, inferred, conflicts } = enrich(payload.profile ?? {}, payload.cv ?? {});
  const cv = payload.cv ?? {};
  const answers = new Map(payload.answers.map((a) => [questionKey(a.question_text), a.answer]));
  const filled: string[] = [];
  const needsYou: NeedsYou[] = [];
  const missing = new Map<string, string>();
  const seenQ = new Set<string>();

  // 0) Phone: forms with a separate country-code picker get "+251" there and the local number
  //    in the number box; otherwise the full international number.
  const codePicker = document.querySelector<HTMLInputElement>("input[id*='country-codes' i], input[name*='countryCode' i], input[aria-label*='country code' i]");
  if (codePicker && p.phone_country_code && !codePicker.value.includes(p.phone_country_code)) {
    const ok = await pickOption(codePicker, [p.phone_country_code, `${p.phone_country_name} (${p.phone_country_code})`, p.phone_country_name ?? ""]);
    if (ok) filled.push(`Country code (${p.phone_country_code})`);
    else needsYou.push({ label: `Country code: choose ${p.phone_country_code} (${p.phone_country_name ?? ""})`, kind: "check" });
  }
  const phoneInputs = [...document.querySelectorAll<HTMLInputElement>("input[type='tel'], input[name*='phone' i], input[aria-label*='phone number' i]")].filter(
    (e) => e !== codePicker && !/country-codes/i.test(e.id),
  );
  for (const el of phoneInputs) {
    if (el.value.trim() || el.disabled || el.readOnly) continue;
    const v = codePicker ? p.phone_national : p.phone;
    if (v && setValue(el, v)) filled.push("Phone number");
    else if (!p.phone) missing.set("phone", "Phone (with country code, e.g. +251…)");
  }
  const handled = new Set<Element>([...(codePicker ? [codePicker] : []), ...phoneInputs]);

  // 1) Text inputs, textareas, selects, comboboxes.
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]):not([type=submit]):not([type=button]), textarea, select",
  );
  for (const el of fields) {
    if (handled.has(el) || (el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) continue;
    const label = labelOf(el);
    const key = `${el.getAttribute("id") ?? ""} ${el.getAttribute("name") ?? ""}`.trim();
    const combo = el instanceof HTMLInputElement && isCombobox(el);
    const rule = ruleFor(`${key} ${label}`);
    // Keep what's there — except prefilled dropdowns that disagree with the profile (e.g. the
    // job's country preselected instead of the applicant's).
    const current = el.value.trim();
    if (current && !(el instanceof HTMLSelectElement && el.selectedIndex <= 0)) {
      const want = rule && !LEGAL.test(label) ? rule[3](p, cv) : undefined;
      const wantFirst = Array.isArray(want) ? want[0] : want;
      if (!(combo && wantFirst && rule?.[1] === "country_of_residence" && current.toLowerCase() !== String(wantFirst).toLowerCase())) continue;
    }
    if (/signature|fullname/i.test(key + label)) {
      needsYou.push({ label: label || "Signature", kind: "legal" });
      continue;
    }
    const legal = LEGAL.test(label);
    let v: string | string[] | undefined = legal || !rule ? undefined : rule[3](p, cv);
    if (v === undefined && label) v = answers.get(questionKey(label));
    const candidates = (Array.isArray(v) ? v : v !== undefined ? [String(v)] : []).filter((x) => x !== "");

    if (candidates.length) {
      const ok = combo ? await pickOption(el as HTMLInputElement, candidates) : setValue(el, candidates[0]);
      if (ok) filled.push(label || key);
      else needsYou.push({ label: `${label || key}: choose "${candidates[0]}"`, kind: "check" });
    } else if (rule && rule[1] && !legal) {
      missing.set(rule[1], rule[2]);
    } else if (label && label.length > 25 && !seenQ.has(label)) {
      seenQ.add(label);
      needsYou.push({ label, kind: legal ? "legal" : "question" });
    }
  }

  // 2) Yes/No questions (real radios and Oracle "pill" buttons): only from saved answers.
  const answerGroup = (q: string, options: HTMLElement[], text: (o: HTMLElement) => string, checked: (o: HTMLElement) => boolean) => {
    if (!q || seenQ.has(q) || options.some(checked)) return;
    seenQ.add(q);
    const ans = answers.get(questionKey(q));
    const target = ans && options.find((o) => text(o).toLowerCase() === ans.trim().toLowerCase());
    if (target) {
      target.click();
      target.setAttribute("aria-checked", "true");
      outline(target);
      filled.push(q);
    } else needsYou.push({ label: q, kind: LEGAL.test(q) ? "legal" : "question" });
  };
  const groups = new Map<string, HTMLInputElement[]>();
  document.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((r) => groups.set(r.name, [...(groups.get(r.name) ?? []), r]));
  for (const radios of groups.values()) answerGroup(questionText(radios[0]), radios, (r) => labelOf(r), (r) => (r as HTMLInputElement).checked);
  document.querySelectorAll<HTMLElement>("[data-qa]").forEach((box) => {
    const pills = [...box.querySelectorAll<HTMLButtonElement>("button[role='radio']")];
    if (!pills.length) return;
    const qa = box.getAttribute("data-qa")!;
    const q = clean(document.querySelector(`label[for^="${CSS.escape(qa)}"]`)?.textContent) || questionText(pills[0]);
    answerGroup(q, pills, (b) => clean(b.textContent), (b) => b.getAttribute("aria-checked") === "true");
  });

  // 3) Declarations / consent checkboxes: never ticked automatically.
  document.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((c) => {
    const l = labelOf(c);
    if (!c.checked && LEGAL.test(l)) needsYou.push({ label: l.slice(0, 200), kind: "legal" });
  });

  return {
    platform: platform(),
    filled,
    needsYou,
    missing: [...missing].map(([key, label]) => ({ key, label })),
    inferred,
    conflicts,
  };
}

declare const chrome: any;
// Guard: the popup may inject this file more than once into the same tab.
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage && !(globalThis as any).__ventureApplyLoaded) {
  (globalThis as any).__ventureApplyLoaded = true;
  chrome.runtime.onMessage.addListener((msg: any, _sender: unknown, send: (r: unknown) => void) => {
    if (msg?.type === "VA_FILL") {
      fill(msg.payload).then(send);
      return true; // async response
    }
    if (msg?.type === "VA_PAGE") send({ url: location.href, title: document.title, platform: platform() });
  });
}
(globalThis as any).__ventureApplyFill = fill; // used by the test harness
