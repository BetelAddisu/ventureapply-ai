import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { cleanProjectFields, projectAsText } from "@/lib/grant-project-fields";
import { draftQuestions } from "@/lib/proposal-drafting";

// POST /api/extension/grant-draft — VentureApply Grant Assistant: draft answers for form questions
// that the chosen proposal has no answer for, from the user's project profile only. The drafts are
// saved back into the proposal (as new questions) so they can be edited in VentureApply and reused.
// Auth: the extension's Supabase access token (Bearer); all reads/writes go through RLS.
// Declarations and certifications are refused here as a second safety net.

const LEGAL = /certif|declar|attest|consent|agree|terms|signature|sign here|truthful|accurate and complete|penalt|perjury|false statement|privacy (policy|notice)|i understand|acknowledg/i;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...cors } });
const s = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const newId = () => Math.random().toString(36).slice(2, 10);

export const Route = createFileRoute("/api/extension/grant-draft")({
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

        const body = (await request.json().catch(() => ({}))) as { proposal_id?: string; questions?: { text?: string; limit?: number; unit?: string }[] };
        const asked = (Array.isArray(body.questions) ? body.questions : [])
          .map((q) => ({
            text: s(q?.text, 800),
            limit: Number(q?.limit) > 0 ? Math.min(Math.round(Number(q.limit)), 20_000) : null,
            unit: q?.unit === "characters" ? ("characters" as const) : ("words" as const),
          }))
          .filter((q) => q.text && !LEGAL.test(q.text))
          .slice(0, 8);
        if (!asked.length) return json({ answers: [] });

        const { data: prop, error: pErr } = await sb
          .from("grant_proposals")
          .select("id, title, funder, project_id, call_info, questions, answers")
          .eq("id", s(body.proposal_id, 60))
          .eq("user_id", u.user.id)
          .single();
        if (pErr || !prop) return json({ error: "Proposal not found." }, 404);
        if (!prop.project_id) return json({ error: "Choose a project for this proposal in VentureApply first." }, 400);
        const { data: proj } = await sb.from("grant_projects").select("name, fields").eq("id", prop.project_id).eq("user_id", u.user.id).single();
        if (!proj) return json({ error: "The proposal's project was not found." }, 400);

        const ci: any = prop.call_info ?? {};
        const call = {
          title: s(prop.title, 200),
          funder: s(prop.funder, 200),
          call_info: {
            amount: s(ci.amount, 300),
            eligibility: s(ci.eligibility, 2000),
            summary: s(ci.summary, 1500),
            criteria: (Array.isArray(ci.criteria) ? ci.criteria : []).map((c: unknown) => s(c, 300)).filter(Boolean).slice(0, 15),
          },
        };
        const questions = asked.map((q) => ({ id: newId(), ...q, unit: q.limit ? q.unit : null }));
        const drafts = await draftQuestions(projectAsText(proj.name, cleanProjectFields(proj.fields)), call, questions);
        const done = questions.filter((q) => drafts[q.id]);
        if (!done.length) return json({ error: "The AI could not draft answers right now. Please try again in a minute." }, 503);

        // Save into the proposal so the user can edit them in VentureApply. Re-read right before writing and
        // append (never overwrite), so edits saved in the web app meanwhile are kept.
        const now = new Date().toISOString();
        let saved = false;
        const { data: fresh } = await sb.from("grant_proposals").select("questions, answers").eq("id", prop.id).eq("user_id", u.user.id).single();
        if (fresh) {
          const oldQs = Array.isArray(fresh.questions) ? (fresh.questions as any[]) : [];
          const oldAs = (fresh.answers && typeof fresh.answers === "object" ? fresh.answers : {}) as Record<string, unknown>;
          const add = done.slice(0, Math.max(0, 40 - oldQs.length));
          if (add.length) {
            const { error: upErr } = await sb
              .from("grant_proposals")
              .update({
                questions: [...oldQs, ...add],
                answers: { ...oldAs, ...Object.fromEntries(add.map((q) => [q.id, { text: drafts[q.id], ai: true, updated_at: now }])) },
                updated_at: now,
              })
              .eq("id", prop.id)
              .eq("user_id", u.user.id);
            if (upErr) console.error("[grant-draft] save failed:", upErr.message);
            saved = !upErr && add.length === done.length;
          }
        }

        return json({ saved, answers: done.map((q) => ({ text: q.text, answer: drafts[q.id] })) });
      },
    },
  },
});
