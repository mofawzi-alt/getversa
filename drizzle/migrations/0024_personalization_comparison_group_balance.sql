CREATE OR REPLACE FUNCTION public.feed_holdout(p_user uuid)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT p_user IS NOT NULL AND (('x' || substr(md5(p_user::text || ':home-personalization-v4'), 1, 7))::bit(28)::int % 5) = 0
$$;