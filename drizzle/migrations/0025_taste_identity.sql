CREATE OR REPLACE FUNCTION public.taste_dimension_sides()
RETURNS TABLE(name text, ord int, side_a text, side_b text)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  VALUES ('Tradition vs Innovation', 1, 'Tradition', 'Innovation'),
         ('Practicality vs Experience', 2, 'Practicality', 'Experience'),
         ('Local vs Global', 3, 'Local', 'Global'),
         ('Budget vs Premium', 4, 'Budget', 'Premium'),
         ('Health vs Indulgence', 5, 'Health', 'Indulgence')
$$;

-- The identity rule: the two strongest clear leanings, written in dimension order ("Local+Budget"), or 'None'.
CREATE OR REPLACE FUNCTION public.taste_identity_key(p_scores jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  WITH lean AS (
    SELECT s.ord,
           CASE WHEN (e->>'score')::numeric > 0 THEN s.side_a ELSE s.side_b END AS leaning,
           abs((e->>'score')::numeric) / ((e->>'votes')::numeric + 4) AS strength
    FROM jsonb_array_elements(coalesce(p_scores, '[]'::jsonb)) e
    JOIN public.taste_dimension_sides() s ON s.name = e->>'name'
    WHERE (e->>'votes')::numeric >= 3 AND (e->>'score')::numeric <> 0
  ), ranked AS (
    SELECT leaning, ord, row_number() OVER (ORDER BY strength DESC, ord) AS rn FROM lean WHERE strength >= 0.15
  )
  SELECT coalesce((SELECT string_agg(leaning, '+' ORDER BY ord) FROM ranked WHERE rn <= 2), 'None')
$$;

-- Scores as they stood before a moment in time, from the full vote history and today's tags.
CREATE OR REPLACE FUNCTION public.taste_scores_before(p_before timestamptz)
RETURNS TABLE(user_id uuid, name text, score numeric, votes int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT v.user_id, d.name::text, sum(CASE WHEN v.choice = 'A' THEN pd.weight_a ELSE pd.weight_b END), count(*)::int
  FROM public.votes v
  JOIN public.poll_dimensions pd ON pd.poll_id = v.poll_id
  JOIN public.dimensions d ON d.id = pd.dimension_id
  WHERE v.user_id IS NOT NULL AND v.choice IN ('A','B') AND v.created_at < p_before
  GROUP BY v.user_id, d.name
$$;

-- Every member's choices and identity as of a moment in time.
CREATE OR REPLACE FUNCTION public.taste_identity_table(p_before timestamptz DEFAULT 'infinity')
RETURNS TABLE(user_id uuid, choices int, identity_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH ch AS (
    SELECT v.user_id, count(*)::int AS n FROM public.votes v
    WHERE v.user_id IS NOT NULL AND v.choice IN ('A','B') AND v.created_at < p_before GROUP BY v.user_id
  ), sc AS (
    SELECT s.user_id, jsonb_agg(jsonb_build_object('name', s.name, 'score', s.score, 'votes', s.votes)) AS j
    FROM public.taste_scores_before(p_before) s GROUP BY s.user_id
  )
  SELECT ch.user_id, ch.n, public.taste_identity_key(sc.j) FROM ch LEFT JOIN sc USING (user_id)
$$;

CREATE OR REPLACE FUNCTION public.get_my_taste_identity()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_choices int; v_scores jsonb; v_key text; v_female boolean;
  v_vs jsonb; v_rarity int; v_shift text; v_full int; v_same int;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;
  SELECT count(*) INTO v_choices FROM votes WHERE user_id = v_uid AND choice IN ('A','B');
  SELECT coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'score', uds.score, 'votes', uds.vote_count)), '[]'::jsonb)
    INTO v_scores FROM user_dimension_scores uds JOIN dimensions d ON d.id = uds.dimension_id WHERE uds.user_id = v_uid;
  v_key := taste_identity_key(v_scores);
  SELECT lower(coalesce(gender, '')) = 'female' INTO v_female FROM users WHERE id = v_uid;

  -- You vs Egypt: only on 100+ Egyptian members with that dimension.
  SELECT coalesce(jsonb_agg(jsonb_build_object('leaning', x.leaning, 'percent', x.pct) ORDER BY x.pct DESC), '[]'::jsonb) INTO v_vs
  FROM (
    SELECT CASE WHEN me.score > 0 THEN s.side_a ELSE s.side_b END AS leaning,
           round(100.0 * count(*) FILTER (WHERE sign(me.score) * o.score / o.vote_count < sign(me.score) * me.score / me.vote_count) / count(*))::int AS pct
    FROM user_dimension_scores me
    JOIN dimensions d ON d.id = me.dimension_id
    JOIN taste_dimension_sides() s ON s.name = d.name
    JOIN user_dimension_scores o ON o.dimension_id = me.dimension_id AND o.vote_count >= 3 AND o.user_id <> me.user_id
    JOIN users u ON u.id = o.user_id AND u.country = 'Egypt'
    WHERE me.user_id = v_uid AND me.vote_count >= 3 AND me.score <> 0
    GROUP BY s.side_a, s.side_b, me.score, me.vote_count
    HAVING count(*) >= 100
  ) x WHERE x.pct >= 50;

  -- Rarity: only for a full identity and on 100+ members who have one.
  IF v_choices >= 20 AND v_key <> 'None' THEN
    SELECT count(*), count(*) FILTER (WHERE t.identity_key = v_key) INTO v_full, v_same
    FROM taste_identity_table() t WHERE t.choices >= 20;
    IF v_full >= 100 THEN v_rarity := greatest(1, round(100.0 * v_same / v_full)::int); END IF;
  END IF;

  -- Monthly shift: the dimension that moved most over the last 30 days (5+ tagged choices this month, 3+ before).
  SELECT CASE WHEN x.delta > 0 THEN s.side_a ELSE s.side_b END INTO v_shift
  FROM (
    SELECT n.name, (n.score / n.votes) - (b.score / b.votes) AS delta
    FROM taste_scores_before('infinity') n
    JOIN taste_scores_before(now() - interval '30 days') b ON b.user_id = n.user_id AND b.name = n.name
    WHERE n.user_id = v_uid AND b.votes >= 3 AND n.votes - b.votes >= 5
  ) x JOIN taste_dimension_sides() s ON s.name = x.name
  WHERE abs(x.delta) >= 0.1
  ORDER BY abs(x.delta) DESC LIMIT 1;

  RETURN jsonb_build_object('choices', v_choices, 'key', v_key, 'female', coalesce(v_female, false),
    'dimensions', v_scores, 'vs_egypt', v_vs, 'rarity_percent', v_rarity, 'shift', v_shift);
