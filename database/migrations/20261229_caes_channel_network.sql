BEGIN;

ALTER TABLE public.channels
  DROP CONSTRAINT IF EXISTS channels_caes_contract_model_check,
  ADD CONSTRAINT channels_caes_contract_model_check CHECK (
    caes_contract_model IN ('model_2_alternative_payer', 'model_3_savings_facilitator', 'aggregator_of_aggregators')
  ),
  ADD COLUMN caes_parent_channel_id uuid,
  ADD COLUMN caes_parent_contract_model text GENERATED ALWAYS AS (
    CASE WHEN caes_parent_channel_id IS NOT NULL THEN 'aggregator_of_aggregators'::text END
  ) STORED,
  ADD CONSTRAINT channels_caes_parent_no_self CHECK (caes_parent_channel_id <> id),
  ADD CONSTRAINT channels_caes_parent_single_level CHECK (
    caes_parent_channel_id IS NULL OR caes_contract_model IS DISTINCT FROM 'aggregator_of_aggregators'
  ),
  ADD CONSTRAINT channels_id_caes_contract_model_key UNIQUE (id, caes_contract_model),
  ADD CONSTRAINT channels_caes_parent_aggregator_fk
    FOREIGN KEY (caes_parent_channel_id, caes_parent_contract_model)
    REFERENCES public.channels (id, caes_contract_model)
    ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE INDEX channels_caes_parent_channel_idx ON public.channels (caes_parent_channel_id)
  WHERE caes_parent_channel_id IS NOT NULL;

CREATE FUNCTION public.check_caes_parent_visibility()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.caes_parent_channel_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.caes_parent_channel_id IS NOT DISTINCT FROM OLD.caes_parent_channel_id THEN
      RETURN NEW;
    END IF;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.channels parent
    WHERE parent.id = NEW.caes_parent_channel_id
      AND parent.caes_contract_model = 'aggregator_of_aggregators'
  ) THEN
    RAISE EXCEPTION 'Selecciona un agregador disponible para vincular al instalador.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER check_caes_parent_visibility
  BEFORE INSERT OR UPDATE OF caes_parent_channel_id ON public.channels
  FOR EACH ROW EXECUTE FUNCTION public.check_caes_parent_visibility();

COMMENT ON COLUMN public.channels.caes_parent_channel_id IS
  'Canal agregador bajo cuyo contrato opera el instalador. Cada canal conserva su alta independiente.';

NOTIFY pgrst, 'reload schema';
COMMIT;
