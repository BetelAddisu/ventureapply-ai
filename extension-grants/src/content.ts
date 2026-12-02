// VentureApply Grant Assistant — content script, injected into the active tab only when the user asks.
// Fills EMPTY fields of a grant application form from the chosen proposal's answers and the project
// profile. Never submits, never ticks boxes, never fills declarations / certifications / signatures,
// never overwrites what the user typed. Reports what still needs the user.

export type FillPayload = {
  answers: { question: string; answer: string }[]; // tailored answers of the chosen proposal
  project: Record<string, string>; // project profile fields
};
export type Unmatched = { label: string; limit: number | null; unit: "words" | "characters" | null };
export type FillReport = {
  filled: { label: string; from: "proposal" | "project" }[];
  unmatched: Unmatched[];
  skipped: string[]; // declarations etc.
  tooLong: string[];
  editors: number; // rich-text editors in iframes we can't reach (use Insert / Copy)
};

declare const chrome: any;

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").replace(/\*/g, "").trim();
const LEGAL = /certif|declar|attest|consent|i agree|agree to|terms|signature|sign here|truthful|accurate and complete|penalt|perjury|false statement|privacy (policy|notice)|i understand|acknowledg|password|captcha/i;

// ─── Reading the form ───────────────────────────────────────────────────────
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLElement;

function fields(): Field[] {
  const els = [
    ...document.querySelectorAll<HTMLElement>(
      "textarea, input:not([type]), input[type=text], input[type=url], input[type=number], input[type=email], input[type=tel], select, [contenteditable=''], [contenteditable=true], [role=textbox]",
    ),
  ];
  return els.filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return false;
    // A wrapper (e.g. role=textbox) around a real editor: use the inner editor only.
    if (!el.isContentEditable && !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) && el.querySelector("[contenteditable]")) return false;
    if (el.closest("[contenteditable=true]") && el.closest("[contenteditable=true]") !== el && el.getAttribute("contenteditable") == null) return false;
    return true;
  });
}

function labelOf(el: HTMLElement): string {
  const id = el.getAttribute("id");
  if (id) {
    const l = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (l && clean(l.textContent)) return clean(l.textContent);
  }
  const by = el.getAttribute("aria-labelledby");
  if (by) {
    const t = clean(by.split(/\s+/).map((x) => document.getElementById(x)?.textContent).join(" "));
    if (t) return t;
  }
  const own = clean(el.getAttribute("aria-label") || el.closest("label")?.textContent);
  if (own.length > 3) return own;
  // Walk up to the nearest block that has question text before the field.
  let node: HTMLElement | null = el;
  for (let i = 0; i < 5 && node; i++) {
    node = node.parentElement;
    if (!node) break;
    const text = clean(
      [...node.childNodes]
        .filter((c) => !(c instanceof HTMLElement && (c === el || c.contains(el) || c.matches("input, textarea, select, [contenteditable]"))))
        .map((c) => c.textContent)
        .join(" "),
    );
    if (text.length > 400) break; // reached a block with many questions: no clear label
    if (text.length >= 4) return text;
  }
  return clean(el.getAttribute("placeholder") || el.getAttribute("name"));
}

function describedBy(el: HTMLElement) {
  const ids = el.getAttribute("aria-describedby");
  return ids ? clean(ids.split(/\s+/).map((x) => document.getElementById(x)?.textContent).join(" ")) : "";
}

function limitOf(el: HTMLElement, label: string): { limit: number | null; unit: Unmatched["unit"] } {
  const max = Number(el.getAttribute("maxlength"));
  const m = /(\d[\d,.]*)\s*(words?|characters?|chars?)\b/i.exec(`${label} ${describedBy(el)}`);
  if (m) return { limit: Number(m[1].replace(/[,.]/g, "")), unit: /word/i.test(m[2]) ? "words" : "characters" };
  if (max > 0 && max < 100_000) return { limit: max, unit: "characters" };
  return { limit: null, unit: null };
}

const isLong = (el: HTMLElement) => el instanceof HTMLTextAreaElement || el.isContentEditable || el.getAttribute("role") === "textbox";
const valueOf = (el: Field) =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ? el.value : clean(el.textContent);
const countOf = (t: string, unit: Unmatched["unit"]) => (unit === "words" ? (t.trim() ? t.trim().split(/\s+/).length : 0) : t.length);

// ─── Writing ────────────────────────────────────────────────────────────────
function outline(el: HTMLElement) {
  el.style.outline = "2px solid #059669";
  el.style.outlineOffset = "1px";
}

