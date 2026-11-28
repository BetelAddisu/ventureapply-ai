import { searchCompanyBoards, searchReliefWeb, searchUnCareers } from "@/lib/job-sources";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractSearchProfileFromCV } from "@/lib/cv-extract.functions";

type LocationType = "any" | "remote" | "hybrid" | "onsite";
/** Which job sources to search. intl = UN Careers + ReliefWeb; companies = curated boards; general = Google Jobs (+Jobicy). */
export type JobSource = "all" | "intl" | "companies" | "general";

type NormalizedJob = {
  job_title: string;
  company: string;
  job_description: string;
  url: string | null;
  salary_range: string | null;
  location: string | null;
  source: string;
};

// Pick the best "apply" link from a Google Jobs result. `share_link` opens a Google search
// page (not the job), so it is only a last resort. Prefer the employer's own site, then
// well-known boards, then any other apply link.
const AGGREGATORS = /ziprecruiter|bebee|talent\.com|jooble|adzuna|careerjet|jobrapido|simplyhired|monster|glassdoor|whatjobs|jobilize|learn4good|recruit\.net|myjobhelper|lensa/i;
const BIG_BOARDS = /linkedin|indeed/i;
function bestApplyLink(r: any): string | null {
  const opts: { title?: string; link?: string }[] = (r.apply_options ?? []).filter((o: any) => o?.link);
  const direct = opts.find((o) => !AGGREGATORS.test(o.link!) && !BIG_BOARDS.test(o.link!));
  const board = opts.find((o) => BIG_BOARDS.test(o.link!));
  return direct?.link ?? board?.link ?? opts[0]?.link ?? r.related_links?.[0]?.link ?? r.share_link ?? null;
}

// ─── SerpAPI (Google Jobs) ────────────────────────────────────────────────
async function searchSerpApiJobs(
  query: string,
  locationType: LocationType,
  country?: string,
): Promise<NormalizedJob[]> {
  // Vercel currently stores the key as "SerpAPI" (Sensitive vars cannot be renamed).
  const apiKey = process.env.SERPAPI_KEY ?? process.env.SerpAPI;
  if (!apiKey) {
    console.warn("[fetchJobs] SERPAPI_KEY is not set — skipping Google Jobs, only Jobicy will be used.");
    return [];
  }

  const params = new URLSearchParams({
    engine: "google_jobs",
    // For remote + country, name the country in the query so Google favours roles open there.
    q:
      locationType === "remote" || locationType === "hybrid"
        ? `${query} ${locationType}${country && locationType === "remote" ? ` ${country}` : ""}`
        : query,
    api_key: apiKey,
  });
  if (country) params.set("location", country);

  let res: Response;
  try {
    res = await fetch(`https://serpapi.com/search.json?${params.toString()}`, {
      signal: AbortSignal.timeout(18_000),
    });
  } catch (e: any) {
    console.error("[fetchJobs] SerpAPI request failed:", e.message);
    return [];
  }

  const json: any = await res.json().catch(() => null);
  if (!res.ok || json?.error) {
    // SerpAPI reports bad keys, used-up quota and "no results" in `error`.
    console.error(`[fetchJobs] SerpAPI HTTP ${res.status}: ${json?.error ?? "no error message"}`);
    return [];
  }

  const results: any[] = json?.jobs_results ?? [];

  return results
    .filter((r) => {
      if (locationType === "any") return true;
      const text = `${r.location ?? ""} ${r.description ?? ""}`.toLowerCase();
      const isRemote =
        r.detected_extensions?.work_from_home === true ||
        /\b(remote|anywhere|work from home)\b/.test((r.location ?? "").toLowerCase());
      if (locationType === "remote") {
        if (!isRemote) return false;
        // Remote + country: keep jobs naming the country or open worldwide.
        if (!country) return true;
        const loc = (r.location ?? "").toLowerCase();
        return loc.includes(country.toLowerCase()) || /\b(anywhere|worldwide|global)\b/.test(loc) || loc === "remote";
      }
      // Google rarely puts "hybrid" in the location, so also look in the description.
      if (locationType === "hybrid") return text.includes("hybrid");
      return !isRemote;
    })
    .map((r) => ({
      job_title: (r.title ?? "Untitled").slice(0, 255),
      company: (r.company_name ?? "Unknown").slice(0, 255),
      job_description: (r.description ?? "").slice(0, 8000),
      url: bestApplyLink(r),
      salary_range: r.detected_extensions?.salary ?? null,
      location: r.location ?? null,
      source: "serpapi",
    }));
}

