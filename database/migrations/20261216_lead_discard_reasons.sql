ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS rejection_subreason text,
  ADD COLUMN IF NOT EXISTS rejection_observations text;

CREATE OR REPLACE FUNCTION public.validate_lead_discard()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  catalog constant jsonb := $catalog${
  "rechazado": {
    "No hay necesidad en zona": [],
    "No encaja el modelo de colaboración": [],
    "Capacidad operativa insuficiente": [
      "Volumen comercial insuficiente",
      "Capacidad técnica u operativa insuficiente"
    ],
    "Conflicto de interés / canal vetado": [],
    "Colaboración existente con Naturgy": []
  },
  "cierre_sin_acuerdo": {
    "Falta de interés": [
      "Ghosting / no responde",
      "Rechazo explícito",
      "Exclusividad con otra comercializadora",
      "No quiere vender energía"
    ],
    "No encaja el modelo de negocio": [
      "Condiciones económicas",
      "Operativa comercial",
      "Mínimos de volumen",
      "Complejidad administrativa / contractual"
    ]
  }
}$catalog$::jsonb;
  subreasons jsonb;
BEGIN
  IF NEW.status IS NULL OR NEW.status NOT IN ('rechazado', 'cierre_sin_acuerdo') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.status, NEW.rejection_reason, NEW.rejection_subreason, NEW.rejection_observations)
      IS NOT DISTINCT FROM ROW(OLD.status, OLD.rejection_reason, OLD.rejection_subreason, OLD.rejection_observations) THEN
      RETURN NEW;
    END IF;
  END IF;
  subreasons := catalog -> NEW.status::text -> NEW.rejection_reason;
  IF subreasons IS NULL THEN
    RAISE EXCEPTION 'Selecciona un motivo de descarte válido.' USING ERRCODE = '23514';
  END IF;
  IF (jsonb_array_length(subreasons) > 0 AND
      (NEW.rejection_subreason IS NULL OR NOT subreasons ? NEW.rejection_subreason))
    OR (jsonb_array_length(subreasons) = 0 AND NEW.rejection_subreason IS NOT NULL) THEN
    RAISE EXCEPTION 'Selecciona un submotivo de descarte válido.' USING ERRCODE = '23514';
  END IF;
  IF NEW.rejection_observations IS NULL OR NEW.rejection_observations !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'Escribe las observaciones del descarte.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_lead_discard ON public.channels;
CREATE TRIGGER validate_lead_discard
  BEFORE INSERT OR UPDATE OF status, rejection_reason, rejection_subreason, rejection_observations
  ON public.channels FOR EACH ROW EXECUTE FUNCTION public.validate_lead_discard();
