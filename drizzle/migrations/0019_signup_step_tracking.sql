ALTER TABLE public.app_visits
  ADD COLUMN signup_shown_at timestamptz,
  ADD COLUMN account_created_at timestamptz,
  ADD COLUMN profile_completed_at timestamptz;

CREATE OR REPLACE FUNCTION public.record_signup_step(p_session_id uuid, p_step text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF p_session_id IS NULL THEN RETURN; END IF;

  IF p_step = 'shown' THEN
    UPDATE public.app_visits SET signup_shown_at = now()
    WHERE session_id = p_session_id AND signup_shown_at IS NULL AND created_at > now() - interval '2 days';

  ELSIF p_step = 'created' THEN
    IF v_user IS NULL THEN RETURN; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = v_user AND u.created_at > now() - interval '24 hours') THEN RETURN; END IF;
    IF EXISTS (SELECT 1 FROM public.app_visits a WHERE a.user_id = v_user AND a.account_created_at IS NOT NULL) THEN RETURN; END IF;
    UPDATE public.app_visits SET account_created_at = now(), user_id = v_user
    WHERE session_id = p_session_id AND (user_id IS NULL OR user_id = v_user);

  ELSIF p_step = 'completed' THEN
    IF v_user IS NULL THEN RETURN; END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = v_user AND u.created_at > now() - interval '30 days'
        AND coalesce(btrim(u.age_range), '') <> '' AND coalesce(btrim(u.gender), '') <> ''
        AND coalesce(btrim(u.country), '') <> '' AND coalesce(btrim(u.city), '') <> ''
    ) THEN RETURN; END IF;
    IF EXISTS (SELECT 1 FROM public.app_visits a WHERE a.user_id = v_user AND a.profile_completed_at IS NOT NULL) THEN RETURN; END IF;
    UPDATE public.app_visits SET profile_completed_at = now(), user_id = v_user
    WHERE session_id = p_session_id AND (user_id IS NULL OR user_id = v_user);
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.record_signup_step(uuid, text) FROM public;
GRANT EXECUTE ON FUNCTION public.record_signup_step(uuid, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_signup_funnel(p_days integer DEFAULT 30)
RETURNS TABLE (dimension text, label text, shown bigint, created bigint, completed bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH guard AS (
    SELECT public.has_role(auth.uid(), 'admin'::app_role) AS ok,
           now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))) AS since
  ),
  vis AS (
    SELECT a.device_type, a.surface, a.utm_source,
           (a.signup_shown_at IS NOT NULL) AS s, (a.account_created_at IS NOT NULL) AS c, (a.profile_completed_at IS NOT NULL) AS p
    FROM public.app_visits a CROSS JOIN guard g
    WHERE g.ok AND a.created_at >= g.since
      AND (a.signup_shown_at IS NOT NULL OR a.account_created_at IS NOT NULL OR a.profile_completed_at IS NOT NULL)
  ),
  dims AS (
    SELECT 'total' AS dim, 'All' AS lbl, s, c, p FROM vis
    UNION ALL SELECT 'device', device_type || ' · ' || surface, s, c, p FROM vis
    UNION ALL SELECT 'source', coalesce(utm_source, 'No link tag'), s, c, p FROM vis
  )
  SELECT dim, lbl, count(*) FILTER (WHERE s), count(*) FILTER (WHERE c), count(*) FILTER (WHERE p)
  FROM dims GROUP BY dim, lbl ORDER BY 1, 3 DESC
$$;

REVOKE EXECUTE ON FUNCTION public.get_signup_funnel(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_signup_funnel(integer) TO authenticated, service_role;