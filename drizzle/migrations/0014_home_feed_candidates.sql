CREATE OR REPLACE FUNCTION public.get_home_feed_candidates()
RETURNS TABLE(poll_id uuid, real_votes integer, released_at timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p.id, COUNT(v.id)::integer, COALESCE(p.starts_at, p.created_at)
  FROM public.polls p
  LEFT JOIN public.votes v ON v.poll_id = p.id AND v.choice IN ('A','B')
  WHERE p.is_active = true
    AND (p.starts_at IS NULL OR p.starts_at <= now())
    AND (p.ends_at IS NULL OR p.ends_at > now())
    AND (p.campaign_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM public.poll_campaigns pc
          WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group'))
  GROUP BY p.id
  HAVING COUNT(v.id) >= 5 OR COALESCE(p.starts_at, p.created_at) > now() - interval '60 days'
  ORDER BY COALESCE(p.starts_at, p.created_at) DESC
  LIMIT 1000;
$$;
REVOKE ALL ON FUNCTION public.get_home_feed_candidates() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_home_feed_candidates() TO anon, authenticated, service_role;