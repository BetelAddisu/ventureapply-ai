-- Cache key for job searches: "<query>|<location_type>|<country>".
-- Lets fetchJobs reuse results found in the last 24 h instead of calling SerpAPI again.
ALTER TABLE public.scraped_jobs ADD COLUMN IF NOT EXISTS search_key text;
CREATE INDEX IF NOT EXISTS scraped_jobs_search_key_idx
  ON public.scraped_jobs (search_key, created_at DESC);