END $$;

-- Another member's identity name only (no scores).
CREATE OR REPLACE FUNCTION public.get_member_taste_identity(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_choices int; v_key text; v_female boolean;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS NULL THEN RETURN NULL; END IF;
  SELECT count(*) INTO v_choices FROM votes WHERE user_id = p_user_id AND choice IN ('A','B');
  SELECT taste_identity_key(coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'score', uds.score, 'votes', uds.vote_count)), '[]'::jsonb))
    INTO v_key FROM user_dimension_scores uds JOIN dimensions d ON d.id = uds.dimension_id WHERE uds.user_id = p_user_id;
  SELECT lower(coalesce(gender, '')) = 'female' INTO v_female FROM users WHERE id = p_user_id;
  RETURN jsonb_build_object('choices', v_choices, 'key', v_key, 'female', coalesce(v_female, false));
END $$;

-- For the weekly recap sender (server only).
CREATE OR REPLACE FUNCTION public.taste_identity_for(p_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'choices', (SELECT count(*) FROM votes WHERE user_id = p_user_id AND choice IN ('A','B')),
    'key', (SELECT taste_identity_key(coalesce(jsonb_agg(jsonb_build_object('name', d.name, 'score', uds.score, 'votes', uds.vote_count)), '[]'::jsonb))
            FROM user_dimension_scores uds JOIN dimensions d ON d.id = uds.dimension_id WHERE uds.user_id = p_user_id),
    'female', (SELECT lower(coalesce(gender, '')) = 'female' FROM users WHERE id = p_user_id),
    'shift', (SELECT CASE WHEN x.delta > 0 THEN s.side_a ELSE s.side_b END
              FROM (SELECT n.name, (n.score / n.votes) - (b.score / b.votes) AS delta
                    FROM taste_scores_before('infinity') n
                    JOIN taste_scores_before(now() - interval '30 days') b ON b.user_id = n.user_id AND b.name = n.name
                    WHERE n.user_id = p_user_id AND b.votes >= 3 AND n.votes - b.votes >= 5) x
              JOIN taste_dimension_sides() s ON s.name = x.name
              WHERE abs(x.delta) >= 0.1 ORDER BY abs(x.delta) DESC LIMIT 1))
