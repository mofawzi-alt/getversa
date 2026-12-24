ALTER TABLE public.polls
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS video_poster_url text,
  ADD COLUMN IF NOT EXISTS video_a_url text,
  ADD COLUMN IF NOT EXISTS video_b_url text;

COMMENT ON COLUMN public.polls.video_url IS 'Optional full-card video for the question; image_a_url/image_b_url stay still pictures.';
COMMENT ON COLUMN public.polls.video_poster_url IS 'Still frame shown for video_url while it loads, if it fails, and in share previews.';
COMMENT ON COLUMN public.polls.video_a_url IS 'Optional video for option A; image_a_url holds its still frame.';
COMMENT ON COLUMN public.polls.video_b_url IS 'Optional video for option B; image_b_url holds its still frame.';

CREATE OR REPLACE FUNCTION public.get_media_pick_stats(p_days integer DEFAULT NULL)
RETURNS TABLE(media text, questions bigint, picks bigint, reached_ten bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH guard AS (
    SELECT public.has_role(auth.uid(), 'admin'::app_role) AS ok,
           CASE WHEN p_days IS NULL THEN NULL
                ELSE now() - make_interval(days => greatest(1, least(p_days, 3650))) END AS since
  ),
  q AS (
    SELECT p.id,
           CASE
             WHEN p.video_url IS NOT NULL THEN 'full_video'
             WHEN p.video_a_url IS NOT NULL OR p.video_b_url IS NOT NULL
               OR p.image_a_url ~* '\.(mp4|webm|mov|ogg)(\?|#|$)' OR p.image_b_url ~* '\.(mp4|webm|mov|ogg)(\?|#|$)' THEN 'option_video'
             ELSE 'photo'
           END AS media,
           (SELECT count(*) FROM public.votes v WHERE v.poll_id = p.id AND v.choice IN ('A','B')) AS picks
    FROM public.polls p CROSS JOIN guard g
    WHERE g.ok
      AND COALESCE(p.starts_at, p.created_at) <= now()
      AND (g.since IS NULL OR COALESCE(p.starts_at, p.created_at) >= g.since)
  )
  SELECT q.media, count(*)::bigint, COALESCE(sum(q.picks), 0)::bigint, count(*) FILTER (WHERE q.picks >= 10)::bigint
  FROM q GROUP BY q.media;
$function$;

REVOKE ALL ON FUNCTION public.get_media_pick_stats(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_media_pick_stats(integer) TO authenticated, service_role;