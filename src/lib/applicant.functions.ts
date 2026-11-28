import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { questionKey, type ApplicantFields } from "@/lib/applicant-fields";

export type SavedAnswer = { id: string; question_text: string; answer: string; updated_at: string };

export const getApplicantProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("applicant_profiles")
      .select("fields, updated_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { fields: (data?.fields ?? {}) as ApplicantFields, updated_at: data?.updated_at ?? null };
  });

export const saveApplicantProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { fields: ApplicantFields }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("applicant_profiles").upsert({
      user_id: context.userId,
      fields: data.fields as any,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listSavedAnswers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("saved_answers")
      .select("id, question_text, answer, updated_at")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as SavedAnswer[];
  });

export const saveAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { question_text: string; answer: string }) => d)
  .handler(async ({ data, context }) => {
    const q = data.question_text.trim();
    if (!q) throw new Error("Question is empty.");
    const { error } = await context.supabase.from("saved_answers").upsert(
      {
        user_id: context.userId,
        question_key: questionKey(q),
        question_text: q,
        answer: data.answer,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,question_key" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("saved_answers")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
