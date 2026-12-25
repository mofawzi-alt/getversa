CREATE TABLE public.feed_mode_days (
  user_id uuid NOT NULL,
  day date NOT NULL,
  eligible boolean NOT NULL DEFAULT false,
  personalized boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
CREATE INDEX feed_mode_days_day_idx ON public.feed_mode_days (day);
GRANT ALL ON public.feed_mode_days TO service_role;
ALTER TABLE public.feed_mode_days ENABLE ROW LEVEL SECURITY;
-- No policies on purpose: rows are written and read only through the functions below.

-- The signed-in member's own taste, used to arrange their Home. Never another member's.
CREATE OR REPLACE FUNCTION public.get_my_feed_taste()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (SELECT auth.uid() AS id),
  answered AS (
    SELECT coalesce(p.category, '') AS category, count(*) AS n
    FROM public.votes v JOIN public.polls p ON p.id = v.poll_id, me
    WHERE v.user_id = me.id AND v.choice IN ('A','B') GROUP BY 1
  ),
  liked AS (
    SELECT coalesce(p.category, '') AS category, count(*) AS n
    FROM public.poll_reactions r JOIN public.polls p ON p.id = r.poll_id, me
    WHERE r.user_id = me.id AND r.reaction = 'like' GROUP BY 1
  ),
  skipped AS (
    SELECT coalesce(p.category, '') AS category, count(*) AS n
    FROM public.skipped_polls s JOIN public.polls p ON p.id = s.poll_id, me
    WHERE s.user_id = me.id GROUP BY 1
  ),
  cats AS (
    SELECT c.category, coalesce(a.n, 0) AS answered, coalesce(l.n, 0) AS liked, coalesce(s.n, 0) AS skipped
    FROM (SELECT category FROM answered UNION SELECT category FROM liked UNION SELECT category FROM skipped) c
    LEFT JOIN answered a USING (category) LEFT JOIN liked l USING (category) LEFT JOIN skipped s USING (category)
  )
  SELECT CASE WHEN me.id IS NULL THEN NULL ELSE jsonb_build_object(
    'choices', (SELECT coalesce(sum(n), 0) FROM answered),
    'categories', (SELECT coalesce(jsonb_agg(jsonb_build_object('category', category, 'answered', answered, 'liked', liked, 'skipped', skipped)), '[]'::jsonb) FROM cats),
    'dimensions', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'score', uds.score, 'votes', uds.vote_count)), '[]'::jsonb)
                   FROM public.user_dimension_scores uds JOIN public.dimensions d ON d.id = uds.dimension_id
                   WHERE uds.user_id = me.id)
  ) END
  FROM me
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_feed_taste() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_feed_taste() TO authenticated, service_role;

