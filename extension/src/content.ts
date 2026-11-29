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

// ─── Saved-answer lookup: exact wording first, then "same key words" (deterministic, no AI) ──
const STOP = new Set("a an the and or of to in on for with by at from is are was were be been do does did you your yours have has had any this that these those if please indicate provide state whether currently ever now".split(" "));
const words = (s: string) => new Set(questionKey(s).split(" ").filter((w) => w.length > 2 && !STOP.has(w)));
function makeAnswerFinder(list: { question_text: string; answer: string }[]) {
  const exact = new Map(list.map((a) => [questionKey(a.question_text), a.answer]));
  const indexed = list.map((a) => ({ w: words(a.question_text), answer: a.answer }));
  // Declarations (strict) only ever match the exact wording the applicant answered.
  return (q: string, strict = LEGAL.test(q)): string | undefined => {
    const hit = exact.get(questionKey(q));
    if (hit !== undefined || strict) return hit;
    const w = words(q);
    if (w.size < 3) return undefined;
    let best: { score: number; answer: string } | undefined;
    for (const c of indexed) {
      const inter = [...w].filter((x) => c.w.has(x)).length;
      const score = inter / (w.size + c.w.size - inter); // Jaccard similarity
      if (score >= 0.75 && (!best || score > best.score)) best = { score, answer: c.answer };
    }
    return best?.answer;
  };
}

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
  const findAnswer = makeAnswerFinder(payload.answers);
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
    if (v === undefined && label) v = findAnswer(label);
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
    const ans = findAnswer(q);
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

// ─── Login forms ────────────────────────────────────────────────────────────
function loginForm() {
  const pw = [...document.querySelectorAll<HTMLInputElement>("input[type=password]")].find(visible);
  if (!pw) return null;
  const scope: ParentNode = pw.closest("form") ?? document;
  const user = [
    ...scope.querySelectorAll<HTMLInputElement>(
      "input[type=email], input[autocomplete=username], input[autocomplete=email], input[name*=user i], input[id*=user i], input[name*=email i], input[id*=email i], input[type=text]",
    ),
  ].find((e) => e !== pw && visible(e));
  return { pw, user, scope };
}
const hasCaptcha = () =>
  !!document.querySelector("iframe[src*='recaptcha'], iframe[src*='hcaptcha'], iframe[src*='turnstile'], .g-recaptcha, .h-captcha, .cf-turnstile, [data-sitekey]");

function fillLogin(username: string, password: string, submit: boolean) {
  const f = loginForm();
  if (!f) return { ok: false, reason: "No login form on this page." };
  if (f.user) setValue(f.user, username);
  setValue(f.pw, password);
  if (submit) {
    const btn =
      f.scope.querySelector<HTMLElement>("button[type=submit], input[type=submit]") ??
      [...f.scope.querySelectorAll<HTMLElement>("button, a[role=button]")].find((b) => /sign ?in|log ?in|continue|next/i.test(b.textContent ?? ""));
    if (btn) btn.click();
    else f.pw.closest("form")?.requestSubmit?.();
  }
  return { ok: true };
}

export type Collected = { profile: Record<string, string>; answers: { question_text: string; answer: string }[] };

