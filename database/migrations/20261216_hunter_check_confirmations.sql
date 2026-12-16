CREATE TABLE IF NOT EXISTS public.hunter_check_confirmations (
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  check_key text NOT NULL CHECK (check_key IN (
    'bilateral_contact', 'first_meeting', 'pull_teams_first', 'local_kam',
    'mutual_fit', 'supported_potential', 'office_visit'
  )),
  evidence text NOT NULL DEFAULT '' CHECK (char_length(evidence) <= 1500),
  confirmed_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, check_key)
);

ALTER TABLE public.hunter_check_confirmations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hunter_check_confirmations FROM anon, authenticated;
GRANT SELECT, DELETE ON public.hunter_check_confirmations TO authenticated;
GRANT INSERT (channel_id, check_key, evidence), UPDATE (channel_id, check_key, evidence)
  ON public.hunter_check_confirmations TO authenticated;

CREATE OR REPLACE FUNCTION public.stamp_hunter_check_confirmation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.confirmed_by := auth.uid();
  NEW.confirmed_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_hunter_check_confirmation ON public.hunter_check_confirmations;
CREATE TRIGGER stamp_hunter_check_confirmation
  BEFORE INSERT OR UPDATE ON public.hunter_check_confirmations
  FOR EACH ROW EXECUTE FUNCTION public.stamp_hunter_check_confirmation();

DROP POLICY IF EXISTS hunter_check_access ON public.hunter_check_confirmations;
CREATE POLICY hunter_check_access ON public.hunter_check_confirmations
  FOR ALL TO authenticated
  USING (public.can_access_channel(channel_id))
  WITH CHECK (public.can_access_channel(channel_id));