/** Pick a select option: exact text, a number inside a range ("11-50"), or a clear text match. */
function pickOption(el: HTMLSelectElement, value: string): HTMLOptionElement | undefined {
  const v = value.trim().toLowerCase();
  if (!v) return undefined;
  const opts = [...el.options].filter((o) => o.value !== "");
  const exact = opts.find((o) => clean(o.text).toLowerCase() === v);
  if (exact) return exact;
  const num = Number(v.replace(/[^\d.]/g, ""));
  if (/^\D*\d[\d,.]*\D*$/.test(v) && Number.isFinite(num)) {
    // Numbers only match ranges like "11-50", "11 to 50", "200+" (never a substring: 15 ≠ 151-200).
    return opts.find((o) => {
      const t = clean(o.text).replace(/,/g, "");
      const r = /(\d+)\s*(?:-|–|to)\s*(\d+)/.exec(t);
      if (r) return num >= Number(r[1]) && num <= Number(r[2]);
      const plus = /(\d+)\s*\+|more than\s*(\d+)|over\s*(\d+)/i.exec(t);
      return plus ? num >= Number(plus[1] ?? plus[2] ?? plus[3]) : false;
    });
  }
  return v.length >= 3 ? opts.find((o) => clean(o.text).toLowerCase().startsWith(v)) : undefined;
}

/** The editable element itself, or the editor inside a wrapper (role=textbox divs etc.). */
function editableOf(el: HTMLElement): HTMLElement | null {
  if (el.isContentEditable) return el;
  return el.querySelector<HTMLElement>("[contenteditable=''], [contenteditable=true]");
}

/** Type into a rich-text editor at a range inside it only (never a page-wide select-all). */
function typeInEditor(ed: HTMLElement, value: string, replaceAll: boolean): boolean {
  ed.focus();
  if (!(document.activeElement === ed || ed.contains(document.activeElement))) return false;
  const sel = window.getSelection();
  if (!sel) return false;
  const inside = sel.rangeCount > 0 && ed.contains(sel.getRangeAt(0).commonAncestorContainer);
  if (replaceAll || !inside) {
    const range = document.createRange();
    range.selectNodeContents(ed);
    if (!replaceAll) range.collapse(false); // append at the end
    sel.removeAllRanges();
    sel.addRange(range);
  }
  return document.execCommand("insertText", false, value);
}

function write(el: Field, value: string): boolean {
  if (el instanceof HTMLSelectElement) {
    const opt = pickOption(el, value);
    if (!opt) return false;
    el.value = opt.value;
  } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    // Native setter so React and similar frameworks notice the change.
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  } else {
    const ed = editableOf(el as HTMLElement);
    if (!ed || clean(ed.textContent)) return false; // only empty editors
    if (!typeInEditor(ed, value, true)) return false;
  }
  for (const t of ["change", "blur"]) el.dispatchEvent(new Event(t, { bubbles: true }));
  outline(el as HTMLElement);
  return true;
}

// ─── Matching ───────────────────────────────────────────────────────────────
const STOP = new Set("a an the and or of to in for on with your you our we is are be this that what how why which who please describe explain tell us about give provide list briefly max maximum words characters".split(" "));
const tokens = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
function similarity(a: string, b: string) {
  if (clean(a).toLowerCase() === clean(b).toLowerCase()) return 1;
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  const min = Math.min(A.size, B.size);
  // Short labels ("Budget", "Impact") need all their words; longer ones at least two shared words.
  if (shared < 2 && !(min <= 2 && shared === min)) return 0;
  return shared / min;
}

