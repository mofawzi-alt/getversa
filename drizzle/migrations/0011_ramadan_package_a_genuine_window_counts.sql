-- Genuine aggregate totals per question for a time window. Returns counts only, never vote rows.
CREATE OR REPLACE FUNCTION public.get_genuine_poll_counts_window(
  p_since timestamptz,
  p_until timestamptz DEFAULT NULL,
  p_poll_ids uuid[] DEFAULT NULL
)
RETURNS TABLE(poll_id uuid, real_votes_a integer, real_votes_b integer)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := v_uid IS NOT NULL AND public.has_role(v_uid, 'admin');
  -- Whole-hour bounds (rounded outwards) so a window cannot isolate a single vote's moment.
  v_since timestamptz := date_trunc('hour', p_since);
  v_until timestamptz := CASE WHEN p_until IS NULL THEN NULL ELSE date_trunc('hour', p_until) + interval '1 hour' END;
BEGIN
  IF p_since IS NULL THEN
    RAISE EXCEPTION 'A start time is required';
  END IF;
  IF p_since < now() - interval '35 days' THEN
    RAISE EXCEPTION 'The period is too long';
  END IF;
  IF p_poll_ids IS NOT NULL AND cardinality(p_poll_ids) > 1000 THEN
    RAISE EXCEPTION 'Too many questions requested';
  END IF;

  RETURN QUERY
  SELECT p.id,
         (COUNT(v.id) FILTER (WHERE v.choice = 'A'))::integer,
         (COUNT(v.id) FILTER (WHERE v.choice = 'B'))::integer
  FROM public.votes v
  JOIN public.polls p ON p.id = v.poll_id
  WHERE v.created_at >= v_since
    AND (v_until IS NULL OR v.created_at < v_until)
    AND v.choice IN ('A', 'B')
    AND (p_poll_ids IS NULL OR p.id = ANY(p_poll_ids))
    AND (
      v_admin
      -- same visibility as get_genuine_poll_counts: active and not a focus-group question
      OR (p.is_active = true AND (p.campaign_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.poll_campaigns pc
            WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group')))
      OR (v_uid IS NOT NULL AND p.campaign_id IS NOT NULL AND public.is_campaign_client(v_uid, p.campaign_id))
    )
  GROUP BY p.id
  ORDER BY COUNT(v.id) DESC, p.id
  LIMIT 1000;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_genuine_poll_counts_window(timestamptz, timestamptz, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_genuine_poll_counts_window(timestamptz, timestamptz, uuid[]) TO anon, authenticated, service_role;