CREATE OR REPLACE FUNCTION public.get_public_profile_cards(user_ids uuid[] DEFAULT NULL::uuid[])
RETURNS TABLE(
  id uuid,
  username text,
  avatar_url text,
  points integer,
  current_streak integer,
  longest_streak integer,
  prediction_accuracy integer,
  prediction_total integer,
  verified_public_figure boolean,
  verified_category text,
  created_at timestamp with time zone,
  is_private boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.id,
    u.username,
    u.avatar_url,
    u.points,
    u.current_streak,
    u.longest_streak,
    u.prediction_accuracy,
    u.prediction_total,
    u.verified_public_figure,
    u.verified_category,
    u.created_at,
    u.is_private
  FROM public.users AS u
  WHERE user_ids IS NULL OR u.id = ANY(user_ids);
$$;

REVOKE ALL ON FUNCTION public.get_public_profile_cards(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_profile_cards(uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_community_profile_stats(joined_since timestamp with time zone DEFAULT NULL)
RETURNS TABLE(
  total_users bigint,
  joined_since_count bigint,
  users_with_fewer_points bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COUNT(*) AS total_users,
    COUNT(*) FILTER (
      WHERE joined_since IS NOT NULL AND u.created_at >= joined_since
    ) AS joined_since_count,
    COUNT(*) FILTER (
      WHERE COALESCE(u.points, 0) < COALESCE((
        SELECT own.points FROM public.users AS own WHERE own.id = auth.uid()
      ), 0)
    ) AS users_with_fewer_points
  FROM public.users AS u;
$$;

REVOKE ALL ON FUNCTION public.get_community_profile_stats(timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_community_profile_stats(timestamp with time zone) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_follower_demographics(user_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  gender_counts jsonb;
  age_counts jsonb;
  country_counts jsonb;
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'brand_client'::public.app_role)
  ) THEN
    RETURN jsonb_build_object(
      'gender', '{}'::jsonb,
      'age', '{}'::jsonb,
      'country', '{}'::jsonb
    );
  END IF;

  SELECT COALESCE(jsonb_object_agg(gender, amount), '{}'::jsonb)
  INTO gender_counts
  FROM (
    SELECT u.gender, COUNT(*) AS amount
    FROM public.users AS u
    WHERE u.id = ANY(user_ids) AND u.gender IS NOT NULL
    GROUP BY u.gender
  ) AS counts;

  SELECT COALESCE(jsonb_object_agg(age_range, amount), '{}'::jsonb)
  INTO age_counts
  FROM (
    SELECT u.age_range, COUNT(*) AS amount
    FROM public.users AS u
    WHERE u.id = ANY(user_ids) AND u.age_range IS NOT NULL
    GROUP BY u.age_range
  ) AS counts;

  SELECT COALESCE(jsonb_object_agg(country, amount), '{}'::jsonb)
  INTO country_counts
  FROM (
    SELECT u.country, COUNT(*) AS amount
    FROM public.users AS u
    WHERE u.id = ANY(user_ids) AND u.country IS NOT NULL
    GROUP BY u.country
  ) AS counts;

  RETURN jsonb_build_object(
    'gender', gender_counts,
    'age', age_counts,
    'country', country_counts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_follower_demographics(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_follower_demographics(uuid[]) TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can read public profile fields" ON public.users;