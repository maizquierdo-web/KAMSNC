BEGIN;

ALTER TABLE public.channels ADD COLUMN caes_is_installer boolean NOT NULL DEFAULT false;

UPDATE public.channels
SET caes_is_installer = true
WHERE caes_parent_channel_id IS NOT NULL;

ALTER TABLE public.channels ADD CONSTRAINT channels_caes_installer_label_check CHECK (
  (caes_parent_channel_id IS NULL OR caes_is_installer)
  AND (NOT caes_is_installer OR caes_contract_model IS DISTINCT FROM 'aggregator_of_aggregators')
);

NOTIFY pgrst, 'reload schema';
COMMIT;