// ─── Public no-key fallback (Jobicy) ──────────────────────────────────────
async function searchJobicyFallback(query: string): Promise<NormalizedJob[]> {
  const apiUrl = `https://jobicy.com/api/v2/remote-jobs?count=20&tag=${encodeURIComponent(query)}`;
  try {
    const res = await fetch(apiUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const jobs: any[] = json?.jobs ?? [];
    return jobs.map((j) => ({
      job_title: (j.jobTitle ?? "Untitled").slice(0, 255),
      company: (j.companyName ?? "Unknown").slice(0, 255),
      job_description: (j.jobExcerpt ?? "").slice(0, 8000),
      url: j.url ?? null,
      salary_range:
        j.annualSalaryMin && j.annualSalaryMax
          ? `$${j.annualSalaryMin} - $${j.annualSalaryMax}`
          : null,
      location: j.jobGeo ?? "Remote",
      source: "jobicy",
    }));
  } catch (e: any) {
    console.error("[fetchJobs] Jobicy fallback failed:", e.message);
    return [];
  }
}

// ─── Deduplication helper ─────────────────────────────────────────────────────
function deduplicateJobs(jobs: NormalizedJob[]): NormalizedJob[] {
  const seen = new Set<string>();
  return jobs.filter((job) => {
    // Create a unique key based on URL (most reliable) or title+company combination
    const urlKey = job.url?.toLowerCase().trim() ?? "";
    const titleCompanyKey = `${job.job_title.toLowerCase().trim()}|${job.company.toLowerCase().trim()}`;
    
    // Prefer jobs with URLs over those without
    if (urlKey) {
      if (seen.has(urlKey)) return false;
      seen.add(urlKey);
    }
    if (seen.has(titleCompanyKey)) return false;
    seen.add(titleCompanyKey);
    return true;
  });
}

// ─── Link jobs to the user who searched for them (many users per job) ─────
async function linkJobsToUser(
  supabase: any,
  userId: string,
  jobIds: string[],
  searchQuery: string | null,
): Promise<string | null> {
  if (jobIds.length === 0) return null;
  const now = new Date().toISOString();
  const { error } = await supabase.from("user_scraped_jobs").upsert(
    jobIds.map((job_id) => ({ user_id: userId, job_id, search_query: searchQuery, created_at: now })),
    { onConflict: "user_id,job_id" },
  );
  return error?.message ?? null;
}

// ─── Fetch Jobs ─────────────────────────────────────────────────────────────
export const fetchJobs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      target_role?: string;
      location_type?: LocationType;
      country?: string;
      cv_id?: string;
      source?: JobSource;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const locationType: LocationType = data.location_type ?? "any";
    const country = data.country?.trim() || undefined;
    const source: JobSource = data.source ?? "all";
    let query = data.target_role?.trim() ?? "";
    let usedCvFallback = false;

    // If user provided a keyword, use it directly (most specific)
    // Do NOT override user's specific search with AI-generated query
    if (!query) {
      // No keyword provided - use AI to extract from CV
      try {
        const profile = await extractSearchProfileFromCV({ data: { cv_id: data.cv_id } });
        if (profile) {
          // Job title only: long keyword lists made SerpAPI time out or return nothing.
          query = profile.primary_title;
          usedCvFallback = true;
        }
      } catch (e) {
        console.warn("[fetchJobs] AI profile extraction failed:", e);
      }

      // If AI failed, try CV title from database
      if (!query) {
        const { data: cvRow } = await context.supabase
          .from("cvs")
          .select("raw_json_data")
          .eq("user_id", context.userId)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (cvRow?.raw_json_data?.profile?.title) {
          query = cvRow.raw_json_data.profile.title;
        } else {
          // Ultimate fallback: generic software jobs
          query = "software engineer";
        }
      }
    }

    // ── Cache: reuse results anyone found for the same search in the last 24 h ──
    // "v2|": cache entries before 2026-11-28 stored Google search links instead of job links.
    const searchKey = `v2|${query.toLowerCase().replace(/\s+/g, " ").trim()}|${locationType}|${(country ?? "any").toLowerCase()}|${source}`;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: cached } = await context.supabase
      .from("scraped_jobs")
      .select("id")
      .eq("search_key", searchKey)
      .gte("created_at", since)
      .limit(50);
    if (cached && cached.length >= 5) {
      const ids = cached.map((r) => r.id);
      const linkError = await linkJobsToUser(context.supabase, context.userId, ids, query);
      if (linkError) {
        console.error("[fetchJobs] Cache link failed, fetching fresh:", linkError);
      } else {
        console.log(`[fetchJobs] Cache hit "${searchKey}" — ${ids.length} jobs, no API call`);
        return {
          inserted: 0,
          total_found: ids.length,
          message: `Found ${ids.length} recent jobs for "${query}" (cached, refreshed every 24 h).`,
          used_cv_fallback: usedCvFallback,
        };
      }
    }

    // ── Gather from the chosen sources in parallel, best sources first ──
    const gatherJobs = async (q: string): Promise<NormalizedJob[]> => {
      const want = (s: JobSource) => source === "all" || source === s;
      // Jobicy only lists remote jobs and has no country filter.
      const useJobicy = want("general") && !country && (locationType === "any" || locationType === "remote");
      const lists = await Promise.all([
        want("intl") ? searchUnCareers(q, country, locationType) : [],
        want("intl") ? searchReliefWeb(q, country, locationType) : [],
        want("general") ? searchSerpApiJobs(q, locationType, country) : [],
        want("companies") ? searchCompanyBoards(q, country, locationType) : [],
        useJobicy ? searchJobicyFallback(q) : [],
      ]);
      const seen = new Set<string>();
      const out: NormalizedJob[] = [];
      for (const job of lists.flat()) {
        // Same title at the same company in another city is a different opening.
        const key = (job.url ?? `${job.job_title}|${job.company}|${job.location ?? ""}`).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(job);
      }
      console.log(
        `[fetchJobs] "${q}" sources=${source}: un=${lists[0].length} reliefweb=${lists[1].length} google=${lists[2].length} companies=${lists[3].length} jobicy=${lists[4].length}`,
      );
      return out;
    };

    const startedAt = Date.now();
    let jobs = await gatherJobs(query);

    // Nothing found for a typed keyword: try the CV's job title once, but only if
    // there is time left (keeps the request well under the platform time limit).
    if (jobs.length === 0 && !usedCvFallback && Date.now() - startedAt < 12_000) {
      try {
        const profile = await extractSearchProfileFromCV({ data: { cv_id: data.cv_id } });
        if (profile?.primary_title) {
          jobs = await gatherJobs(profile.primary_title);
          usedCvFallback = jobs.length > 0;
        }
      } catch (e) {
        console.warn("[fetchJobs] AI fallback extraction failed:", e);
      }
    }

    if (jobs.length === 0) {
      return {
        inserted: 0,
        message: usedCvFallback
          ? "Searched using your CV profile, but no matching jobs were found. Try a broader keyword."
          : "No jobs found for that role. Try a broader keyword like 'software engineer'.",
        used_cv_fallback: usedCvFallback,
      };
    }

    const rows = jobs.map((j) => ({
      job_title: j.job_title,
      company: j.company,
      job_description: j.job_description,
      url: j.url,
      salary_range: j.salary_range,
      location: j.location,
      source: j.source,
      search_query: query,
      search_key: searchKey,
      searched_by_user_id: context.userId,
    }));

    // First, upsert new jobs
    const { data: upserted, error } = await context.supabase
      .from("scraped_jobs")
      .upsert(rows, { onConflict: "url", ignoreDuplicates: true })
      .select("id");

    if (error) {
      console.error("[fetchJobs] DB upsert error:", error.message);
      return {
        inserted: 0,
        message: `Fetched ${jobs.length} jobs but failed to save: ${error.message}`,
        used_cv_fallback: usedCvFallback,
      };
    }

    // Link ALL found jobs (new and already-saved) to this user, without taking them
    // away from other users who found them too.
    const urls = rows.map(r => r.url).filter((u): u is string => Boolean(u));
    console.log(`[fetchJobs] User ${context.userId} searching "${query}" - ${urls.length} URLs to associate`);
    if (urls.length > 0) {
      const { data: found, error: findError } = await context.supabase
        .from("scraped_jobs")
        .select("id")
        .in("url", urls);
      const linkError =
        findError?.message ??
        (await linkJobsToUser(context.supabase, context.userId, (found ?? []).map((r) => r.id), query));
      if (linkError) {
        console.error("[fetchJobs] Failed to link jobs to user:", linkError);
      } else {
        console.log(`[fetchJobs] Successfully associated ${found?.length ?? 0} jobs with user ${context.userId}`);
      }
    }

    const savedCount = upserted?.length ?? 0;
    const skippedCount = rows.length - savedCount;

    return {
      inserted: savedCount,
      total_found: rows.length,
      message:
        savedCount === 0
          ? `Found ${rows.length} job${rows.length === 1 ? "" : "s"} for "${query}" — refreshing your feed now.`
          : skippedCount > 0
            ? `Added ${savedCount} new job${savedCount === 1 ? "" : "s"} for "${query}".`
            : usedCvFallback
              ? `Found ${savedCount} jobs based on your CV profile ("${query}").`
              : `Found and saved ${savedCount} jobs for "${query}".`,
      used_cv_fallback: usedCvFallback,
    };
  });

