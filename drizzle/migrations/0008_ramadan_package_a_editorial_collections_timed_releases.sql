ALTER TABLE public.poll_campaigns
  ADD COLUMN IF NOT EXISTS is_editorial boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS name_ar text,
  ADD COLUMN IF NOT EXISTS description_ar text;

ALTER TABLE public.poll_calendar
  ADD COLUMN IF NOT EXISTS release_time time,
  ADD COLUMN IF NOT EXISTS notify_on_release boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS release_notified_at timestamptz,
  ADD COLUMN IF NOT EXISTS skip_bulk_ai boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.poll_calendar.release_time IS 'Optional Africa/Cairo local release time. NULL = morning release (unchanged behaviour).';

CREATE OR REPLACE FUNCTION public.get_collection_question_results(
  p_campaign_id uuid,
  p_from timestamptz DEFAULT NULL,
  p_to timestamptz DEFAULT NULL
)
RETURNS TABLE(
  poll_id uuid, question text, question_ar text, option_a text, option_b text,
  category text, released_at timestamptz, is_active boolean,
  votes_a bigint, votes_b bigint, total_votes bigint, percent_a integer, percent_b integer
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'admin')
    OR public.is_campaign_client(auth.uid(), p_campaign_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized for this campaign';
  END IF;

  RETURN QUERY
  WITH cpolls AS (
    SELECT cp.poll_id AS id FROM public.campaign_polls cp WHERE cp.campaign_id = p_campaign_id
    UNION
    SELECT pl.id FROM public.polls pl WHERE pl.campaign_id = p_campaign_id
  ),
  counts AS (
    SELECT v.poll_id AS pid,
           COUNT(*) FILTER (WHERE v.choice = 'A') AS a,
           COUNT(*) FILTER (WHERE v.choice = 'B') AS b
    FROM public.votes v
    JOIN cpolls c ON c.id = v.poll_id
    WHERE (p_from IS NULL OR v.created_at >= p_from)
      AND (p_to IS NULL OR v.created_at < p_to)
    GROUP BY v.poll_id
  )
  SELECT p.id, p.question, p.question_ar, p.option_a, p.option_b, p.category,
         COALESCE(p.starts_at, p.created_at), p.is_active,
         COALESCE(ct.a, 0)::bigint, COALESCE(ct.b, 0)::bigint,
         (COALESCE(ct.a, 0) + COALESCE(ct.b, 0))::bigint,
         CASE WHEN COALESCE(ct.a, 0) + COALESCE(ct.b, 0) > 0
           THEN ROUND(COALESCE(ct.a, 0)::numeric * 100 / (COALESCE(ct.a, 0) + COALESCE(ct.b, 0)))::integer ELSE 0 END,
         CASE WHEN COALESCE(ct.a, 0) + COALESCE(ct.b, 0) > 0
           THEN 100 - ROUND(COALESCE(ct.a, 0)::numeric * 100 / (COALESCE(ct.a, 0) + COALESCE(ct.b, 0)))::integer ELSE 0 END
  FROM cpolls c
  JOIN public.polls p ON p.id = c.id
  LEFT JOIN counts ct ON ct.pid = p.id
  ORDER BY COALESCE(p.starts_at, p.created_at) DESC, p.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_collection_demographics(
  p_campaign_id uuid,
  p_from timestamptz DEFAULT NULL,
  p_to timestamptz DEFAULT NULL
)
RETURNS TABLE(
  poll_id uuid, segment_type text, segment_value text,
  votes_a bigint, votes_b bigint, voters bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  _is_admin boolean := public.has_role(auth.uid(), 'admin');
BEGIN
  IF NOT (_is_admin OR public.is_campaign_client(auth.uid(), p_campaign_id)) THEN
    RAISE EXCEPTION 'Not authorized for this campaign';
  END IF;

  -- poll_id NULL rows = whole collection (distinct people per segment).
  RETURN QUERY
  WITH cpolls AS (
    SELECT cp.poll_id AS id FROM public.campaign_polls cp WHERE cp.campaign_id = p_campaign_id
    UNION
    SELECT pl.id FROM public.polls pl WHERE pl.campaign_id = p_campaign_id
  ),
  seg AS (
    SELECT v.poll_id AS pid, v.user_id AS uid, v.choice AS ch, s.st, COALESCE(NULLIF(s.sv, ''), 'unknown') AS sv
    FROM public.votes v
    JOIN cpolls c ON c.id = v.poll_id
    CROSS JOIN LATERAL (VALUES
      ('gender', v.voter_gender), ('age', v.voter_age_range),
      ('city', v.voter_city), ('country', v.voter_country)
    ) AS s(st, sv)
    WHERE (p_from IS NULL OR v.created_at >= p_from)
      AND (p_to IS NULL OR v.created_at < p_to)
  ),
  agg AS (
    SELECT seg.pid, seg.st, seg.sv,
           COUNT(*) FILTER (WHERE seg.ch = 'A') AS a,
           COUNT(*) FILTER (WHERE seg.ch = 'B') AS b,
           COUNT(DISTINCT seg.uid) AS people
    FROM seg
    GROUP BY GROUPING SETS ((seg.pid, seg.st, seg.sv), (seg.st, seg.sv))
  )
  SELECT agg.pid, agg.st, agg.sv, agg.a::bigint, agg.b::bigint, agg.people::bigint
  FROM agg
  WHERE _is_admin OR agg.people >= 10
  ORDER BY agg.pid NULLS FIRST, agg.st, agg.people DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_collection_question_results(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_collection_demographics(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_collection_question_results(uuid, timestamptz, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_collection_demographics(uuid, timestamptz, timestamptz) TO authenticated, service_role;