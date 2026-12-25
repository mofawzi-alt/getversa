-- Fixed, pseudo-random 20% of members who keep the normal Home feed, so personalized members have a fair comparison.
CREATE OR REPLACE FUNCTION public.feed_holdout(p_user uuid)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p_user IS NOT NULL AND (('x' || substr(md5(p_user::text || ':home-personalization-v1'), 1, 7))::bit(28)::int % 5) = 0
$$;
REVOKE EXECUTE ON FUNCTION public.feed_holdout(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.feed_holdout(uuid) TO authenticated, service_role;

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
    'holdout', public.feed_holdout(me.id),
    'categories', (SELECT coalesce(jsonb_agg(jsonb_build_object('category', category, 'answered', answered, 'liked', liked, 'skipped', skipped)), '[]'::jsonb) FROM cats),
    'dimensions', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'score', uds.score, 'votes', uds.vote_count)), '[]'::jsonb)
                   FROM public.user_dimension_scores uds JOIN public.dimensions d ON d.id = uds.dimension_id
                   WHERE uds.user_id = me.id)
  ) END
  FROM me
$$;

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
  VALUES (v_user, (now() AT TIME ZONE 'Africa/Cairo')::date, v_eligible,
          coalesce(p_personalized, false) AND v_eligible AND NOT public.feed_holdout(v_user))
  ON CONFLICT (user_id, day) DO UPDATE
    SET eligible = public.feed_mode_days.eligible OR excluded.eligible,
        personalized = public.feed_mode_days.personalized OR excluded.personalized;
END $$;