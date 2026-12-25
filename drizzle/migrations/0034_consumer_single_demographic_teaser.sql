CREATE FUNCTION public.get_consumer_demographic_teaser(p_poll_id uuid) RETURNS TABLE(group_kind text, group_label text, preferred_choice text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
IF auth.uid() IS NULL OR p_poll_id IS NULL THEN RETURN; END IF;
IF NOT EXISTS(SELECT 1 FROM public.polls p WHERE p.id=p_poll_id AND p.is_active AND NOT coalesce(p.is_archived,false) AND (p.starts_at IS NULL OR p.starts_at<=now()) AND (p.campaign_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.poll_campaigns c WHERE c.id=p.campaign_id AND c.campaign_type='focus_group'))) THEN RETURN; END IF;
IF NOT EXISTS(SELECT 1 FROM public.votes v WHERE v.poll_id=p_poll_id AND v.user_id=auth.uid() AND v.choice IN ('A','B')) THEN RETURN; END IF;
IF NOT EXISTS(SELECT 1 FROM public.get_genuine_poll_counts(ARRAY[p_poll_id]) g WHERE g.real_votes_a+g.real_votes_b>=20) THEN RETURN; END IF;
RETURN QUERY WITH groups AS (
SELECT 'gender'::text kind, lower(btrim(v.voter_gender)) label, count(*) FILTER(WHERE v.choice='A') a, count(*) FILTER(WHERE v.choice='B') b
FROM public.votes v WHERE v.poll_id=p_poll_id AND v.choice IN ('A','B') AND lower(btrim(v.voter_gender)) IN ('female','male') GROUP BY lower(btrim(v.voter_gender))
UNION ALL
SELECT 'age'::text, btrim(v.voter_age_range),count(*) FILTER(WHERE v.choice='A'),count(*) FILTER(WHERE v.choice='B')
FROM public.votes v WHERE v.poll_id=p_poll_id AND v.choice IN ('A','B') AND btrim(v.voter_age_range) IN ('18-24','25-34','35-44','45-54','55-64','65+') GROUP BY btrim(v.voter_age_range)
)
SELECT g.kind,g.label,CASE WHEN g.a>g.b THEN 'A' ELSE 'B' END FROM groups g WHERE g.a+g.b>=5 AND g.a<>g.b
ORDER BY CASE WHEN g.kind='gender' THEN 0 ELSE 1 END, CASE WHEN g.label='female' THEN 0 ELSE 1 END,g.label LIMIT 1;
END $$;
REVOKE ALL ON FUNCTION public.get_consumer_demographic_teaser(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_consumer_demographic_teaser(uuid) TO authenticated;