-- Tags of the questions in the main Home feed: category, decision dimensions, and whether the
-- question is one everyone gets in the same place (brand, pinned, featured or released in the last 48 hours).
CREATE OR REPLACE FUNCTION public.get_home_feed_signals()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_object_agg(p.id, jsonb_build_object(
    'category', p.category,
    'shared', (p.campaign_id IS NOT NULL
               OR coalesce(p.starts_at, p.created_at) > now() - interval '48 hours'
               OR EXISTS (SELECT 1 FROM public.pinned_polls pp WHERE pp.poll_id = p.id)
               OR EXISTS (SELECT 1 FROM public.featured_polls fp WHERE fp.poll_id = p.id)
               OR EXISTS (SELECT 1 FROM public.sponsored_polls sp WHERE sp.poll_id = p.id)
               OR EXISTS (SELECT 1 FROM public.campaign_polls cp WHERE cp.poll_id = p.id)),
    'dimensions', coalesce((SELECT jsonb_agg(d.name) FROM public.poll_dimensions pd JOIN public.dimensions d ON d.id = pd.dimension_id WHERE pd.poll_id = p.id), '[]'::jsonb)
  )), '{}'::jsonb)
  FROM public.polls p
  WHERE p.is_active = true
    AND (p.starts_at IS NULL OR p.starts_at <= now())
    AND (p.ends_at IS NULL OR p.ends_at > now())
    AND (p.campaign_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM public.poll_campaigns pc
          WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group'))
$$;
REVOKE EXECUTE ON FUNCTION public.get_home_feed_signals() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_home_feed_signals() TO authenticated, service_role;

-- Records, once per member per Cairo day, whether Home was personalized. Eligibility is counted here, not taken from the app.
CREATE OR REPLACE FUNCTION public.record_feed_mode(p_personalized boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_eligible boolean;
BEGIN
  IF v_user IS NULL THEN RETURN; END IF;
  SELECT count(*) >= 20 INTO v_eligible FROM public.votes v WHERE v.user_id = v_user AND v.choice IN ('A','B');
  INSERT INTO public.feed_mode_days (user_id, day, eligible, personalized)
  VALUES (v_user, (now() AT TIME ZONE 'Africa/Cairo')::date, v_eligible, coalesce(p_personalized, false) AND v_eligible)
  ON CONFLICT (user_id, day) DO UPDATE
    SET eligible = public.feed_mode_days.eligible OR excluded.eligible,
        personalized = public.feed_mode_days.personalized OR excluded.personalized;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_feed_mode(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_feed_mode(boolean) TO authenticated, service_role;

-- Admin only: personalized vs not personalized members, per day a member used Home.
CREATE OR REPLACE FUNCTION public.get_personalization_comparison(p_days integer DEFAULT 30)
RETURNS TABLE (grp text, members bigint, member_days bigint, visits bigint, picks bigint,
               day2_base bigint, day2_back bigint, day7_base bigint, day7_back bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH guard AS (
    SELECT public.has_role(auth.uid(), 'admin'::app_role) AS ok,
           (now() AT TIME ZONE 'Africa/Cairo')::date AS today,
           greatest(1, least(coalesce(p_days, 30), 365)) AS span
  ),
  days AS (
    SELECT f.user_id, f.day,
           CASE WHEN f.personalized THEN 'personalized' WHEN f.eligible THEN 'not_personalized_20_plus' ELSE 'under_20' END AS grp,
           g.today
    FROM public.feed_mode_days f CROSS JOIN guard g
    WHERE g.ok AND f.day >= g.today - g.span
  ),
  measured AS (
    SELECT d.*,
      (SELECT count(*) FROM public.app_visits a WHERE a.user_id = d.user_id
         AND a.created_at >= (d.day::timestamp AT TIME ZONE 'Africa/Cairo')
         AND a.created_at <  ((d.day + 1)::timestamp AT TIME ZONE 'Africa/Cairo')) AS visits,
      (SELECT count(*) FROM public.votes v WHERE v.user_id = d.user_id AND v.choice IN ('A','B')
         AND v.created_at >= (d.day::timestamp AT TIME ZONE 'Africa/Cairo')
         AND v.created_at <  ((d.day + 1)::timestamp AT TIME ZONE 'Africa/Cairo')) AS picks,
      (EXISTS (SELECT 1 FROM public.votes v WHERE v.user_id = d.user_id
                 AND v.created_at >= ((d.day + 1)::timestamp AT TIME ZONE 'Africa/Cairo')
                 AND v.created_at <  ((d.day + 2)::timestamp AT TIME ZONE 'Africa/Cairo'))
       OR EXISTS (SELECT 1 FROM public.app_visits a WHERE a.user_id = d.user_id
                 AND a.created_at >= ((d.day + 1)::timestamp AT TIME ZONE 'Africa/Cairo')
                 AND a.created_at <  ((d.day + 2)::timestamp AT TIME ZONE 'Africa/Cairo'))) AS back2,
      (EXISTS (SELECT 1 FROM public.votes v WHERE v.user_id = d.user_id
                 AND v.created_at >= ((d.day + 6)::timestamp AT TIME ZONE 'Africa/Cairo')
                 AND v.created_at <  ((d.day + 7)::timestamp AT TIME ZONE 'Africa/Cairo'))
       OR EXISTS (SELECT 1 FROM public.app_visits a WHERE a.user_id = d.user_id
                 AND a.created_at >= ((d.day + 6)::timestamp AT TIME ZONE 'Africa/Cairo')
                 AND a.created_at <  ((d.day + 7)::timestamp AT TIME ZONE 'Africa/Cairo'))) AS back7
    FROM days d
  )
  SELECT grp, count(DISTINCT user_id), count(*), sum(greatest(visits, 1))::bigint, sum(picks)::bigint,
         count(*) FILTER (WHERE day + 2 <= today), count(*) FILTER (WHERE day + 2 <= today AND back2),
         count(*) FILTER (WHERE day + 7 <= today), count(*) FILTER (WHERE day + 7 <= today AND back7)
  FROM measured GROUP BY grp ORDER BY grp
$$;
REVOKE EXECUTE ON FUNCTION public.get_personalization_comparison(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_personalization_comparison(integer) TO authenticated, service_role;