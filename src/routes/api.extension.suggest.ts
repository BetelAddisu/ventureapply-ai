import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { callAIText } from "@/lib/ai.router";

// POST /api/extension/suggest — AI suggestions for job-specific application questions, used by
// the VentureApply Assistant extension. One AI call per page. Auth: the extension's Supabase
// access token (Bearer). Declarations/legal questions are refused here as a second safety net;
// the user always confirms suggestions in the extension.

const LEGAL = /conflict of interest|disciplinary|misconduct|criminal|convicted|arrest|indict|court|investigation|separat(ed|ion) from service|resigned|harass|exploitation|abuse|work permit|legal authori[sz]ation|visa|sponsor|disab|accommodation|veteran|certify|declar|consent|agree|terms|signature|objection|inquir|disqualif|you understand|gender|marital|religion|ethnic|race/i;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...cors } });

function cvToText(cv: any): string {
  return [
    cv?.profile?.title && `Title: ${cv.profile.title}`,
    cv?.profile?.summary && `Summary: ${cv.profile.summary}`,
    ...(cv?.experiences ?? []).map((e: any) => `Experience: ${e.role} at ${e.company} (${e.period}). ${e.bullets ?? ""}`),
    ...(cv?.education ?? []).map((e: any) => `Education: ${e.degree}, ${e.school} (${e.year})`),
    cv?.skills && `Skills: ${cv.skills}`,
    cv?.languages && `Languages: ${cv.languages}`,
    ...(cv?.sections ?? []).flatMap((s: any) => s.items.filter((i: any) => i.title).map((i: any) => `${s.title}: ${[i.title, i.subtitle, i.date].filter(Boolean).join(", ")}`)),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 10_000);
}

export const Route = createFileRoute("/api/extension/suggest")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        const url = process.env.SUPABASE_URL;
        const key = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!token || !url || !key) return json({ error: "Not signed in." }, 401);

        const sb = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } } });
        const { data: u, error: authErr } = await sb.auth.getUser(token);
        if (authErr || !u.user) return json({ error: "Session expired. Sign in again in the extension." }, 401);

        const body = (await request.json().catch(() => ({}))) as { questions?: string[]; job?: string };
        const questions = (body.questions ?? [])
          .map((q) => String(q).trim().slice(0, 400))
          .filter((q) => q && !LEGAL.test(q))
          .slice(0, 25);
        if (!questions.length) return json({ suggestions: [] });

        const { data: cvRow } = await sb
          .from("cvs")
          .select("raw_json_data")
          .eq("user_id", u.user.id)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const cvText = cvToText(cvRow?.raw_json_data);
        if (!cvText) return json({ error: "Your CV is empty. Add it in VentureApply first." }, 400);

        const system = `You help a job applicant answer screening questions on an application form.
Answer ONLY from the applicant's CV below. Never invent experience, degrees or skills.
For Yes/No questions answer exactly "Yes" or "No"; if the CV does not clearly show it, answer "Not sure".
For other questions give a short factual answer (max 2 sentences) or "Not sure".
Return ONLY a JSON array, no markdown: [{"i": <question number>, "answer": "...", "reason": "<max 15 words, citing the CV>"}]`;
        const prompt = `JOB: ${String(body.job ?? "").slice(0, 200)}\n\nCV:\n${cvText}\n\nQUESTIONS:\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`;
        try {
          const raw = await callAIText(prompt, system, { maxOutputTokens: 1500 });
          const clean = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "").trim();
          const arr = JSON.parse(clean) as { i: number; answer: string; reason?: string }[];
          const suggestions = arr
            .filter((s) => questions[s.i - 1] && s.answer)
            .map((s) => ({ question: questions[s.i - 1], answer: String(s.answer).slice(0, 500), reason: String(s.reason ?? "").slice(0, 200) }));
          return json({ suggestions });
        } catch (e: any) {
          console.error("[extension/suggest]", e?.message);
          return json({ error: "AI suggestions are unavailable right now. Try again later." }, 502);
        }
      },
    },
  },
});
