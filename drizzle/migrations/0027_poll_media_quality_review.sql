CREATE TABLE public.poll_media_quality (
  poll_id uuid PRIMARY KEY REFERENCES public.polls(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','passed','borderline','flagged','fixed','held')),
  source text NOT NULL DEFAULT 'manual',
  issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  after_issues jsonb,
  before_media jsonb NOT NULL DEFAULT '{}'::jsonb,
  after_media jsonb,
  attempts integer NOT NULL DEFAULT 0,
  activate_on_pass boolean NOT NULL DEFAULT false,
  last_error text,
  checked_at timestamptz,
  flagged_at timestamptz,
  fixed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.poll_media_quality ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read media quality" ON public.poll_media_quality
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE TABLE public.media_quality_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.media_quality_settings (id, enabled) VALUES (true, false);
ALTER TABLE public.media_quality_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read media quality settings" ON public.media_quality_settings
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE OR REPLACE FUNCTION public.get_media_quality_weekly()
RETURNS TABLE(checked bigint, flagged bigint, fixed bigint, reasons jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'admin required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH reason_counts AS (
    SELECT issue->>'reason' AS reason, count(*) AS n
    FROM public.poll_media_quality q
    CROSS JOIN LATERAL jsonb_array_elements(q.issues) issue
    WHERE q.checked_at >= date_trunc('week', now())
    GROUP BY issue->>'reason'
    ORDER BY count(*) DESC
    LIMIT 8
  )
  SELECT
    count(*) FILTER (WHERE q.checked_at >= date_trunc('week', now())) AS checked,
    count(*) FILTER (WHERE q.flagged_at >= date_trunc('week', now())) AS flagged,
    count(*) FILTER (WHERE q.fixed_at >= date_trunc('week', now())) AS fixed,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('reason', r.reason, 'count', r.n) ORDER BY r.n DESC) FROM reason_counts r), '[]'::jsonb) AS reasons
  FROM public.poll_media_quality q;
END;
$$;

-- Prepared for owner-approved activation. While disabled, saving a question is unchanged.
CREATE OR REPLACE FUNCTION public.hold_poll_for_media_quality()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_enabled boolean;
BEGIN
  SELECT enabled INTO v_enabled FROM public.media_quality_settings WHERE id = true;
  IF NOT COALESCE(v_enabled, false) THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.image_a_url IS NOT DISTINCT FROM OLD.image_a_url
     AND NEW.image_b_url IS NOT DISTINCT FROM OLD.image_b_url
     AND NEW.video_url IS NOT DISTINCT FROM OLD.video_url
     AND NEW.video_a_url IS NOT DISTINCT FROM OLD.video_a_url
     AND NEW.video_b_url IS NOT DISTINCT FROM OLD.video_b_url THEN
    RETURN NEW;
  END IF;
  IF NEW.is_active THEN NEW.is_active := false; END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.queue_poll_media_quality()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_enabled boolean;
  v_activate boolean;
BEGIN
  SELECT enabled INTO v_enabled FROM public.media_quality_settings WHERE id = true;
  IF NOT COALESCE(v_enabled, false) THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.image_a_url IS NOT DISTINCT FROM OLD.image_a_url
     AND NEW.image_b_url IS NOT DISTINCT FROM OLD.image_b_url
     AND NEW.video_url IS NOT DISTINCT FROM OLD.video_url
     AND NEW.video_a_url IS NOT DISTINCT FROM OLD.video_a_url
     AND NEW.video_b_url IS NOT DISTINCT FROM OLD.video_b_url THEN
    RETURN NEW;
  END IF;
  v_activate := CASE WHEN TG_OP = 'INSERT' THEN true ELSE OLD.is_active END;
  BEGIN
    PERFORM public.queue_push(
      url := 'https://jfpwuzifydxlbrrcofjh.supabase.co/functions/v1/review-poll-media',
      body := jsonb_build_object('poll_id', NEW.id::text, 'action', 'repair', 'activate', v_activate, 'source', 'new_question'));
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

CREATE TRIGGER hold_poll_for_media_quality
  BEFORE INSERT OR UPDATE OF image_a_url, image_b_url, video_url, video_a_url, video_b_url ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.hold_poll_for_media_quality();
CREATE TRIGGER queue_poll_media_quality
  AFTER INSERT OR UPDATE OF image_a_url, image_b_url, video_url, video_a_url, video_b_url ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.queue_poll_media_quality();

REVOKE ALL ON FUNCTION public.get_media_quality_weekly(), public.hold_poll_for_media_quality(), public.queue_poll_media_quality()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_media_quality_weekly() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hold_poll_for_media_quality(), public.queue_poll_media_quality() TO service_role;