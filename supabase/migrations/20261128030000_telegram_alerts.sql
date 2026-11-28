-- Telegram linking (one-time code for t.me/<bot>?start=<code>) and daily job alerts.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telegram_link_code text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telegram_link_created_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS profiles_telegram_link_code_idx ON public.profiles (telegram_link_code) WHERE telegram_link_code IS NOT NULL;

-- Saved searches that run daily.
CREATE TABLE IF NOT EXISTS public.job_alerts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query       text NOT NULL,
  country     text,
  work_type   text NOT NULL DEFAULT 'any',
  source      text NOT NULL DEFAULT 'all',
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  last_run_at timestamptz
);
CREATE INDEX IF NOT EXISTS job_alerts_user_idx ON public.job_alerts (user_id);
ALTER TABLE public.job_alerts ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_alerts TO authenticated;
CREATE POLICY "Own job alerts" ON public.job_alerts
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Jobs already sent to a user, so alerts only contain new jobs.
CREATE TABLE IF NOT EXISTS public.alert_sent_jobs (
  user_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_url  text NOT NULL,
  sent_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_url)
);
ALTER TABLE public.alert_sent_jobs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.alert_sent_jobs TO authenticated;
CREATE POLICY "Own sent jobs" ON public.alert_sent_jobs FOR SELECT TO authenticated USING (auth.uid() = user_id);
