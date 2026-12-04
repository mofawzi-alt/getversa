CREATE OR REPLACE FUNCTION public.get_demographic_poll_result(p_poll_id uuid, p_age_range text DEFAULT NULL::text, p_city text DEFAULT NULL::text)
 RETURNS TABLE(total_votes bigint, percent_a integer, percent_b integer, demo_total bigint, demo_percent_a integer, demo_percent_b integer)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _privileged boolean;
  _age text; _city text; _city2 text;
  _allowed boolean := true;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  _privileged := public.has_role(_uid, 'admin'::app_role) OR EXISTS (
    SELECT 1 FROM polls p WHERE p.id = p_poll_id AND p.campaign_id IS NOT NULL
      AND public.is_campaign_client(_uid, p.campaign_id));

  IF NOT _privileged THEN
    SELECT u.age_range, u.city, u.city_of_residence INTO _age, _city, _city2 FROM users u WHERE u.id = _uid;
    IF p_age_range IS NOT NULL AND p_city IS NOT NULL THEN _allowed := false;
    ELSIF p_age_range IS NOT NULL AND p_age_range IS DISTINCT FROM _age THEN _allowed := false;
    ELSIF p_city IS NOT NULL AND p_city IS DISTINCT FROM _city AND p_city IS DISTINCT FROM _city2 THEN _allowed := false;
    ELSIF p_age_range IS NULL AND p_city IS NULL THEN _allowed := false;
    END IF;
  END IF;

  RETURN QUERY
  WITH agg AS (
    SELECT COUNT(*)::bigint AS t,
      COUNT(*) FILTER (WHERE v.choice = 'A')::bigint AS ta,
      COUNT(*) FILTER (WHERE (p_age_range IS NULL OR v.voter_age_range = p_age_range) AND (p_city IS NULL OR v.voter_city = p_city))::bigint AS d,
      COUNT(*) FILTER (WHERE v.choice = 'A' AND (p_age_range IS NULL OR v.voter_age_range = p_age_range) AND (p_city IS NULL OR v.voter_city = p_city))::bigint AS da
    FROM votes v WHERE v.poll_id = p_poll_id
  ), g AS (
    SELECT t, ta, CASE WHEN _privileged OR (_allowed AND d >= 10) THEN d ELSE 0 END AS d, da FROM agg
  )
  SELECT g.t,
    CASE WHEN g.t > 0 THEN ROUND(g.ta::numeric / g.t * 100)::integer ELSE 0 END,
    CASE WHEN g.t > 0 THEN ROUND((g.t - g.ta)::numeric / g.t * 100)::integer ELSE 0 END,
    g.d,
    CASE WHEN g.d > 0 THEN ROUND(g.da::numeric / g.d * 100)::integer ELSE 0 END,
    CASE WHEN g.d > 0 THEN ROUND((g.d - g.da)::numeric / g.d * 100)::integer ELSE 0 END
  FROM g;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_demographic_poll_result(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_demographic_poll_result(uuid, text, text) TO authenticated, service_role;