-- Skip per-question notifications only for campaign-owned polls.
-- Preserve the existing daily-poll body, recipients and delivery unchanged.
DO $migration$
DECLARE
  original text := pg_get_functiondef('public.notify_new_poll()'::regprocedure);
  updated text;
BEGIN
  updated := replace(original, E'BEGIN\n  IF NEW.is_active = true THEN',
    E'BEGIN\n  -- Campaign launch uses its single targeted announcement, not one per poll.\n  IF NEW.campaign_id IS NOT NULL THEN\n    RETURN NEW;\n  END IF;\n\n  IF NEW.is_active = true THEN');
  IF updated = original THEN
    RAISE EXCEPTION 'notify_new_poll entry point changed; refusing to alter daily notifications';
  END IF;
  EXECUTE updated;
END;
$migration$;
