// Grant projects (PRD 04 P1): CRUD + "fill from a document" with the AI.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAIText } from "@/lib/ai.router";
import { parseJson } from "@/lib/ai-json";
import { cleanProjectFields, PROJECT_FIELDS, type ProjectFields } from "@/lib/grant-project-fields";

export type GrantProject = { id: string; name: string; fields: ProjectFields; updated_at: string };

const MAX_PROJECTS = 10;

export const listGrantProjects = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GrantProject[]> => {
    const { data, error } = await context.supabase
      .from("grant_projects")
      .select("id, name, fields, updated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ ...r, fields: cleanProjectFields(r.fields) }));
  });

export const saveGrantProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id?: string; name: string; fields: ProjectFields }) => {
    const name = String(d?.name ?? "").trim().slice(0, 120);
    if (!name) throw new Error("Give the project a name.");
    return { id: d?.id ? String(d.id) : undefined, name, fields: cleanProjectFields(d?.fields) };
  })
  .handler(async ({ data, context }): Promise<GrantProject> => {
    const now = new Date().toISOString();
    if (data.id) {
      const { data: row, error } = await context.supabase
        .from("grant_projects")
        .update({ name: data.name, fields: data.fields, updated_at: now })
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .select("id, name, fields, updated_at")
        .single();
      if (error) throw new Error(error.message);
      return { ...row, fields: cleanProjectFields(row.fields) };
    }
    const { count } = await context.supabase
      .from("grant_projects")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    if ((count ?? 0) >= MAX_PROJECTS) throw new Error(`You can have up to ${MAX_PROJECTS} projects. Delete one first.`);
    const { data: row, error } = await context.supabase
      .from("grant_projects")
      .insert({ user_id: context.userId, name: data.name, fields: data.fields, updated_at: now })
      .select("id, name, fields, updated_at")
      .single();
    if (error) throw new Error(error.message);
    return { ...row, fields: cleanProjectFields(row.fields) };
  });

export const deleteGrantProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => ({ id: String(d?.id ?? "") }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("grant_projects").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Read a concept note / pitch deck / proposal and fill the project fields. Never invents facts. */
export const extractProjectFields = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { text: string }) => {
    const text = String(d?.text ?? "").trim();
    if (text.length < 80) throw new Error("Please add a bit more text (at least a few sentences).");
    return { text: text.slice(0, 30_000) };
  })
  .handler(async ({ data }): Promise<{ name: string; fields: ProjectFields }> => {
    const keys = PROJECT_FIELDS.map((f) => `"${f.key}": ${f.label}${f.help ? ` (${f.help})` : ""}`).join("\n");
    const system = `You fill a grant-application project profile from the user's own document.
Return ONLY a JSON object, no markdown: {"name":"", "fields":{...}} where fields uses these keys:
${keys}
Rules:
- Use ONLY facts stated in the document. Never invent numbers, names, dates, partners or results.
- Leave a key out (or "") when the document does not say it.
- Write in clear English (translate if needed), in the founder's voice ("we"), concise: long fields 1–4 short
  paragraphs, keep every figure with its source and date as written.
- "name": the project or organisation name.`;
    const raw = await callAIText(`Document:\n\n${data.text}`, system, { maxOutputTokens: 4096 });
    let parsed: { name?: string; fields?: Record<string, unknown> };
    try {
      parsed = parseJson(raw);
    } catch {
      throw new Error("Could not read the document. Please try again.");
    }
    return { name: String(parsed?.name ?? "").trim().slice(0, 120), fields: cleanProjectFields(parsed?.fields) };
  });
