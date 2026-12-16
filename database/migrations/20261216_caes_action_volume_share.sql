CREATE OR REPLACE FUNCTION public.is_valid_caes_action_volume_share(shares jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  item record;
  percentage numeric;
  total numeric := 0;
BEGIN
  IF jsonb_typeof(shares) IS DISTINCT FROM 'object' THEN
    RETURN false;
  END IF;

  FOR item IN SELECT key, value FROM jsonb_each(shares) LOOP
    IF item.key NOT IN (
      'Aislamiento', 'Aerotermia', 'Climatización', 'BACS', 'Rehabilitación',
      'ACS', 'Iluminación', 'VE', 'Industrial', 'Otros'
    ) OR jsonb_typeof(item.value) <> 'number' THEN
      RETURN false;
    END IF;
    percentage := item.value::numeric;
    IF percentage < 0 OR percentage > 100 OR percentage <> round(percentage, 2) THEN
      RETURN false;
    END IF;
    total := total + percentage;
  END LOOP;

  RETURN total <= 100;
END;
$$;

ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS caes_action_volume_share jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.channels
  ADD CONSTRAINT channels_caes_action_volume_share_check
  CHECK (public.is_valid_caes_action_volume_share(caes_action_volume_share));
