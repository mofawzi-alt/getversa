-- Likes on questions. Stored in the existing poll_reactions table as reaction = 'like',
-- kept apart from the historical 'fire' rows and from votes. No table or column changes.

-- 1. Batched read: genuine like count per question plus whether the caller liked it.
--    Numbers only; never who liked. Same question visibility as the genuine vote totals.
CREATE OR REPLACE FUNCTION public.get_poll_likes(p_poll_ids uuid[])
RETURNS TABLE(poll_id uuid, like_count integer, liked boolean)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := v_uid IS NOT NULL AND public.has_role(v_uid, 'admin');
BEGIN
  IF p_poll_ids IS NULL OR cardinality(p_poll_ids) = 0 THEN
    RETURN;
  END IF;
  IF cardinality(p_poll_ids) > 1000 THEN
    RAISE EXCEPTION 'Too many questions requested';
  END IF;

  RETURN QUERY
  SELECT p.id,
         COUNT(r.id)::integer,
         COALESCE(bool_or(r.user_id = v_uid), false)
  FROM public.polls p
  JOIN public.poll_reactions r ON r.poll_id = p.id AND r.reaction = 'like'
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

REVOKE ALL ON FUNCTION public.get_poll_likes(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_poll_likes(uuid[]) TO anon, authenticated, service_role;

-- 2. Idempotent save: sets the caller's like to the requested state and returns the
--    authoritative result, so repeated taps, retries or two devices cannot drift the count.
CREATE OR REPLACE FUNCTION public.set_poll_like(p_poll_id uuid, p_liked boolean)
RETURNS TABLE(like_count integer, liked boolean)
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to like a question' USING ERRCODE = '42501';
  END IF;
  IF p_poll_id IS NULL OR p_liked IS NULL THEN
    RAISE EXCEPTION 'Question and like state are required' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.polls p
    WHERE p.id = p_poll_id
      AND (
        public.has_role(v_uid, 'admin')
        OR (p.is_active = true AND (p.campaign_id IS NULL OR NOT EXISTS (
              SELECT 1 FROM public.poll_campaigns pc
              WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group')))
        OR (p.campaign_id IS NOT NULL AND public.is_campaign_client(v_uid, p.campaign_id))
      )
  ) THEN
    RAISE EXCEPTION 'Question not available' USING ERRCODE = '42501';
  END IF;

  IF p_liked THEN
    INSERT INTO public.poll_reactions (poll_id, user_id, reaction)
    VALUES (p_poll_id, v_uid, 'like')
    ON CONFLICT (poll_id, user_id, reaction) DO NOTHING;
  ELSE
    DELETE FROM public.poll_reactions r
    WHERE r.poll_id = p_poll_id AND r.user_id = v_uid AND r.reaction = 'like';
  END IF;

  RETURN QUERY
  SELECT (SELECT COUNT(*)::integer FROM public.poll_reactions r
          WHERE r.poll_id = p_poll_id AND r.reaction = 'like'),
         p_liked;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_poll_like(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_poll_like(uuid, boolean) TO authenticated, service_role;

-- 3. Save rule: a person may add only their own reaction, only of a known kind, and only on a
--    question they can see. 'fire' stays allowed so the currently published app keeps working.
DROP POLICY IF EXISTS "Users can add own reactions" ON public.poll_reactions;
CREATE POLICY "Users can add own reactions" ON public.poll_reactions
FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND reaction IN ('fire', 'like')
  AND EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_reactions.poll_id)
);