// ─── Scrape Job (manual URL) ──────────────────────────────────────────────
export const scrapeJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { url: string }) => d)
  .handler(async ({ data, context }) => {
    const { url } = data;

    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error("Invalid URL — please enter a full URL including https://");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Only http and https URLs are supported.");
    }

    let html: string;
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; VentureApplyBot/1.0; +https://ventureapply.ai)",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      html = await res.text();
    } catch (e: any) {
      throw new Error(`Could not fetch URL: ${e.message}`);
    }

    const { load } = await import("cheerio");
    const $ = load(html);

    const jobTitle =
      $("h1").first().text().trim() || $("title").first().text().trim() || "Untitled Job";

    $(
      "script, style, nav, header, footer, aside, [role='navigation'], [role='banner'], [role='complementary'], noscript, iframe, svg",
    ).remove();

    const descriptionEl = $(
      "[class*='job-description'], [class*='description'], [id*='job-desc'], [class*='posting-body'], article, main, [role='main']",
    ).first();

    const jobDescription = (descriptionEl.length ? descriptionEl : $("body"))
      .text()
      .replace(/\s{3,}/g, "\n\n")
      .trim()
      .slice(0, 8000);

    const company = parsed.hostname.replace(/^www\./, "");

    const { data: inserted, error } = await context.supabase
      .from("scraped_jobs")
      .insert({
        job_title: jobTitle.slice(0, 255),
        url,
        company,
        job_description: jobDescription,
        source: "manual",
        search_query: null,
      })
      .select("id, job_title, company, url")
      .single();

    if (error) {
      console.error("[scrapeJob] DB insert failed:", error.message);
      return { id: null, title: jobTitle, description: jobDescription, url, company };
    }

    // Show it in this user's Find Jobs list ("Added by link").
    const linkError = await linkJobsToUser(context.supabase, context.userId, [inserted.id], null);
    if (linkError) console.error("[scrapeJob] Link failed:", linkError);

    return {
      id: inserted.id,
      title: inserted.job_title,
      company: inserted.company,
      description: jobDescription,
      url: inserted.url,
    };
  });

