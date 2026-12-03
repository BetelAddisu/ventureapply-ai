// Proposal drafting core, shared by the Proposals page (server function) and the Grant Assistant
// extension (API route). Facts only from the project profile; missing facts become [add: …].
import { callAIText } from "@/lib/ai.router";
import { parseJson } from "@/lib/ai-json";
import type { CallInfo, Question } from "@/lib/proposals.functions";

export const CONCEPT_NOTE_ID = "concept-note";

export const limitText = (q: Question) => (q.limit ? `max ${q.limit} ${q.unit ?? "words"}` : "no limit given: about 150-250 words");

export const WRITING_RULES = `Writing rules:
- Use ONLY facts from the project profile. Never invent numbers, names, partners, dates, results or quotes.
- Where a needed fact is missing, write a short placeholder like [add: number of users in 2026] instead.
- Answer exactly the question asked, in its order of sub-points; reuse the call's own key words.
- Lead with the direct answer, then evidence (figures with dates/sources from the profile).
- Outcomes: specific and measurable (baseline → target → date) when the profile gives the numbers.
- First person plural ("we"), plain, confident, no hype, no filler; short paragraphs or bullet points.
- Stay within the limit, leaving about 5% margin.`;

/** Draft answers for the questions; returns {questionId: text} for those that succeeded. */
export async function draftQuestions(
  project: string,
  call: { title: string; funder: string; call_info: CallInfo },
  questions: Question[],
): Promise<Record<string, string>> {
  const ci = call.call_info;
  const callText =
    `Call: ${call.title}${call.funder ? ` (${call.funder})` : ""}\n${ci.summary}\n` +
    (ci.eligibility ? `Eligibility: ${ci.eligibility}\n` : "") +
    (ci.criteria.length ? `Evaluation criteria:\n- ${ci.criteria.join("\n- ")}\n` : "");
  const system = `You draft grant application answers for the applicant, tailored to one funding call.
${WRITING_RULES}
- Write each answer so it scores well on the evaluation criteria that apply to it.
Return ONLY a JSON object mapping each question id to its answer text: {"<id>":"answer", ...}`;
  // Small batches in parallel keep every reply short enough for all AI providers.
  const isBig = (q: Question) => (q.limit ?? 250) > 600;
  const batches: Question[][] = [];
  for (const q of questions) {
    const last = batches[batches.length - 1];
    if (!last || isBig(q) || last.length >= 4 || last.some(isBig)) batches.push([q]);
    else last.push(q);
  }
  const results = await Promise.all(
    batches.map(async (batch) => {
      const words = batch.reduce((n, q) => n + (q.unit === "characters" ? (q.limit ?? 1500) / 5 : q.limit ?? 250), 0);
      const qs = batch
        .map(
          (q) =>
            `[${q.id}] ${q.text} (${limitText(q)})${q.guidance ? `\nGuidance: ${q.guidance}` : ""}` +
            (q.id === CONCEPT_NOTE_ID ? "\nFormat: headed sections, about two pages." : ""),
        )
        .join("\n\n");
      try {
        const raw = await callAIText(`${callText}\n${project}\n\nQuestions:\n\n${qs}`, system, {
          // Headroom for models that "think" before answering (counted in the output budget).
          maxOutputTokens: Math.min(8192, Math.max(2048, Math.round(words * 2.2) + 1200)),
          temperature: 0.4,
        });
        const r = parseJson<Record<string, unknown>>(raw);
        return Object.fromEntries(batch.filter((q) => typeof r?.[q.id] === "string").map((q) => [q.id, String(r[q.id]).trim()]));
      } catch (e: any) {
        console.error("[proposals] draft batch failed:", e?.message);
        return {};
      }
    }),
  );
  return Object.assign({}, ...results) as Record<string, string>;
}
