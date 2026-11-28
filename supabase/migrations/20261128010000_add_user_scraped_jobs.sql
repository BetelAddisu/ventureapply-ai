-- Which user found which job. Replaces the single-owner scraped_jobs.searched_by_user_id,
-- so a shared/cached job can belong to many users' "My searches" at once.
CREATE TABLE IF NOT EXISTS public.user_scraped_jobs (
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id       uuid NOT NULL REFERENCES public.scraped_jobs(id) ON DELETE CASCADE,
  search_query text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);
CREATE INDEX IF NOT EXISTS user_scraped_jobs_user_created_idx
  ON public.user_scraped_jobs (user_id, created_at DESC);

ALTER TABLE public.user_scraped_jobs ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_scraped_jobs TO authenticated;
CREATE POLICY "Users manage own job links" ON public.user_scraped_jobs
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Backfill from the old single-owner column.
INSERT INTO public.user_scraped_jobs (user_id, job_id, search_query, created_at)
SELECT searched_by_user_id, id, search_query, created_at
FROM public.scraped_jobs
WHERE searched_by_user_id IS NOT NULL
  AND searched_by_user_id IN (SELECT id FROM auth.users)
ON CONFLICT DO NOTHING;