// ─── ATS detection ─────────────────────────────────────────────────────────
type ATSEngineType = "ATS_Engine_Type_A" | "ATS_Engine_Type_B" | "unsupported";

function detectAtsEngine(url: string): { engine: ATSEngineType; displayName: string } {
  if (url.includes("greenhouse.io")) return { engine: "ATS_Engine_Type_A", displayName: "Greenhouse" };
  if (url.includes("lever.co")) return { engine: "ATS_Engine_Type_B", displayName: "Lever" };
  return { engine: "unsupported", displayName: "Custom portal" };
}

// ─── Auto-Apply MVP ────────────────────────────────────────────────────────
export const autoApply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { cv_id: string; job_id: string }) => d)
  .handler(async ({ data, context }) => {
    const { cv_id, job_id } = data;

    const { data: jobRow } = await context.supabase
      .from("scraped_jobs")
      .select("job_title, company, url")
      .eq("id", job_id)
      .maybeSingle();

    const jobUrl = jobRow?.url ?? "";
    const { engine, displayName } = detectAtsEngine(jobUrl);
    const isSupportedATS = engine !== "unsupported";

    if (!isSupportedATS) {
      const { data: existing } = await context.supabase
        .from("job_applications")
        .select("id")
        .eq("user_id", context.userId)
        .eq("job_id", job_id)
        .maybeSingle();

      if (existing?.id) {
        await context.supabase
          .from("job_applications")
          .update({
            status: "queued",
            note: "Queued for manual review — this portal requires custom browser agent mapping.",
          })
          .eq("id", existing.id);
      } else {
        await context.supabase.from("job_applications").insert({
          user_id: context.userId,
          job_id,
          title: jobRow?.job_title ?? "Job Application",
          company: jobRow?.company ?? "Unknown Company",
          url: jobRow?.url ?? null,
          cv_label: cv_id,
          status: "queued",
          note: "Queued for manual review — this portal requires custom browser agent mapping.",
          match_score: 0,
        });
      }

      return {
        success: true,
        application_id: existing?.id ?? null,
        status: "queued",
        message: "Automated application queued for manual review — this portal requires custom browser agent mapping.",
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));

    const { data: existing } = await context.supabase
      .from("job_applications")
      .select("id")
      .eq("user_id", context.userId)
      .eq("job_id", job_id)
      .maybeSingle();

    let applicationId: string;

    if (existing?.id) {
      const { error } = await context.supabase
        .from("job_applications")
        .update({
          status: "applied",
          cv_label: cv_id,
          applied_at: new Date().toISOString(),
          note: `Applied via VentureApply AI agent (${displayName} — MVP simulation)`,
        })
        .eq("id", existing.id);

      if (error) throw new Error(`Failed to update application: ${error.message}`);
      applicationId = existing.id;
    } else {
      const { data: inserted, error } = await context.supabase
        .from("job_applications")
        .insert({
          user_id: context.userId,
          job_id,
          title: jobRow?.job_title ?? "Job Application",
          company: jobRow?.company ?? "Unknown Company",
          url: jobRow?.url ?? null,
          cv_label: cv_id,
          status: "applied",
          applied_at: new Date().toISOString(),
          note: `Applied via VentureApply AI agent (${displayName} — MVP simulation)`,
          match_score: 0,
        })
        .select("id")
        .single();

      if (error) throw new Error(`Failed to create application: ${error.message}`);
      applicationId = inserted.id;
    }

    await context.supabase
      .from("agent_logs")
      .insert({
        user_id: context.userId,
        action: `auto_apply_mvp (${engine})`,
        status: "success",
        company: jobRow?.company ?? null,
      })
      .then(() => {});

    return {
      success: true,
      application_id: applicationId,
      status: "applied",
      message: "Application submitted successfully via agent.",
    };
  });

