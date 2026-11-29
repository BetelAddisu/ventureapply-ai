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

/** Finish sign-up: save basics, merge the applicant profile, and create the first CV if none exists. */
export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      full_name: string;
      target_title: string;
      experience_level: string;
      search_urgency: string;
      fields: ApplicantFields;
      cv: Record<string, unknown>;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { error: pErr } = await context.supabase
      .from("profiles")
      .update({
        full_name: data.full_name,
        target_title: data.target_title,
        experience_level: data.experience_level || null,
        search_urgency: data.search_urgency || null,
      })
      .eq("id", context.userId);
    if (pErr) throw new Error(pErr.message);

    const { data: existing } = await context.supabase
      .from("applicant_profiles")
      .select("fields")
      .eq("user_id", context.userId)
      .maybeSingle();
    const merged = { ...((existing?.fields as ApplicantFields) ?? {}), ...data.fields };
    const { error: aErr } = await context.supabase
      .from("applicant_profiles")
      .upsert({ user_id: context.userId, fields: merged as any, updated_at: new Date().toISOString() });
    if (aErr) throw new Error(aErr.message);

    // First daily alert from the job title they're aiming for (sent as soon as they connect Telegram).
    if (data.target_title.trim()) {
      const { count: alertCount } = await context.supabase.from("job_alerts").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
      if (!alertCount) {
        const pref = String(data.fields.duty_station_preferences ?? "");
        const wt = String(data.fields.preferred_work_type ?? "Any").toLowerCase().replace("on-site", "onsite");
        await context.supabase.from("job_alerts").insert({
          user_id: context.userId,
          query: data.target_title.split(",")[0].trim(),
          country: pref && pref !== "Anywhere" ? pref : null,
          work_type: ["remote", "hybrid", "onsite"].includes(wt) ? wt : "any",
          source: "all",
        });
      }
    }

    // First CV only: later edits to the CV and the profile stay independent.
    const { count } = await context.supabase
      .from("cvs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    if (!count) {
      const { error: cErr } = await context.supabase
        .from("cvs")
        .insert({ user_id: context.userId, title: "My CV", raw_json_data: data.cv as any });
      if (cErr) throw new Error(cErr.message);
    }
    return { ok: true, createdCv: !count };
  });

// ─── Saved portal logins (passwords never leave the server here; only host + username) ───
export const listSavedLogins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("portal_credentials")
      .select("id, host, username, updated_at")
      .eq("user_id", context.userId)
      .order("host");
    if (error) throw new Error(error.message);
    return (data ?? []) as { id: string; host: string; username: string; updated_at: string }[];
  });

export const deleteSavedLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("portal_credentials").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