$$;

-- Admin: one question's result by identity and by leaning, groups of 10+ members only.
CREATE OR REPLACE FUNCTION public.get_identity_results(p_poll_id uuid)
RETURNS TABLE(group_type text, group_key text, members int, votes_a int, votes_b int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN QUERY
  WITH voters AS (
    SELECT v.user_id, v.choice FROM votes v WHERE v.poll_id = p_poll_id AND v.user_id IS NOT NULL AND v.choice IN ('A','B')
  ), by_identity AS (
    SELECT 'identity'::text, t.identity_key, count(*)::int, (count(*) FILTER (WHERE vo.choice = 'A'))::int, (count(*) FILTER (WHERE vo.choice = 'B'))::int
    FROM voters vo JOIN taste_identity_table() t ON t.user_id = vo.user_id
    WHERE t.choices >= 20 AND t.identity_key <> 'None'
    GROUP BY t.identity_key HAVING count(*) >= 10
  ), by_leaning AS (
    SELECT 'leaning'::text, CASE WHEN uds.score > 0 THEN s.side_a ELSE s.side_b END, count(*)::int,
           (count(*) FILTER (WHERE vo.choice = 'A'))::int, (count(*) FILTER (WHERE vo.choice = 'B'))::int
    FROM voters vo
    JOIN user_dimension_scores uds ON uds.user_id = vo.user_id
    JOIN dimensions d ON d.id = uds.dimension_id
    JOIN taste_dimension_sides() s ON s.name = d.name
    WHERE uds.vote_count >= 3 AND abs(uds.score) / (uds.vote_count + 4.0) >= 0.15
    GROUP BY 2 HAVING count(*) >= 10
  )
  SELECT * FROM by_identity UNION ALL SELECT * FROM by_leaning ORDER BY 1, 3 DESC;
END $$;

-- Admin: Egypt's identity distribution by week; identities with under 10 members are merged into 'Other'.
CREATE OR REPLACE FUNCTION public.get_identity_distribution(p_weeks int DEFAULT 8)
RETURNS TABLE(week_end date, identity_key text, members int, total_members int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Admins only'; END IF;
  RETURN QUERY
  WITH weeks AS (
    SELECT ((now() AT TIME ZONE 'Africa/Cairo')::date - (7 * g))::date AS d FROM generate_series(0, least(greatest(p_weeks, 1), 26) - 1) g
  ), ids AS (
    SELECT w.d, t.identity_key AS k
    FROM weeks w
    CROSS JOIN LATERAL taste_identity_table(((w.d + 1)::timestamp AT TIME ZONE 'Africa/Cairo')) t
    JOIN users u ON u.id = t.user_id AND u.country = 'Egypt'
    WHERE t.choices >= 20
  ), counted AS (
    SELECT i.d, i.k, count(*)::int AS n FROM ids i GROUP BY i.d, i.k
  ), merged AS (
    SELECT c.d, CASE WHEN c.n >= 10 THEN c.k ELSE 'Other' END AS k, sum(c.n)::int AS n FROM counted c GROUP BY 1, 2
  )
  SELECT m.d, m.k, m.n, (sum(m.n) OVER (PARTITION BY m.d))::int FROM merged m ORDER BY m.d DESC, m.n DESC;
END $$;

-- Private holding table for the re-checked tags.
CREATE TABLE IF NOT EXISTS public.dimension_tag_import (
  poll_id uuid NOT NULL, dimension_id uuid NOT NULL, weight_a numeric NOT NULL, weight_b numeric NOT NULL
);
ALTER TABLE public.dimension_tag_import ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dimension_tag_import FROM anon, authenticated;

-- Replace one question's tags and recalculate the scores of the members who answered it (server only).
CREATE OR REPLACE FUNCTION public.apply_question_tags(p_poll_id uuid, p_tags jsonb)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_users uuid[]; v_n int;
BEGIN
  DELETE FROM poll_dimensions WHERE poll_id = p_poll_id;
  INSERT INTO poll_dimensions (poll_id, dimension_id, weight_a, weight_b)
  SELECT p_poll_id, d.id, (e->>'weight_a')::numeric, (e->>'weight_b')::numeric
  FROM jsonb_array_elements(coalesce(p_tags, '[]'::jsonb)) e
  JOIN dimensions d ON d.name = e->>'dimension'
  WHERE (e->>'weight_a')::numeric IN (1, -1) AND (e->>'weight_b')::numeric = -(e->>'weight_a')::numeric
  LIMIT 2;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  SELECT array_agg(DISTINCT user_id) INTO v_users FROM votes WHERE poll_id = p_poll_id AND user_id IS NOT NULL;
  IF v_users IS NOT NULL THEN
    DELETE FROM user_dimension_scores WHERE user_id = ANY(v_users);
    INSERT INTO user_dimension_scores (user_id, dimension_id, score, vote_count, updated_at)
    SELECT v.user_id, pd.dimension_id, sum(CASE WHEN v.choice = 'A' THEN pd.weight_a ELSE pd.weight_b END), count(*), now()
    FROM votes v JOIN poll_dimensions pd ON pd.poll_id = v.poll_id
    WHERE v.user_id = ANY(v_users) AND v.choice IN ('A','B')
    GROUP BY v.user_id, pd.dimension_id;
  END IF;
  RETURN v_n;
END $$;

-- Every new or reworded question is sent for tagging.
CREATE OR REPLACE FUNCTION public.queue_question_tagging()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.question IS NOT DISTINCT FROM OLD.question
     AND NEW.option_a IS NOT DISTINCT FROM OLD.option_a AND NEW.option_b IS NOT DISTINCT FROM OLD.option_b THEN
    RETURN NEW;
  END IF;
  BEGIN
    PERFORM public.queue_push(
      url := 'https://jfpwuzifydxlbrrcofjh.supabase.co/functions/v1/tag-question-dimensions',
      body := jsonb_build_object('poll_id', NEW.id::text));
  EXCEPTION WHEN OTHERS THEN
    NULL; -- tagging must never block saving a question
  END;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS queue_question_tagging_insert ON public.polls;
CREATE TRIGGER queue_question_tagging_insert AFTER INSERT ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.queue_question_tagging();
DROP TRIGGER IF EXISTS queue_question_tagging_update ON public.polls;
CREATE TRIGGER queue_question_tagging_update AFTER UPDATE OF question, option_a, option_b ON public.polls
  FOR EACH ROW EXECUTE FUNCTION public.queue_question_tagging();

REVOKE ALL ON FUNCTION public.taste_scores_before(timestamptz), public.taste_identity_table(timestamptz), public.taste_identity_for(uuid),
  public.apply_question_tags(uuid, jsonb), public.queue_question_tagging(),
  public.get_my_taste_identity(), public.get_member_taste_identity(uuid), public.get_identity_results(uuid), public.get_identity_distribution(int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.taste_scores_before(timestamptz), public.taste_identity_table(timestamptz), public.taste_identity_for(uuid),
  public.apply_question_tags(uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_my_taste_identity(), public.get_member_taste_identity(uuid), public.get_identity_results(uuid), public.get_identity_distribution(int)
  TO authenticated, service_role;