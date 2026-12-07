BEGIN;
CREATE TABLE IF NOT EXISTS public.channel_caes_annual_commitments (
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  year smallint NOT NULL CHECK (year BETWEEN 2023 AND 2100),
  committed_mwh numeric(14,3) NOT NULL CHECK (committed_mwh BETWEEN 0 AND 99999999999.999),
  PRIMARY KEY (channel_id, year)
);
ALTER TABLE public.channel_caes_annual_commitments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS annual_commitment_access ON public.channel_caes_annual_commitments;
CREATE POLICY annual_commitment_access ON public.channel_caes_annual_commitments
  FOR ALL TO authenticated USING (public.can_access_caes_development(channel_id))
  WITH CHECK (public.can_access_caes_development(channel_id));
REVOKE ALL ON public.channel_caes_annual_commitments FROM anon, authenticated;
GRANT SELECT, INSERT ON public.channel_caes_annual_commitments TO authenticated;
GRANT UPDATE (committed_mwh) ON public.channel_caes_annual_commitments TO authenticated;
COMMIT;
