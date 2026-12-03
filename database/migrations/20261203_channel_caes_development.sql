BEGIN;

CREATE TABLE IF NOT EXISTS public.channel_caes_development (
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  year smallint NOT NULL CHECK (year BETWEEN 2023 AND 2100),
  quarter smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  committed_mwh numeric(14,3) CHECK (committed_mwh BETWEEN 0 AND 99999999999.999),
  delivered_mwh numeric(14,3) CHECK (delivered_mwh BETWEEN 0 AND 99999999999.999),
  commercial_followup text NOT NULL DEFAULT '' CHECK (length(commercial_followup) <= 4000),
  next_action text NOT NULL DEFAULT '' CHECK (length(next_action) <= 500),
  next_action_date date,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (channel_id, year, quarter)
);

CREATE OR REPLACE FUNCTION public.can_access_caes_development(target_channel_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT public.can_access_channel(target_channel_id)
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_active)
    AND EXISTS (
      SELECT 1 FROM public.channels c
      WHERE c.id = target_channel_id AND (
        coalesce(c.channel_type, '') ILIKE '%cae%'
        OR coalesce(c.potencial_caes, '') <> ''
        OR EXISTS (
          SELECT 1 FROM public.channel_classifications cc
          JOIN public.channel_classification cl ON cl.id = cc.classification_id
          WHERE cc.channel_id = c.id AND cl.canal ILIKE '%cae%'
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_access_caes_development(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_caes_development(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_channel_caes_development()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := greatest(clock_timestamp(), OLD.updated_at + interval '1 microsecond');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS touch_channel_caes_development ON public.channel_caes_development;
CREATE TRIGGER touch_channel_caes_development BEFORE UPDATE ON public.channel_caes_development
  FOR EACH ROW EXECUTE FUNCTION public.touch_channel_caes_development();

ALTER TABLE public.channel_caes_development ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS caes_development_read ON public.channel_caes_development;
DROP POLICY IF EXISTS caes_development_insert ON public.channel_caes_development;
DROP POLICY IF EXISTS caes_development_update ON public.channel_caes_development;
CREATE POLICY caes_development_read ON public.channel_caes_development
  FOR SELECT TO authenticated USING (public.can_access_caes_development(channel_id));
CREATE POLICY caes_development_insert ON public.channel_caes_development
  FOR INSERT TO authenticated WITH CHECK (public.can_access_caes_development(channel_id));
CREATE POLICY caes_development_update ON public.channel_caes_development
  FOR UPDATE TO authenticated USING (public.can_access_caes_development(channel_id))
  WITH CHECK (public.can_access_caes_development(channel_id));

REVOKE ALL ON public.channel_caes_development FROM anon, authenticated;
GRANT SELECT, INSERT ON public.channel_caes_development TO authenticated;
GRANT UPDATE (committed_mwh, delivered_mwh, commercial_followup, next_action, next_action_date)
  ON public.channel_caes_development TO authenticated;
COMMIT;
