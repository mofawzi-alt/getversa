-- 1. Genuine aggregate totals per question. Returns counts only, never vote rows.
CREATE OR REPLACE FUNCTION public.get_genuine_poll_counts(p_poll_ids uuid[])
RETURNS TABLE(poll_id uuid, real_votes_a integer, real_votes_b integer)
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
         (COUNT(v.id) FILTER (WHERE v.choice = 'A'))::integer,
         (COUNT(v.id) FILTER (WHERE v.choice = 'B'))::integer
  FROM public.polls p
  LEFT JOIN public.votes v ON v.poll_id = p.id
  WHERE p.id = ANY(p_poll_ids)
    AND (
      v_admin
      -- same visibility as the public question rule: active and not a focus-group question
      OR (p.is_active = true AND (p.campaign_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.poll_campaigns pc
            WHERE pc.id = p.campaign_id AND pc.campaign_type = 'focus_group')))
      OR (v_uid IS NOT NULL AND p.campaign_id IS NOT NULL AND public.is_campaign_client(v_uid, p.campaign_id))
    )
  GROUP BY p.id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_genuine_poll_counts(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_genuine_poll_counts(uuid[]) TO anon, authenticated, service_role;

-- 2. Signed-out visitors may read VERSA editorial collections that are active and inside their dates.
CREATE POLICY "Visitors can view open editorial collections"
  ON public.poll_campaigns
  FOR SELECT
  TO anon
  USING (
    is_editorial = true
    AND is_active = true
    AND (release_at IS NULL OR release_at <= now())
    AND (expires_at IS NULL OR expires_at > now())
  );

-- 3. Optional editorial collection for a Calendar row; linked automatically after publishing.
ALTER TABLE public.poll_calendar
  ADD COLUMN IF NOT EXISTS collection_id uuid REFERENCES public.poll_campaigns(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_poll_calendar_collection_id ON public.poll_calendar (collection_id) WHERE collection_id IS NOT NULL;