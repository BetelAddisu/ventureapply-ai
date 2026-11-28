// VentureApply Assistant — content script. Injected into the active tab only when the user
// clicks "Fill this page". Fills fields it is sure about, never submits, never touches
// declarations/signatures, and reports what still needs the applicant.
import { questionKey } from "../../src/lib/applicant-fields";

export type Payload = {
  profile: Record<string, any>;
  cv: any;
  answers: { question_text: string; answer: string }[];
};
export type NeedsYou = { label: string; kind: "legal" | "question" | "check" };
export type Report = { platform: string; filled: string[]; needsYou: NeedsYou[] };

// Declarations and sensitive questions: filled ONLY from the applicant's own saved answer to that
// question — never from profile data or guesses (a label mentioning "membership" must not
// pull in the memberships section, for example).
const LEGAL = /conflict of interest|disciplinary|misconduct|criminal|convicted|arrest|indict|court|investigation|separat(ed|ion) from service|resigned|harass|exploitation|abuse|work permit|legal authori[sz]ation|visa|sponsor|disab|accommodation|veteran|certify|declar|consent|agree|terms|signature|objection|inquir|disqualif|you understand/i;

function platform(): string {
  const h = location.href;
  if (/oraclecloud\.com\/hcmUI\/CandidateExperience/i.test(h) || document.querySelector("[name^='ZW-STANDARD-ORA_']")) return "Oracle Recruiting (UNDP and others)";
  if (/greenhouse\.io/i.test(h)) return "Greenhouse";
  if (/lever\.co/i.test(h)) return "Lever";
  if (/ashbyhq\.com/i.test(h)) return "Ashby";
  if (/myworkdayjobs\.com/i.test(h)) return "Workday";
  return "Other site";
}

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").replace(/\*/g, "").trim();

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

function setValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  if (el instanceof HTMLSelectElement) {
    const opt = [...el.options].find((o) => clean(o.text).toLowerCase() === value.toLowerCase())
      ?? [...el.options].find((o) => clean(o.text).toLowerCase().includes(value.toLowerCase()));
    if (!opt) return false;
    el.value = opt.value;
  } else {
    // Native setter so React/Knockout/Oracle JET notice the change.
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  }
  for (const t of ["input", "change", "blur"]) el.dispatchEvent(new Event(t, { bubbles: true }));
  (el as HTMLElement).style.outline = "2px solid #2563eb";
  (el as HTMLElement).style.outlineOffset = "1px";
  return true;
}

const sectionText = (cv: any, type: string) =>
  (cv?.sections ?? [])
    .filter((s: any) => s.type === type)
    .flatMap((s: any) => s.items)
    .filter((i: any) => i.title)
    .map((i: any) => [i.title, i.subtitle, i.date].filter(Boolean).join(", "))
    .join("; ");

/** Value for a field from its name/id/label, or undefined if we don't know it. */
function valueFor(key: string, label: string, p: Record<string, any>, cv: any): string | undefined {
  const k = `${key} ${label}`.toLowerCase();
  const dob = /^\d{4}-\d{2}-\d{2}$/.test(p.date_of_birth ?? "") ? p.date_of_birth.split("-") : null;
  const rules: [RegExp, () => string | undefined][] = [
    [/signature|fullname|full name to sign/, () => undefined], // never sign for the applicant
    [/^month-.*date_of_birth/, () => dob?.[1]],
    [/^day-.*date_of_birth/, () => dob?.[2]],
    [/^year-.*date_of_birth/, () => dob?.[0]],
    [/firstname|first name|given name/, () => p.legal_first_name],
    [/lastname|last name|surname|family name/, () => p.legal_last_name],
    [/middle/, () => p.middle_name],
    [/^title\b|salutation/, () => p.salutation],
    [/e-?mail/, () => p.email ?? cv?.profile?.email],
    [/phone|mobile/, () => p.phone ?? cv?.profile?.phone],
    [/addressline1|address line 1|street/, () => p.address_line],
    [/addressline2|address line 2/, () => p.address_line_2],
    [/\bcity\b|town/, () => p.city],
    [/postal|zip/, () => p.postal_code],
    [/region2|\bstate\b|province|region/, () => p.region],
    [/^country\b|country of residence/, () => p.country_of_residence],
    [/linkedin/, () => p.linkedin],
    [/github/, () => p.github],
    [/website|portfolio/, () => p.website],
    [/ora_gender|\bgender\b/, () => p.gender], // sensitive: only the applicant's own answer
    [/marital/, () => p.marital_status],
    [/nationality/, () => p.nationality],
    [/un index number/, () => p.un_index_number || (p.un_staff === "No" ? "N/A" : undefined)],
    [/experience in years|years of (relevant )?experience/, () => p.years_experience],
    [/highest education/, () => p.highest_education],
    [/professional societies|membership/, () => sectionText(cv, "memberships") || undefined],
    [/publications|special recognition/, () => [sectionText(cv, "publications"), sectionText(cv, "awards")].filter(Boolean).join("; ") || undefined],
    [/salary/, () => p.salary_expectation],
    [/notice period/, () => p.notice_period],
    [/work-summary|summary/, () => cv?.profile?.summary],
  ];
  for (const [re, get] of rules) if (re.test(k)) return get() || undefined;
  return undefined;
}