// Short organisation fields → project profile keys.
const SHORT_RULES: [RegExp, string][] = [
  [/(organi[sz]ation|company|business|startup|venture|enterprise)('?s)? name|name of (your )?(organi[sz]ation|company|business|startup|venture)/i, "org_name"],
  [/web ?site|company url|homepage/i, "website"],
  [/countries (where|of operation)|operat(e|ing) in|where do you (work|operate)/i, "operating_countries"],
  [/country (of (registration|incorporation)|where .*registered)|registered in which country|^country$/i, "country"],
  [/year (founded|established|of (incorporation|registration|establishment))|founding year|when (was|were) .* (founded|established)/i, "year_founded"],
  [/registration (number|no)|company (number|reg)|business number/i, "registration_number"],
  [/legal (form|status|structure|entity)|type of (organi[sz]ation|entity)|registered as/i, "legal_form"],
  [/(number of|how many) (employees|staff|team members|full[- ]time)|team size|size of (your )?team/i, "team_size"],
  [/stage of (your )?(business|venture|company|startup)|business stage|current stage/i, "stage"],
  [/\b(sector|industry)\b/i, "sector"],
  [/one[- ]?(line|sentence)|elevator pitch|tagline|short description|describe .* in one sentence/i, "one_liner"],
  [/amount (requested|needed|sought)|funding (requested|needed|ask|required)|how much (funding|money)/i, "funding_needed"],
  [/pitch deck|deck (link|url)/i, "deck_url"],
  [/video (link|url)|pitch video|youtube/i, "video_url"],
];
// Long questions → project profile keys (generic, not tailored: used only when no proposal answer matches).
const LONG_RULES: [RegExp, string][] = [
  [/use of (the )?funds|how (will|would) you (use|spend)|budget/i, "use_of_funds"],
  [/business model|revenue model|how .* (make|earn) money|monetis|monetiz/i, "business_model"],
  [/traction|achievements? (so far|to date)|progress (so far|to date)|milestones? (achieved|reached)/i, "traction"],
  [/problem|challenge you (address|solve)/i, "problem"],
  [/innovati|unique|different from|competitive advantage/i, "innovation"],
  [/solution|product|service you (offer|provide)|what does your (company|business|organi[sz]ation) do/i, "solution"],
  [/customers?|beneficiar|target (group|market|audience)|who (do you serve|benefits)/i, "beneficiaries"],
  [/market|competit/i, "market"],
  [/\bteam\b|founders?|leadership/i, "founders"],
  [/impact|theory of change|social (value|change)/i, "impact"],
  [/indicator|kpi|measure (success|impact)|monitoring/i, "indicators"],
  [/gender|women|inclusion|youth/i, "gender_inclusion"],
  [/environment|climate|green/i, "environment"],
  [/risks?\b/i, "risks"],
  [/sustainab|after the (grant|funding)|long[- ]term/i, "sustainability"],
  [/milestones?|next (12|twelve|24) months|plans? for the (next|coming)/i, "milestones"],
  [/funding (raised|received)|previous (funding|grants|investment)|investors?/i, "funding_raised"],
  [/awards?|partners(hips)?|press/i, "awards_partners"],
];

function fill(payload: FillPayload): FillReport {
  const report: FillReport = { filled: [], unmatched: [], skipped: [], tooLong: [], editors: document.querySelectorAll("iframe").length };
  const used = new Set<number>();
  for (const el of fields()) {
    const label = labelOf(el as HTMLElement);
    if (!label) continue;
    if (LEGAL.test(label)) {
      report.skipped.push(label.slice(0, 120));
      continue;
    }
    if (clean(valueOf(el))) continue; // never overwrite what is there
    const { limit, unit } = limitOf(el as HTMLElement, label);
    const fits = (t: string) => !limit || countOf(t, unit) <= limit;
    const long = isLong(el as HTMLElement);

    // 1. Tailored answer from the proposal, for long fields (and short ones that clearly ask the same).
    let best = -1;
    let bestScore = 0;
    payload.answers.forEach((a, i) => {
      if (used.has(i) || !a.answer.trim()) return;
      const sc = similarity(label, a.question);
      if (sc > bestScore) [best, bestScore] = [i, sc];
    });
    if (best >= 0 && bestScore >= 0.5 && (long || payload.answers[best].answer.length < 300)) {
      const text = payload.answers[best].answer;
      if (!fits(text)) {
        report.tooLong.push(label.slice(0, 120));
        continue;
      }
      if (write(el, text)) {
        used.add(best);
        report.filled.push({ label: label.slice(0, 120), from: "proposal" });
        continue;
      }
    }
    // 2. Project profile.
    const rules = long ? LONG_RULES : SHORT_RULES;
    const key = rules.find(([re]) => re.test(label))?.[1];
    const value = key ? payload.project[key] : "";
    if (value) {
      if (!fits(value)) report.tooLong.push(label.slice(0, 120));
      else if (write(el, value)) report.filled.push({ label: label.slice(0, 120), from: "project" });
      continue;
    }
    if (long) report.unmatched.push({ label: label.slice(0, 400), limit, unit });
  }
  return report;
}

/** Insert text at the cursor of the field the user last clicked; never replaces what is there. */
function insert(text: string): { ok: boolean; error?: string } {
  let el = document.activeElement as HTMLElement | null;
  while (el && el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement as HTMLElement;
  if (!el || el === document.body) return { ok: false, error: "Click into the form field first, then press Insert." };
  if (el.tagName === "IFRAME") return { ok: false, error: "This editor is inside a frame. Use Copy and paste it (Ctrl+V)." };
  if (LEGAL.test(labelOf(el))) return { ok: false, error: "This looks like a declaration. Please fill it yourself." };
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const before = el.value.slice(0, start);
    const sep = before && !/\s$/.test(before) ? " " : "";
    el.setRangeText(sep + text, start, end, "end");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    outline(el);
    return { ok: true };
  }
  const ed = editableOf(el);
  if (!ed) return { ok: false, error: "The selected element is not a text field. Click into the field first." };
  if (!typeInEditor(ed, text, false)) return { ok: false, error: "Could not type into this editor. Use Copy and paste it (Ctrl+V)." };
  outline(ed);
  return { ok: true };
}

// One listener per extension runtime (a reloaded extension injects again and must listen again).
const RUNTIME = chrome.runtime.id ?? "vg";
if ((window as any).__vgListening !== RUNTIME) {
  (window as any).__vgListening = RUNTIME;
  chrome.runtime.onMessage.addListener((msg: any, _sender: any, reply: (r: unknown) => void) => {
    if (msg?.type === "VG_FILL") reply(fill(msg.payload as FillPayload));
    else if (msg?.type === "VG_INSERT") reply(insert(String(msg.text ?? "")));
    return false;
  });
}
