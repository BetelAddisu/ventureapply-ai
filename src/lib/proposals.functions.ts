// Proposals (PRD 04 P2): read a funding call, draft answers from a grant project, revise and check them.
// Rules: facts only from the user's project; missing facts are marked [add: …], never invented.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAIText } from "@/lib/ai.router";
import { asArray, parseJson } from "@/lib/ai-json";
import { cleanProjectFields, projectAsText } from "@/lib/grant-project-fields";

export type LimitUnit = "words" | "characters";
export type Question = { id: string; text: string; limit: number | null; unit: LimitUnit | null; guidance?: string };
export type Answer = { text: string; ai: boolean; updated_at: string };
export type CallInfo = { amount: string; eligibility: string; criteria: string[]; summary: string };
export type Proposal = {
  id: string;
  project_id: string | null;
  title: string;
  funder: string | null;
  deadline: string | null;
  call_url: string | null;
  call_text: string;
  call_info: CallInfo;
  questions: Question[];
  answers: Record<string, Answer>;
  status: "draft" | "ready" | "submitted";
  updated_at: string;
};
export type ProposalListItem = Pick<Proposal, "id" | "title" | "funder" | "deadline" | "status" | "updated_at" | "project_id"> & {
  answered: number;
  total: number;
};

const MAX_PROPOSALS = 50;
const s = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const newId = () => Math.random().toString(36).slice(2, 10);

export const CONCEPT_NOTE: Question = {
  id: "concept-note",
  text: "Two-page concept note: background and problem, proposed project and activities, expected results, organisation and team, budget summary.",
  limit: 1000,
  unit: "words",
};

// ─── Cleaning (everything from the client is re-checked) ────────────────────
function cleanQuestions(v: unknown): Question[] {
  return (Array.isArray(v) ? v : []).slice(0, 40).flatMap((q: any) => {
    const text = s(q?.text, 1500);
    if (!text) return [];
    const limit = Number(q?.limit);
    const unit = q?.unit === "characters" ? "characters" : q?.unit === "words" ? "words" : null;
    return [{
      id: s(q?.id, 40) || newId(),
      text,
      limit: Number.isFinite(limit) && limit > 0 ? Math.min(Math.round(limit), 20_000) : null,
      unit: Number.isFinite(limit) && limit > 0 ? (unit ?? "words") : null,
      ...(q?.guidance ? { guidance: s(q.guidance, 600) } : {}),
    }];
  });
}
function cleanAnswers(v: unknown, questions: Question[]): Record<string, Answer> {
  const src = (v && typeof v === "object" ? v : {}) as Record<string, any>;
  const out: Record<string, Answer> = {};
  for (const q of questions) {
    const a = src[q.id];
    if (a && typeof a.text === "string") out[q.id] = { text: a.text.slice(0, 40_000), ai: !!a.ai, updated_at: s(a.updated_at, 40) || new Date().toISOString() };
  }
  return out;
}
function cleanCallInfo(v: any): CallInfo {
  return {
    amount: s(v?.amount, 300),
    eligibility: s(v?.eligibility, 2000),
    summary: s(v?.summary, 1500),
    criteria: (Array.isArray(v?.criteria) ? v.criteria : []).map((c: unknown) => s(c, 300)).filter(Boolean).slice(0, 15),
  };
}
const toProposal = (r: any): Proposal => {
  const questions = cleanQuestions(r.questions);
  return {
    id: r.id,
    project_id: r.project_id,
    title: r.title,
    funder: r.funder,
    deadline: r.deadline,
    call_url: r.call_url,
    call_text: r.call_text ?? "",
    call_info: cleanCallInfo(r.call_info),
    questions,
    answers: cleanAnswers(r.answers, questions),
    status: ["draft", "ready", "submitted"].includes(r.status) ? r.status : "draft",
    updated_at: r.updated_at,
  };
};

