CREATE OR REPLACE FUNCTION public.get_gender_teaser(p_poll_id uuid)
RETURNS TABLE(male_percent_a integer, female_percent_a integer)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_privileged boolean := false;
  v_visible boolean := false;
  v_m bigint; v_ma bigint; v_f bigint; v_fa bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_poll_id IS NULL THEN
    RETURN;
  END IF;

  SELECT
    (p.campaign_id IS NOT NULL AND public.is_campaign_client(v_uid, p.campaign_id)),
    -- same visibility as the public question rule: active and not a focus-group question
    (p.is_active = true AND (p.campaign_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.poll_campaigns pc
        WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group')))
  INTO v_privileged, v_visible
  FROM public.polls p WHERE p.id = p_poll_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_privileged := COALESCE(v_privileged, false) OR public.has_role(v_uid, 'admin'::app_role);

  IF NOT v_privileged THEN
    IF NOT COALESCE(v_visible, false) THEN
      RETURN;
    END IF;
    -- vote-to-reveal: only someone who has voted on this question
    IF NOT EXISTS (SELECT 1 FROM public.votes v WHERE v.poll_id = p_poll_id AND v.user_id = v_uid) THEN
      RETURN;
    END IF;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE s.g = 'male'),
    COUNT(*) FILTER (WHERE s.g = 'male' AND s.choice = 'A'),
    COUNT(*) FILTER (WHERE s.g = 'female'),
    COUNT(*) FILTER (WHERE s.g = 'female' AND s.choice = 'A')
  INTO v_m, v_ma, v_f, v_fa
  FROM (
    SELECT lower(btrim(v.voter_gender)) AS g, v.choice
    FROM public.votes v
    WHERE v.poll_id = p_poll_id AND v.choice IN ('A', 'B') AND v.voter_gender IS NOT NULL
  ) s;

  -- both groups need at least 10 genuine votes, for every caller
  IF v_m < 10 OR v_f < 10 THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT ROUND(v_ma::numeric / v_m * 100)::integer, ROUND(v_fa::numeric / v_f * 100)::integer;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_gender_teaser(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_gender_teaser(uuid) TO authenticated, service_role;