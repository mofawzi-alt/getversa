CREATE TABLE public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz
);
GRANT ALL ON public.notification_outbox TO service_role;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
CREATE INDEX notification_outbox_unclaimed_idx ON public.notification_outbox (created_at) WHERE claimed_at IS NULL;

CREATE TABLE public.social_event_dispatches (
  key text PRIMARY KEY,
  recipient_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.social_event_dispatches TO service_role;
ALTER TABLE public.social_event_dispatches ENABLE ROW LEVEL SECURITY;

-- Database triggers queue the exact payload here and pass only the row id to the
-- edge function, which delivers each queued row once. No credential is needed
-- and a caller cannot choose recipients or content.
CREATE OR REPLACE FUNCTION public.queue_push(url text, headers jsonb DEFAULT '{}'::jsonb, body jsonb DEFAULT '{}'::jsonb)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  _id uuid;
  _target text := substring(url from 'functions/v1/([a-z0-9-]+)');
BEGIN
  INSERT INTO public.notification_outbox (target, payload) VALUES (_target, body) RETURNING id INTO _id;
  RETURN net.http_post(
    url := url,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object('outbox_id', _id)
  );
END;
$fn$;
REVOKE EXECUTE ON FUNCTION public.queue_push(text, jsonb, jsonb) FROM public, anon, authenticated;

DO $mig$
DECLARE
  fn text;
  def text;
  newdef text;
BEGIN
  FOREACH fn IN ARRAY ARRAY['handle_new_message','notify_live_ask_asker_on_vote','fire_campaign_launch_notification','notify_new_poll'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = fn;
    newdef := replace(def, 'PERFORM net.http_post(', 'PERFORM public.queue_push(');
    IF newdef = def THEN
      RAISE EXCEPTION 'call not rewritten in %', fn;
    END IF;
    EXECUTE newdef;
  END LOOP;
END
$mig$;