// ─── CRUD ───────────────────────────────────────────────────────────────────
export const listProposals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ProposalListItem[]> => {
    const { data, error } = await context.supabase
      .from("grant_proposals")
      .select("id, title, funder, deadline, status, updated_at, project_id, questions, answers")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => {
      const p = toProposal(r);
      return {
        id: p.id, title: p.title, funder: p.funder, deadline: p.deadline, status: p.status, updated_at: p.updated_at, project_id: p.project_id,
        total: p.questions.length,
        answered: p.questions.filter((q) => p.answers[q.id]?.text.trim()).length,
      };
    });
  });

export const getProposal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => ({ id: s(d?.id, 60) }))
  .handler(async ({ data, context }): Promise<Proposal> => {
    const { data: row, error } = await context.supabase.from("grant_proposals").select("*").eq("id", data.id).eq("user_id", context.userId).single();
    if (error) throw new Error(error.message);
    return toProposal(row);
  });

export const saveProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: Partial<Proposal>) => {
    const questions = cleanQuestions(d?.questions);
    const title = s(d?.title, 200);
    if (!title) throw new Error("Give the proposal a title.");
    return {
      id: d?.id ? s(d.id, 60) : undefined,
      project_id: d?.project_id ? s(d.project_id, 60) : null,
      title,
      funder: s(d?.funder, 200) || null,
      deadline: s(d?.deadline, 60) || null,
      call_url: /^https?:\/\//.test(String(d?.call_url ?? "")) ? s(d?.call_url, 500) : null,
      call_text: s(d?.call_text, 60_000),
      call_info: cleanCallInfo(d?.call_info),
      questions,
      answers: cleanAnswers(d?.answers, questions),
      status: (["draft", "ready", "submitted"].includes(String(d?.status)) ? d!.status : "draft") as Proposal["status"],
    };
  })
  .handler(async ({ data, context }): Promise<Proposal> => {
    const { id, ...row } = data;
    // A proposal can only point to one of the user's own projects.
    if (row.project_id) {
      const { data: own } = await context.supabase
        .from("grant_projects")
        .select("id")
        .eq("id", row.project_id)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (!own) row.project_id = null;
    }
    const now = new Date().toISOString();
    if (id) {
      const { data: r, error } = await context.supabase
        .from("grant_proposals")
        .update({ ...row, updated_at: now } as any)
        .eq("id", id)
        .eq("user_id", context.userId)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return toProposal(r);
    }
    const { count } = await context.supabase.from("grant_proposals").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
    if ((count ?? 0) >= MAX_PROPOSALS) throw new Error(`You can have up to ${MAX_PROPOSALS} proposals. Delete an old one first.`);
    const { data: r, error } = await context.supabase
      .from("grant_proposals")
      .insert({ ...row, user_id: context.userId, updated_at: now } as any)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return toProposal(r);
  });

export const deleteProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => ({ id: s(d?.id, 60) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("grant_proposals").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ─── 1. Read the call ───────────────────────────────────────────────────────
export const analyzeCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { text: string }) => {
    const text = s(d?.text, 60_000);
    if (text.length < 80) throw new Error("Paste more of the call (at least a few sentences).");
    return { text };
  })
  .handler(async ({ data }) => {
    const system = `You read funding calls (grants, prizes, accelerators, fellowships) for an applicant.
Return ONLY a JSON object, no markdown:
{"title":"","funder":"","deadline":"","amount":"","eligibility":"","summary":"","criteria":[],"questions":[{"text":"","limit":0,"unit":"words","guidance":""}],"questions_found":true}
- title: name of the call/programme. deadline: as written (with time zone if given), "" if none.
- summary: 2-3 sentences: what it funds and for whom. eligibility: who can apply, key conditions, short.
- criteria: the evaluation / selection criteria as listed (with weights if given), max 12.
- questions: every application question or required section, in order, with its word/character limit
  (limit 0 and unit "" if none) and a short "guidance" line if the call explains what to cover.
- If the text lists NO questions, set questions_found false and propose 6-9 sections a reviewer of THIS
  call would expect (based on its criteria), e.g. problem, solution, impact, team, budget and use of funds.
- Use only the call text. Do not invent deadlines, amounts or criteria.`;
    const raw = await callAIText(`Funding call:\n\n${data.text}`, system, { maxOutputTokens: 4096 });
    let r: any;
    try {
      r = parseJson(raw);
    } catch {
      throw new Error("Could not read the call. Please try again, or paste only the call's main page.");
    }
    const questions = cleanQuestions(
      asArray(r?.questions).map((q: any) => ({ ...q, id: newId(), unit: q?.unit === "characters" ? "characters" : "words" })),
    );
    return {
      title: s(r?.title, 200),
      funder: s(r?.funder, 200),
      deadline: s(r?.deadline, 60),
      call_info: cleanCallInfo(r),
      questions,
      questions_found: r?.questions_found !== false,
    };
  });

