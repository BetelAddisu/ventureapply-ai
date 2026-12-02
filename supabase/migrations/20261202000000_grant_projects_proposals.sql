-- Grant projects (PRD 04 P1) and proposals (P2). One user can have several projects; fields / questions /
-- answers are jsonb so new fields need no migration. Private: own rows only.
CREATE TABLE IF NOT EXISTS public.grant_projects (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  fields     jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS grant_projects_user_idx ON public.grant_projects (user_id);
ALTER TABLE public.grant_projects ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.grant_projects TO authenticated;
CREATE POLICY "Own grant projects" ON public.grant_projects
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.grant_proposals (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.grant_projects(id) ON DELETE SET NULL,
  title      text NOT NULL,
  funder     text,
  deadline   text,
  call_url   text,
  call_text  text NOT NULL DEFAULT '',
  call_info  jsonb NOT NULL DEFAULT '{}'::jsonb,  -- eligibility, criteria, amount… extracted from the call
  questions  jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{id, text, limit, unit}]
  answers    jsonb NOT NULL DEFAULT '{}'::jsonb,  -- {questionId: {text, ai, updated_at}}
  status     text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'submitted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS grant_proposals_user_idx ON public.grant_proposals (user_id);
ALTER TABLE public.grant_proposals ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.grant_proposals TO authenticated;
CREATE POLICY "Own grant proposals" ON public.grant_proposals
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
