CREATE TABLE public.app_visits (
  session_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  device_type text NOT NULL,
  surface text NOT NULL,
  utm_source text,
  utm_campaign text
);
CREATE INDEX app_visits_user_created_idx ON public.app_visits (user_id, created_at);
CREATE INDEX app_visits_created_idx ON public.app_visits (created_at);
GRANT SELECT ON public.app_visits TO authenticated;
GRANT ALL ON public.app_visits TO service_role;
ALTER TABLE public.app_visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read visits" ON public.app_visits FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));

CREATE TABLE public.signup_sources (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  device_type text NOT NULL,
  surface text NOT NULL,
  utm_source text,
  utm_campaign text
);
GRANT SELECT ON public.signup_sources TO authenticated;
GRANT ALL ON public.signup_sources TO service_role;
ALTER TABLE public.signup_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read signup sources" ON public.signup_sources FOR SELECT TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));

CREATE OR REPLACE FUNCTION public.record_visit(
  p_session_id uuid,
  p_device text,
  p_surface text,
  p_utm_source text DEFAULT NULL,
  p_utm_campaign text DEFAULT NULL,
  p_signup_utm_source text DEFAULT NULL,
  p_signup_utm_campaign text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_device text := CASE WHEN lower(coalesce(p_device, '')) IN ('android', 'iphone', 'desktop') THEN lower(p_device) ELSE 'other' END;
  v_surface text := CASE WHEN lower(coalesce(p_surface, '')) = 'app' THEN 'app' ELSE 'web' END;
BEGIN
  IF p_session_id IS NULL THEN RETURN; END IF;

  INSERT INTO public.app_visits (session_id, user_id, device_type, surface, utm_source, utm_campaign)
  VALUES (
    p_session_id, v_user, v_device, v_surface,
    nullif(left(btrim(lower(p_utm_source)), 80), ''),
    nullif(left(btrim(p_utm_campaign), 120), '')
  )
  ON CONFLICT (session_id) DO UPDATE
    SET user_id = coalesce(public.app_visits.user_id, excluded.user_id);

  IF v_user IS NOT NULL THEN
    INSERT INTO public.signup_sources (user_id, device_type, surface, utm_source, utm_campaign)
    SELECT u.id, v_device, v_surface,
      nullif(left(btrim(lower(coalesce(p_signup_utm_source, p_utm_source))), 80), ''),
      nullif(left(btrim(coalesce(p_signup_utm_campaign, p_utm_campaign)), 120), '')
    FROM public.users u
    WHERE u.id = v_user AND u.created_at > now() - interval '24 hours'
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
END $$;

REVOKE EXECUTE ON FUNCTION public.record_visit(uuid, text, text, text, text, text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.record_visit(uuid, text, text, text, text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_acquisition_stats(p_days integer DEFAULT 30)
RETURNS TABLE (dimension text, label text, visits bigint, signups bigint, eligible bigint, day2 bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH guard AS (
    SELECT public.has_role(auth.uid(), 'admin'::app_role) AS ok,
           now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))) AS since,
           (now() AT TIME ZONE 'Africa/Cairo')::date AS today
  ),
  su AS (
    SELECT u.id, (u.created_at AT TIME ZONE 'Africa/Cairo')::date AS d,
           s.device_type, s.surface, s.utm_source, s.utm_campaign
    FROM public.users u
    LEFT JOIN public.signup_sources s ON s.user_id = u.id
    CROSS JOIN guard g
    WHERE g.ok AND u.created_at >= g.since
  ),
  su2 AS (
    SELECT su.*,
      (su.d + 2 <= g.today) AS is_eligible,
      (EXISTS (SELECT 1 FROM public.votes v WHERE v.user_id = su.id
                 AND v.created_at >= ((su.d + 1)::timestamp AT TIME ZONE 'Africa/Cairo')
                 AND v.created_at <  ((su.d + 2)::timestamp AT TIME ZONE 'Africa/Cairo'))
       OR EXISTS (SELECT 1 FROM public.app_visits a WHERE a.user_id = su.id
                 AND a.created_at >= ((su.d + 1)::timestamp AT TIME ZONE 'Africa/Cairo')
                 AND a.created_at <  ((su.d + 2)::timestamp AT TIME ZONE 'Africa/Cairo'))) AS came_back
    FROM su CROSS JOIN guard g
  ),
  s_dim AS (
    SELECT 'device' AS dim, CASE WHEN device_type IS NULL THEN 'Not recorded' ELSE device_type || ' · ' || surface END AS lbl, is_eligible, came_back FROM su2
    UNION ALL
    SELECT 'source', CASE WHEN device_type IS NULL THEN 'Not recorded' ELSE coalesce(utm_source, 'No link tag') END, is_eligible, came_back FROM su2
    UNION ALL
    SELECT 'campaign', coalesce(utm_source, '?') || ' / ' || utm_campaign, is_eligible, came_back FROM su2 WHERE utm_campaign IS NOT NULL
  ),
  s_agg AS (
    SELECT dim, lbl, count(*) AS signups,
           count(*) FILTER (WHERE is_eligible) AS eligible,
           count(*) FILTER (WHERE is_eligible AND came_back) AS day2
    FROM s_dim GROUP BY dim, lbl
  ),
  vis AS (
    SELECT a.device_type, a.surface, a.utm_source, a.utm_campaign
    FROM public.app_visits a CROSS JOIN guard g
    WHERE g.ok AND a.created_at >= g.since
  ),
  v_dim AS (
    SELECT 'device' AS dim, device_type || ' · ' || surface AS lbl FROM vis
    UNION ALL
    SELECT 'source', coalesce(utm_source, 'No link tag') FROM vis
    UNION ALL
    SELECT 'campaign', coalesce(utm_source, '?') || ' / ' || utm_campaign FROM vis WHERE utm_campaign IS NOT NULL
  ),
  v_agg AS (SELECT dim, lbl, count(*) AS visits FROM v_dim GROUP BY dim, lbl)
  SELECT coalesce(s.dim, v.dim), coalesce(s.lbl, v.lbl),
         coalesce(v.visits, 0), coalesce(s.signups, 0), coalesce(s.eligible, 0), coalesce(s.day2, 0)
  FROM s_agg s FULL JOIN v_agg v ON v.dim = s.dim AND v.lbl = s.lbl
  ORDER BY 1, 4 DESC, 3 DESC
$$;

REVOKE EXECUTE ON FUNCTION public.get_acquisition_stats(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_acquisition_stats(integer) TO authenticated, service_role;