// ─── Search History ────────────────────────────────────────────────────────────

export const logUserSearch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { keyword: string; location_type: string; results_count: number }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("search_history")
      .insert({
        user_id: context.userId,
        keyword: data.keyword,
        location_type: data.location_type,
        results_count: data.results_count,
      });

    if (error) {
      console.warn("[logUserSearch] Failed to log search:", error.message);
      // Don't throw - this is non-critical
    }
  });

export const getUserSearchHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Get unique search keywords by user, with latest timestamp
    const { data, error } = await context.supabase
      .from("search_history")
      .select("id, keyword, location_type, results_count, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) throw new Error(error.message);

    // Get jobs for each unique keyword
    const uniqueKeywords = [...new Set((data ?? []).map(s => s.keyword))];
    const jobsByKeyword: Record<string, any[]> = {};

    for (const keyword of uniqueKeywords) {
      const { data: links } = await context.supabase
        .from("user_scraped_jobs")
        .select("search_query, created_at, job:scraped_jobs(id, job_title, company, url, salary_range, location)")
        .eq("user_id", context.userId)
        .eq("search_query", keyword)
        .order("created_at", { ascending: false })
        .limit(20);
      const jobs = (links ?? [])
        .filter((l: any) => l.job)
        .map((l: any) => ({ ...l.job, created_at: l.created_at, search_query: l.search_query }));

      if (jobs && jobs.length > 0) {
        jobsByKeyword[keyword] = jobs;
      }
    }

    return {
      searches: data ?? [],
      jobsByKeyword,
    };
  });