function questionText(el: HTMLElement): string {
  // Accessible radiogroups name their question via aria-labelledby.
  const rg = el.closest("[role='radiogroup'][aria-labelledby]");
  const named = rg && clean(document.getElementById(rg.getAttribute("aria-labelledby")!)?.textContent);
  if (named) return named.slice(0, 300);
  const box = el.closest("fieldset, [role='radiogroup'], .input-row, .cx-select-pills-container, li, div") as HTMLElement | null;
  let t = "";
  for (let n: HTMLElement | null = box; n && t.length < 20; n = n.parentElement) {
    t = clean((n.querySelector("legend, label:not([for*='-3000'])")?.textContent ?? n.textContent ?? "").replace(/\b(Yes|No)\b/g, ""));
  }
  return t.slice(0, 300);
}

export function fill(payload: Payload): Report {
  const p = payload.profile ?? {};
  const cv = payload.cv ?? {};
  const answers = new Map(payload.answers.map((a) => [questionKey(a.question_text), a.answer]));
  const filled: string[] = [];
  const needsYou: NeedsYou[] = [];
  const seenQ = new Set<string>();

  // 1) Text inputs, textareas, selects.
  const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    "input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=file]):not([type=submit]):not([type=button]), textarea, select",
  );
  for (const el of fields) {
    if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) continue;
    if (el.value.trim() && !(el instanceof HTMLSelectElement && el.selectedIndex <= 0)) continue; // keep what's there
    const label = labelOf(el);
    const key = `${el.getAttribute("id") ?? ""} ${el.getAttribute("name") ?? ""}`;
    if (/country-codes/i.test(key)) continue; // phone country-code picker, not the number
    if (/signature|fullname/i.test(key + label)) {
      needsYou.push({ label: label || "Signature", kind: "legal" });
      continue;
    }
    const legal = LEGAL.test(label);
    let v = legal ? undefined : valueFor(key.trim(), label, p, cv);
    if (v === undefined && label) v = answers.get(questionKey(label));
    if (v !== undefined && v !== "") {
      if (setValue(el, String(v))) filled.push(label || key.trim());
      if (/^country\b/i.test(label) || el.getAttribute("role") === "combobox") needsYou.push({ label: `${label}: check the selection`, kind: "check" });
    } else if (label && label.length > 25 && !seenQ.has(label)) {
      seenQ.add(label);
      needsYou.push({ label, kind: legal ? "legal" : "question" });
    }
  }

  // 2) Yes/No radio groups: only from the applicant's saved answers.
  const groups = new Map<string, HTMLInputElement[]>();
  document.querySelectorAll<HTMLInputElement>("input[type=radio]").forEach((r) => {
    if (!groups.has(r.name)) groups.set(r.name, []);
    groups.get(r.name)!.push(r);
  });
  for (const radios of groups.values()) {
    if (radios.some((r) => r.checked)) continue;
    const q = questionText(radios[0]);
    if (!q || seenQ.has(q)) continue;
    seenQ.add(q);
    const ans = answers.get(questionKey(q));
    const target = ans && radios.find((r) => clean(labelOf(r)).toLowerCase() === ans.trim().toLowerCase());
    if (target) {
      target.click();
      filled.push(q);
    } else needsYou.push({ label: q, kind: LEGAL.test(q) ? "legal" : "question" });
  }

  // 2b) Oracle "pill" Yes/No buttons (button[role=radio]) inside a [data-qa=<questionId>] container.
  document.querySelectorAll<HTMLElement>("[data-qa]").forEach((box) => {
    const pills = [...box.querySelectorAll<HTMLButtonElement>("button[role='radio']")];
    if (!pills.length || pills.some((b) => b.getAttribute("aria-checked") === "true")) return;
    const qa = box.getAttribute("data-qa")!;
    const q = clean(document.querySelector(`label[for^="${CSS.escape(qa)}"]`)?.textContent) || questionText(pills[0]);
    if (!q || seenQ.has(q)) return;
    seenQ.add(q);
    const ans = answers.get(questionKey(q));
    const target = ans && pills.find((b) => clean(b.textContent).toLowerCase() === ans.trim().toLowerCase());
    if (target) {
      target.click();
      target.setAttribute("aria-checked", "true");
      target.style.outline = "2px solid #2563eb";
      filled.push(q);
    } else needsYou.push({ label: q, kind: LEGAL.test(q) ? "legal" : "question" });
  });

  // 3) Declarations / consent checkboxes: never ticked automatically.
  document.querySelectorAll<HTMLInputElement>("input[type=checkbox]").forEach((c) => {
    const l = labelOf(c);
    if (!c.checked && LEGAL.test(l)) needsYou.push({ label: l.slice(0, 200), kind: "legal" });
  });

  return { platform: platform(), filled, needsYou };
}

declare const chrome: any;
// Guard: the popup may inject this file more than once into the same tab.
if (typeof chrome !== "undefined" && chrome.runtime?.onMessage && !(globalThis as any).__ventureApplyLoaded) {
  (globalThis as any).__ventureApplyLoaded = true;
  chrome.runtime.onMessage.addListener((msg: any, _sender: unknown, send: (r: unknown) => void) => {
    if (msg?.type === "VA_FILL") send(fill(msg.payload));
    if (msg?.type === "VA_PAGE") send({ url: location.href, title: document.title, platform: platform() });
  });
}
(globalThis as any).__ventureApplyFill = fill; // used by the test harness
