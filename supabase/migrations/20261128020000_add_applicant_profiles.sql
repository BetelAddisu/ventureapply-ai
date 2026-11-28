-- Applicant profile: standard application answers (one row per user), stored as jsonb so new
-- fields need no migration. Saved answers: free-text questions the applicant answered once.
CREATE TABLE IF NOT EXISTS public.applicant_profiles (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  fields     jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.applicant_profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.applicant_profiles TO authenticated;
CREATE POLICY "Own applicant profile" ON public.applicant_profiles
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.saved_answers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_key  text NOT NULL,
  question_text text NOT NULL,
  answer        text NOT NULL DEFAULT '',
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, question_key)
);
ALTER TABLE public.saved_answers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_answers TO authenticated;
CREATE POLICY "Own saved answers" ON public.saved_answers
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