// ─── 2. Draft answers from the project ──────────────────────────────────────
const limitText = (q: Question) => (q.limit ? `max ${q.limit} ${q.unit ?? "words"}` : "no limit given: about 150-250 words");

async function loadProject(context: any, projectId: string) {
  const { data, error } = await context.supabase
    .from("grant_projects")
    .select("name, fields")
    .eq("id", projectId)
    .eq("user_id", context.userId)
    .single();
  if (error || !data) throw new Error("Choose one of your projects first (My projects).");
  return projectAsText(data.name, cleanProjectFields(data.fields));
}

const WRITING_RULES = `Writing rules:
- Use ONLY facts from the project profile. Never invent numbers, names, partners, dates, results or quotes.
- Where a needed fact is missing, write a short placeholder like [add: number of users in 2026] instead.
- Answer exactly the question asked, in its order of sub-points; reuse the call's own key words.
- Lead with the direct answer, then evidence (figures with dates/sources from the profile).
- Outcomes: specific and measurable (baseline → target → date) when the profile gives the numbers.
- First person plural ("we"), plain, confident, no hype, no filler; short paragraphs or bullet points.
- Stay within the limit, leaving about 5% margin.`;

export const draftAnswers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { project_id: string; questions: Question[]; call: { title?: string; funder?: string; call_info?: CallInfo } }) => ({
    project_id: s(d?.project_id, 60),
    questions: cleanQuestions(d?.questions).slice(0, 20),
    call: { title: s(d?.call?.title, 200), funder: s(d?.call?.funder, 200), call_info: cleanCallInfo(d?.call?.call_info) },
  }))
  .handler(async ({ data, context }): Promise<Record<string, string>> => {
    if (!data.questions.length) return {};
    const project = await loadProject(context, data.project_id);
    const ci = data.call.call_info;
    const callText =
      `Call: ${data.call.title}${data.call.funder ? ` (${data.call.funder})` : ""}\n${ci.summary}\n` +
      (ci.eligibility ? `Eligibility: ${ci.eligibility}\n` : "") +
      (ci.criteria.length ? `Evaluation criteria:\n- ${ci.criteria.join("\n- ")}\n` : "");
    const system = `You draft grant application answers for the applicant, tailored to one funding call.
${WRITING_RULES}
- Write each answer so it scores well on the evaluation criteria that apply to it.
Return ONLY a JSON object mapping each question id to its answer text: {"<id>":"answer", ...}`;
    // Small batches in parallel keep every reply short enough for all AI providers.
    const batches: Question[][] = [];
    for (const q of data.questions) {
      const last = batches[batches.length - 1];
      const big = (q.limit ?? 250) > 600;
      if (!last || big || last.length >= 4 || last.some((x) => (x.limit ?? 250) > 600)) batches.push([q]);
      else last.push(q);
    }
    const results = await Promise.all(
      batches.map(async (batch) => {
        const words = batch.reduce((n, q) => n + (q.unit === "characters" ? (q.limit ?? 1500) / 5 : q.limit ?? 250), 0);
        const qs = batch
          .map((q) => `[${q.id}] ${q.text} (${limitText(q)})${q.guidance ? `\nGuidance: ${q.guidance}` : ""}${q.id === CONCEPT_NOTE.id ? "\nFormat: headed sections, about two pages." : ""}`)
          .join("\n\n");
        try {
          const raw = await callAIText(`${callText}\n${project}\n\nQuestions:\n\n${qs}`, system, {
            maxOutputTokens: Math.min(8192, Math.round(words * 2.2) + 400),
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
    const out = Object.assign({}, ...results) as Record<string, string>;
    if (!Object.keys(out).length) throw new Error("The AI could not draft answers right now. Please try again in a minute.");
    return out;
  });

// ─── 3. Revise one answer ───────────────────────────────────────────────────
const REVISIONS = {
  shorter: "Make it about 30% shorter (and within the limit) without losing key facts.",
  stronger: "Make it more convincing for reviewers: lead with the strongest point, sharpen evidence and outcomes, cut vague words.",
  simpler: "Rewrite in simpler, clearer English with shorter sentences, same facts.",
  fit: "Rewrite it to fit the limit exactly (leave about 5% margin).",
} as const;

export const reviseAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { question: Question; answer: string; mode: keyof typeof REVISIONS | "custom"; instruction?: string; project_id?: string }) => {
    const [question] = cleanQuestions([d?.question]);
    if (!question) throw new Error("Missing question.");
    const answer = s(d?.answer, 40_000);
    if (!answer) throw new Error("Write or draft an answer first.");
    const mode = d?.mode in REVISIONS || d?.mode === "custom" ? d.mode : "stronger";
    return { question, answer, mode, instruction: s(d?.instruction, 500), project_id: d?.project_id ? s(d.project_id, 60) : "" };
  })
  .handler(async ({ data, context }): Promise<string> => {
    const project = data.project_id ? await loadProject(context, data.project_id).catch(() => "") : "";
    const how = data.mode === "custom" ? data.instruction || REVISIONS.stronger : REVISIONS[data.mode as keyof typeof REVISIONS];
    const system = `You edit one grant application answer. ${how}
${WRITING_RULES}
- Keep every [add: …] placeholder unless the project profile now gives the fact.
Return ONLY the revised answer text, no preamble.`;
    const text = await callAIText(
      `Question: ${data.question.text} (${limitText(data.question)})\n\nCurrent answer:\n${data.answer}${project ? `\n\nProject profile (the only source of facts):\n${project}` : ""}`,
      system,
      { maxOutputTokens: 4096, temperature: 0.4 },
    );
    return text.replace(/^```\w*\s*/, "").replace(/```\s*$/, "").trim();
  });

// ─── 4. Check one answer against the criteria ───────────────────────────────
export type AnswerCheck = { score: number; strengths: string[]; improve: string[] };

export const checkAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { question: Question; answer: string; criteria: string[] }) => {
    const [question] = cleanQuestions([d?.question]);
    if (!question) throw new Error("Missing question.");
    return {
      question,
      answer: s(d?.answer, 40_000),
      criteria: (Array.isArray(d?.criteria) ? d.criteria : []).map((c) => s(c, 300)).filter(Boolean).slice(0, 15),
    };
  })
  .handler(async ({ data }): Promise<AnswerCheck> => {
    if (!data.answer) throw new Error("Write or draft an answer first.");
    const system = `You are a strict grant reviewer. Score one answer 0-10 on how well it answers the question and meets
the evaluation criteria (completeness, evidence, measurable outcomes, clarity, fit with the funder's priorities).
Return ONLY JSON: {"score":0,"strengths":["…"],"improve":["…"]} with max 3 short strengths and max 4 short,
concrete improvements (e.g. "Add the number of users and the date", "Say how the money is spent").
Treat [add: …] placeholders as missing information.`;
    const raw = await callAIText(
      `Question: ${data.question.text} (${limitText(data.question)})\n` +
        (data.criteria.length ? `Criteria:\n- ${data.criteria.join("\n- ")}\n` : "") +
        `\nAnswer:\n${data.answer}`,
      system,
      { maxOutputTokens: 1024, temperature: 0.2 },
    );
    try {
      const r: any = parseJson(raw);
      return {
        score: Math.max(0, Math.min(10, Math.round(Number(r?.score) || 0))),
        strengths: asArray(r?.strengths).map((x) => s(x, 200)).filter(Boolean).slice(0, 3),
        improve: asArray(r?.improve).map((x) => s(x, 200)).filter(Boolean).slice(0, 4),
      };
    } catch {
      throw new Error("Could not check the answer right now. Please try again.");
    }
  });
