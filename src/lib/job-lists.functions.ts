import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { offersRelocation } from "@/lib/relocation";

// Read-only lists shared by Find Jobs, For You and Applications.

export type ScrapedJob = {
  id: string;
  job_title: string;
  company: string;
  url: string | null;
  salary_range: string | null;
  location: string | null;
  source: string | null;
  created_at: string;
  search_query: string | null;
  /** Visa sponsorship / relocation help mentioned (computed on the server). */
  relocation: boolean;
};

export type JobMatch = {
  id: string;
  match_score: number | null;
  tailor_suggestions: string | null;
  status: string;
  created_at: string;
  scraped_jobs: {
    id: string;
    job_title: string;
    company: string;
    url: string | null;
    salary_range: string | null;
    location: string | null;
  } | null;
};

export type CVOption = { id: string; title: string };

export type Application = {
  id: string;
  job_id: string | null;
  title: string;
  company: string;
  url: string | null;
  status: string;
  note: string | null;
  created_at: string;
  updated_at: string | null;
  applied_at: string | null;
};

/** Jobs this user has found (via the user_scraped_jobs link table). */
export const listMyJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_scraped_jobs")
      .select("search_query, created_at, job:scraped_jobs(id, job_title, company, url, salary_range, location, source, job_description)")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? [])
      .filter((l: any) => l.job)
      .map((l: any) => {
        // Send a yes/no flag instead of the (long) description.
        const { job_description, ...job } = l.job;
        return {
          ...job,
          relocation: offersRelocation(job.source, job_description),
          created_at: l.created_at,
          search_query: l.search_query,
        };
      }) as ScrapedJob[];
  });

/** AI match scores for this user, best first. */
export const listMyMatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cv_id?: string } | undefined) => d ?? {})
  .handler(async ({ data: input, context }) => {
    let q = context.supabase
      .from("job_matches")
      .select(
        "id, match_score, tailor_suggestions, status, created_at, scraped_jobs ( id, job_title, company, url, salary_range, location )",
      )
      .eq("user_id", context.userId);
    if (input.cv_id) q = q.eq("cv_id", input.cv_id);
    const { data, error } = await q.order("match_score", { ascending: false, nullsFirst: false }).limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as JobMatch[];
  });

export const listMyCVs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("cvs")
      .select("id, title")
      .eq("user_id", context.userId)
      .order("updated_at", { ascending: false });
    return (data ?? []) as CVOption[];
  });

// ─── Applications ────────────────────────────────────────────────────────────
// job_applications.status is limited by a DB check to:
// queued | processing | submitted | failed. In the UI: queued = "Saved",
// submitted = "Applied", failed = "Not moving forward".

export const listMyApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("job_applications")
      .select("id, job_id, title, company, url, status, note, created_at, updated_at, applied_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []) as Application[];
  });

/** Save a job to Applications (status "queued" = Saved). Idempotent per user+job. */
export const trackApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { job_id: string }) => d)
  .handler(async ({ data, context }) => {
    const { data: existing } = await context.supabase
      .from("job_applications")
      .select("id")
      .eq("user_id", context.userId)
      .eq("job_id", data.job_id)
      .limit(1)
      .maybeSingle();
    if (existing?.id) return { id: existing.id, created: false };

    const { data: job } = await context.supabase
      .from("scraped_jobs")
      .select("job_title, company, url")
      .eq("id", data.job_id)
      .maybeSingle();

    const { data: row, error } = await context.supabase
      .from("job_applications")
      .insert({
        user_id: context.userId,
        job_id: data.job_id,
        title: job?.job_title ?? "Job",
        company: job?.company ?? "Unknown company",
        url: job?.url ?? null,
        status: "queued",
        note: "Saved from VentureApply. Apply on the employer's site, then mark it as applied.",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id, created: true };
  });

export const setApplicationStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; status: "queued" | "submitted" | "failed" }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("job_applications")
      .update({
        status: data.status,
        applied_at: data.status === "submitted" ? new Date().toISOString() : null,
      })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
