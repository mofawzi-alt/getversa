CREATE OR REPLACE FUNCTION public.apply_media_quality_images(p_poll_id uuid, p_image_a_url text DEFAULT NULL, p_image_b_url text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM set_config('media_quality.internal', 'on', true);
  UPDATE public.polls
  SET image_a_url = COALESCE(p_image_a_url, image_a_url),
      image_b_url = COALESCE(p_image_b_url, image_b_url)
  WHERE id = p_poll_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Question not found' USING ERRCODE = '22023'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.hold_poll_for_media_quality()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_enabled boolean;
BEGIN
  IF current_setting('media_quality.internal', true) = 'on' THEN RETURN NEW; END IF;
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
  IF current_setting('media_quality.internal', true) = 'on' THEN RETURN NEW; END IF;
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

REVOKE ALL ON FUNCTION public.apply_media_quality_images(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_media_quality_images(uuid, text, text) TO service_role;