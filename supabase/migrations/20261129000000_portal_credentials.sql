-- Saved job-portal logins for the VentureApply Assistant. Passwords are AES-256-GCM encrypted on the
-- server (key only in Vercel env CREDENTIALS_KEY); the database never sees plain text.
CREATE TABLE IF NOT EXISTS public.portal_credentials (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  host         text NOT NULL,
  username     text NOT NULL,
  password_enc text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, host)
);
ALTER TABLE public.portal_credentials ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_credentials TO authenticated;
CREATE POLICY "Own portal credentials" ON public.portal_credentials
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
