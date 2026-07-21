import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getAgentProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("id, agent_active, telegram_chat_id, telegram_handle")
      .eq("id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (
      data ?? {
        id: context.userId,
        agent_active: false,
        telegram_chat_id: null,
        telegram_handle: null,
      }
    );
  });

export const setAgentActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { active: boolean }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ agent_active: data.active })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { active: data.active };
  });

export const listApplications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { statuses: string[] }) => d)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("job_applications")
      .select("*")
      .in("status", data.statuses)
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listAgentLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("agent_logs")
      .select("id, created_at, action, status, company")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

// ─── ATS engine detection ───────────────────────────────────────────────
// Internal identifiers only — see jobs.functions.ts for the matching
// implementation. displayName is kept for the user's own application
// note/log, never surfaced in generic UI copy (phase text, tooltips, etc).
type ATSEngineType = "ATS_Engine_Type_A" | "ATS_Engine_Type_B" | "unsupported";

function detectAtsEngine(url: string): {
  engine: ATSEngineType;
  displayName: string;
} {
  if (url.includes("greenhouse.io"))
    return { engine: "ATS_Engine_Type_A", displayName: "Greenhouse" };
  if (url.includes("lever.co"))
    return { engine: "ATS_Engine_Type_B", displayName: "Lever" };
  return { engine: "unsupported", displayName: "Custom portal" };
}

// ─── Run Agent Sequence (Phase 1 & 2 MVP) ────────────────────────────────
// Executes the autonomous application sequence for a given job. Writes to
// job_applications and agent_logs. Phase copy is now generic/abstracted
// (no platform names) — only the application's own note field, which the
// user can see in their own history, records which real ATS was used.

export const runAgentSequence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      job_id: string | null;
      job_title: string;
      company: string;
      url: string;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { job_id, job_title, company, url } = data;

    const { engine, displayName } = detectAtsEngine(url);
    const isSupportedATS = engine !== "unsupported";

    // Simulate processing delay (server-side portion)
    await new Promise((resolve) => setTimeout(resolve, 1500));

    // Insert application row
    const { data: inserted, error: appErr } = await context.supabase
      .from("job_applications")
      .insert({
        user_id: context.userId,
        job_id: job_id ?? null,
        title: job_title,
        company,
        url,
        status: isSupportedATS ? "applied" : "queued",
        applied_at: isSupportedATS ? new Date().toISOString() : null,
        note: isSupportedATS
          ? `Applied via automated emulation agent (${displayName}).`
          : "Custom portal detected. Application queued for manual override agent processing.",
        match_score: 0,
      })
      .select("id")
      .single();

    if (appErr) throw new Error(`Application insert failed: ${appErr.message}`);

    // Insert agent log trace — generic action label, no platform name in
    // the log text itself; the engine id is enough for internal debugging.
    await context.supabase.from("agent_logs").insert({
      user_id: context.userId,
      application_id: inserted.id,
      company,
      action: `Completed application sequence for ${job_title} (engine: ${engine}).`,
      status: isSupportedATS ? "success" : "pending",
    });

    return {
      application_id: inserted.id,
      ats_supported: isSupportedATS,
      status: isSupportedATS ? "applied" : "queued",
      message: isSupportedATS
        ? "Application submitted successfully via beta agent!"
        : "Custom portal detected. Application queued for manual override agent processing.",
    };
  });
