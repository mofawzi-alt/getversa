CREATE TABLE public.poll_reposts (
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);
CREATE INDEX poll_reposts_user_idx ON public.poll_reposts (user_id, created_at DESC);
CREATE INDEX poll_reposts_recent_idx ON public.poll_reposts (created_at DESC);

GRANT SELECT ON public.poll_reposts TO authenticated;
GRANT ALL ON public.poll_reposts TO service_role;
ALTER TABLE public.poll_reposts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read their own reposts, admins read all"
  ON public.poll_reposts FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.get_poll_reposts(p_poll_ids uuid[])
RETURNS TABLE(poll_id uuid, repost_count integer, reposted boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := v_uid IS NOT NULL AND public.has_role(v_uid, 'admin');
BEGIN
  IF p_poll_ids IS NULL OR cardinality(p_poll_ids) = 0 THEN RETURN; END IF;
  IF cardinality(p_poll_ids) > 1000 THEN RAISE EXCEPTION 'Too many questions requested'; END IF;
  RETURN QUERY
  SELECT p.id, COUNT(*)::integer, COALESCE(bool_or(r.user_id = v_uid), false)
  FROM public.polls p
  JOIN public.poll_reposts r ON r.poll_id = p.id
  WHERE p.id = ANY(p_poll_ids)
    AND (
      v_admin
      OR (p.is_active = true AND (p.campaign_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.poll_campaigns pc
            WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group')))
      OR (v_uid IS NOT NULL AND p.campaign_id IS NOT NULL AND public.is_campaign_client(v_uid, p.campaign_id))
    )
  GROUP BY p.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_poll_repost(p_poll_id uuid, p_reposted boolean)
RETURNS TABLE(repost_count integer, reposted boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to repost a question' USING ERRCODE = '42501';
  END IF;
  IF p_poll_id IS NULL OR p_reposted IS NULL THEN
    RAISE EXCEPTION 'Question and repost state are required' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.polls p
    WHERE p.id = p_poll_id
      AND (
        public.has_role(v_uid, 'admin')
        OR (p.is_active = true AND (p.campaign_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM public.poll_campaigns pc
              WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group')))
      )
  ) THEN
    RAISE EXCEPTION 'Question not available' USING ERRCODE = '42501';
  END IF;

  IF p_reposted THEN
    INSERT INTO public.poll_reposts (poll_id, user_id) VALUES (p_poll_id, v_uid)
    ON CONFLICT (poll_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM public.poll_reposts r WHERE r.poll_id = p_poll_id AND r.user_id = v_uid;
  END IF;

  RETURN QUERY
  SELECT (SELECT COUNT(*)::integer FROM public.poll_reposts r WHERE r.poll_id = p_poll_id),
         EXISTS (SELECT 1 FROM public.poll_reposts r WHERE r.poll_id = p_poll_id AND r.user_id = v_uid);
END;
$function$;

-- Repost activity for the signed-in member's Home: one combined row per question, never a voting choice.
CREATE OR REPLACE FUNCTION public.get_repost_activity()
RETURNS TABLE(poll_id uuid, reposter_count integer, followed_count integer, lead_name text, lead_followed boolean, latest_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH me AS (SELECT auth.uid() AS uid),
  shown AS (
    SELECT r.poll_id, r.created_at,
           NULLIF(btrim(u.username), '') AS name,
           fl.follower_id IS NOT NULL AS followed
    FROM public.poll_reposts r
    JOIN me ON me.uid IS NOT NULL AND r.user_id <> me.uid
    JOIN public.users u ON u.id = r.user_id
    JOIN public.polls p ON p.id = r.poll_id
    LEFT JOIN public.follows fl ON fl.follower_id = me.uid AND fl.following_id = r.user_id
    WHERE r.created_at > now() - interval '7 days'
      AND p.is_active = true
      AND (p.campaign_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.poll_campaigns pc
            WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group'))
      AND (COALESCE(u.is_private, false) = false OR fl.follower_id IS NOT NULL)
      AND NOT EXISTS (
            SELECT 1 FROM public.user_blocks b
            WHERE (b.blocker_id = me.uid AND b.blocked_id = r.user_id)
               OR (b.blocker_id = r.user_id AND b.blocked_id = me.uid))
  )
  SELECT s.poll_id,
         COUNT(*)::integer,
         (COUNT(*) FILTER (WHERE s.followed))::integer,
         (array_agg(s.name ORDER BY s.followed DESC, s.created_at DESC) FILTER (WHERE s.name IS NOT NULL))[1],
         COALESCE((array_agg(s.followed ORDER BY s.followed DESC, s.created_at DESC) FILTER (WHERE s.name IS NOT NULL))[1], false),
         MAX(s.created_at)
  FROM shown s
  GROUP BY s.poll_id
  HAVING COUNT(*) FILTER (WHERE s.name IS NOT NULL) > 0
  ORDER BY 3 DESC, 6 DESC
  LIMIT 100;
$function$;

REVOKE ALL ON FUNCTION public.get_poll_reposts(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_poll_repost(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_repost_activity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_poll_reposts(uuid[]) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_poll_repost(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_repost_activity() TO authenticated, service_role;