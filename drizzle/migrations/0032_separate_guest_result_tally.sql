CREATE TABLE public.guest_result_picks (poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE, device_token uuid NOT NULL, choice text NOT NULL CHECK(choice IN ('A','B')), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(poll_id,device_token));
GRANT ALL ON public.guest_result_picks TO service_role;
REVOKE ALL ON public.guest_result_picks FROM anon, authenticated;
ALTER TABLE public.guest_result_picks ENABLE ROW LEVEL SECURITY;
CREATE INDEX guest_result_picks_device_idx ON public.guest_result_picks(device_token);
CREATE FUNCTION public.record_guest_result_pick(p_poll_id uuid, p_device_token uuid, p_choice text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
IF p_device_token IS NULL OR p_choice NOT IN ('A','B') OR p_choice IS NULL THEN RAISE EXCEPTION 'Invalid choice'; END IF;
IF NOT EXISTS(SELECT 1 FROM public.polls p WHERE p.id=p_poll_id AND p.is_active AND NOT coalesce(p.is_archived,false) AND (p.starts_at IS NULL OR p.starts_at<=now()) AND (p.campaign_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.poll_campaigns c WHERE c.id=p.campaign_id AND c.campaign_type='focus_group'))) THEN RAISE EXCEPTION 'Question unavailable'; END IF;
INSERT INTO public.guest_result_picks(poll_id,device_token,choice) VALUES(p_poll_id,p_device_token,p_choice) ON CONFLICT DO NOTHING; END $$;
REVOKE ALL ON FUNCTION public.record_guest_result_pick(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_guest_result_pick(uuid,uuid,text) TO anon,authenticated;
CREATE FUNCTION public.get_visible_early_tally(p_poll_id uuid) RETURNS TABLE(real_a integer,real_b integer,guest_a integer,guest_b integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
SELECT g.real_votes_a,g.real_votes_b,
CASE WHEN g.real_votes_a+g.real_votes_b<10 THEN (SELECT count(*)::integer FROM public.guest_result_picks x WHERE x.poll_id=g.poll_id AND x.choice='A' AND NOT EXISTS(SELECT 1 FROM public.votes v WHERE v.poll_id=x.poll_id AND v.user_id=auth.uid())) ELSE 0 END,
CASE WHEN g.real_votes_a+g.real_votes_b<10 THEN (SELECT count(*)::integer FROM public.guest_result_picks x WHERE x.poll_id=g.poll_id AND x.choice='B' AND NOT EXISTS(SELECT 1 FROM public.votes v WHERE v.poll_id=x.poll_id AND v.user_id=auth.uid())) ELSE 0 END
FROM public.get_genuine_poll_counts(ARRAY[p_poll_id]) g JOIN public.polls p ON p.id=g.poll_id
WHERE p.is_active AND NOT coalesce(p.is_archived,false) AND (p.starts_at IS NULL OR p.starts_at<=now()) AND (p.campaign_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.poll_campaigns c WHERE c.id=p.campaign_id AND c.campaign_type='focus_group')); $$;
REVOKE ALL ON FUNCTION public.get_visible_early_tally(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_visible_early_tally(uuid) TO anon,authenticated;
CREATE FUNCTION public.remove_converted_guest_pick(p_poll_id uuid,p_device_token uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$ DELETE FROM public.guest_result_picks x WHERE x.poll_id=p_poll_id AND x.device_token=p_device_token AND auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM public.votes v WHERE v.poll_id=p_poll_id AND v.user_id=auth.uid()); $$;
REVOKE ALL ON FUNCTION public.remove_converted_guest_pick(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.remove_converted_guest_pick(uuid,uuid) TO authenticated;