/** Read what the applicant typed/chose on this page, mapped to profile fields and questions. */
export function collect(): Collected {
  const profile: Record<string, string> = {};
  const answers: { question_text: string; answer: string }[] = [];
  const dob: Record<string, string> = {};
  let code = "";
  let national = "";
  document
    .querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      "input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]):not([type=submit]):not([type=button]), textarea, select",
    )
    .forEach((el) => {
      const value = el instanceof HTMLSelectElement ? clean(el.options[el.selectedIndex]?.text) : el.value.trim();
      if (!value) return;
      const label = labelOf(el);
      const key = `${el.getAttribute("id") ?? ""} ${el.getAttribute("name") ?? ""}`.trim();
      if (/signature|fullname/i.test(key + label)) return; // never store signatures
      if (/country-codes/i.test(key)) return void (code = (value.match(/\+\d+/) ?? [""])[0]);
      if (el.getAttribute("type") === "tel" || /phone number/i.test(label)) return void (national = value);
      const part = key.match(/^(month|day|year)-.*date_of_birth/i)?.[1]?.toLowerCase();
      if (part) return void (dob[part] = value);
      const rule = ruleFor(`${key} ${label}`);
      if (rule?.[1] && !LEGAL.test(label) && !/^(un_staff)$/.test(rule[1])) profile[rule[1]] = value;
      else if (!rule && label.length > 25) answers.push({ question_text: label, answer: value });
    });
  if (dob.year && dob.month && dob.day) {
    const m = MONTHS.findIndex((x) => x.toLowerCase().startsWith(dob.month.toLowerCase().slice(0, 3)));
    const mm = String(m >= 0 ? m + 1 : Number(dob.month)).padStart(2, "0");
    profile.date_of_birth = `${dob.year}-${mm}-${String(Number(dob.day)).padStart(2, "0")}`;
  }
  if (national) profile.phone = national.startsWith("+") ? national : `${code}${national.replace(/^0/, "")}`;
  // Yes/No answers the applicant chose (their own answers, so declarations are fine to remember).
  document.querySelectorAll<HTMLElement>("[data-qa]").forEach((box) => {
    const on = box.querySelector<HTMLButtonElement>("button[role='radio'][aria-checked='true']");
    if (!on) return;
    const qa = box.getAttribute("data-qa")!;
    const q = clean(document.querySelector(`label[for^="${CSS.escape(qa)}"]`)?.textContent);
    if (q) answers.push({ question_text: q, answer: clean(on.textContent) });
  });
  const groups = new Map<string, HTMLInputElement[]>();
  document.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((r) => groups.set(r.name, [...(groups.get(r.name) ?? []), r]));
  for (const radios of groups.values()) {
    const on = radios.find((r) => r.checked);
    const q = on && questionText(radios[0]);
    if (on && q) answers.push({ question_text: q, answer: labelOf(on) });
  }
  return { profile, answers };
}

declare const chrome: any;
// Guard: the panel may inject this file more than once into the same tab.
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage && !(globalThis as any).__ventureApplyLoaded) {
  (globalThis as any).__ventureApplyLoaded = true;
  let lastPayload: Payload | null = null;
  let watching = false;
  let lastHref = location.href;
  let lastFieldCount = 0;
  const fieldCount = () => document.querySelectorAll("input:not([type=hidden]), textarea, select").length;

  // Multi-step forms (e.g. UNDP/Oracle) change the URL or swap the fields without a reload:
  // fill each new step automatically and tell the side panel.
  const watch = () => {
    if (watching) return;
    watching = true;
    setInterval(async () => {
      if (!lastPayload) return;
      const changed = location.href !== lastHref || Math.abs(fieldCount() - lastFieldCount) > 3;
      if (!changed) return;
      lastHref = location.href;
      await sleep(1500); // let the new step render
      lastFieldCount = fieldCount();
      const report = await fill(lastPayload);
      chrome.runtime.sendMessage({ type: "VA_REPORT", url: location.href, report }).catch?.(() => {});
    }, 1000);
  };

  // Opt-in autosave: after the applicant types or picks something, save it (debounced).
  let autosaving = false;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => chrome.runtime.sendMessage({ type: "VA_AUTOSAVE", data: collect() }).catch?.(() => {}), 2500);
  };
  const startAutosave = () => {
    if (autosaving) return;
    autosaving = true;
    document.addEventListener("change", scheduleSave, true);
    document.addEventListener("focusout", scheduleSave, true);
    document.addEventListener("click", (e) => (e.target as HTMLElement)?.closest?.("button[role='radio']") && scheduleSave(), true);
  };

  chrome.runtime.onMessage.addListener((msg: any, _sender: unknown, send: (r: unknown) => void) => {
    if (msg?.type === "VA_FILL") {
      if (msg.autoSave) startAutosave();
      lastPayload = msg.payload;
      lastHref = location.href;
      fill(msg.payload).then((r) => {
        lastFieldCount = fieldCount();
        if (msg.auto) watch();
        send(r);
      });
      return true; // async response
    }
    if (msg?.type === "VA_COLLECT") send(collect());
    if (msg?.type === "VA_LOGIN_INFO") send({ login: !!loginForm(), captcha: hasCaptcha(), host: location.hostname.replace(/^www\./, "") });
    if (msg?.type === "VA_LOGIN_FILL") send(fillLogin(msg.username, msg.password, !!msg.submit));
    if (msg?.type === "VA_LOGIN_COLLECT") {
      const f = loginForm();
      send(f ? { username: f.user?.value ?? "", password: f.pw.value } : null);
    }
    if (msg?.type === "VA_PAGE") send({ url: location.href, title: document.title, platform: platform() });
  });
}
(globalThis as any).__ventureApplyFill = fill; // used by the test harness
