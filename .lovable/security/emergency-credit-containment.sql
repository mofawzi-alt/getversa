-- Emergency containment only. No balance/history backfill or ledger rollout.
CREATE OR REPLACE FUNCTION public.guard_user_reward_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  protected_keys text[] := ARRAY['id','points','ask_credits','current_streak','longest_streak','last_vote_date','first_vote_date','total_days_active','last_daily_credit_date','prediction_accuracy','prediction_total','live_asks_used_this_week','live_ask_week_start','live_ask_unlocked_at','created_at'];
  old_values jsonb;
  new_values jsonb;
BEGIN
  IF current_user NOT IN ('anon','authenticated') THEN RETURN NEW; END IF;
  IF current_user = 'anon' THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.ask_credits IS DISTINCT FROM 10 OR NEW.points IS DISTINCT FROM 0
      OR NEW.current_streak IS DISTINCT FROM 0 OR NEW.longest_streak IS DISTINCT FROM 0
      OR NEW.total_days_active IS DISTINCT FROM 0 OR NEW.prediction_accuracy IS DISTINCT FROM 0
      OR NEW.prediction_total IS DISTINCT FROM 0 OR NEW.live_asks_used_this_week IS DISTINCT FROM 0
      OR NEW.last_vote_date IS NOT NULL OR NEW.first_vote_date IS NOT NULL
      OR NEW.last_daily_credit_date IS NOT NULL OR NEW.live_ask_week_start IS NOT NULL
      OR NEW.live_ask_unlocked_at IS NOT NULL THEN
      RAISE EXCEPTION 'Reward fields are server managed' USING ERRCODE='42501';
    END IF;
    NEW.created_at := now();
  ELSE
    SELECT jsonb_object_agg(key,value) INTO old_values FROM jsonb_each(to_jsonb(OLD)) WHERE key=ANY(protected_keys);
    SELECT jsonb_object_agg(key,value) INTO new_values FROM jsonb_each(to_jsonb(NEW)) WHERE key=ANY(protected_keys);
    IF old_values IS DISTINCT FROM new_values THEN
      RAISE EXCEPTION 'Reward fields are server managed' USING ERRCODE='42501';
    END IF;
  END IF;
  IF (TG_OP='INSERT' AND (NEW.verified_public_figure OR NEW.verified_category IS NOT NULL))
     OR (TG_OP='UPDATE' AND (NEW.verified_public_figure IS DISTINCT FROM OLD.verified_public_figure OR NEW.verified_category IS DISTINCT FROM OLD.verified_category)) THEN
    IF NOT public.has_role((select auth.uid()), 'admin') THEN
      RAISE EXCEPTION 'Admin required for public figure status' USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_user_reward_fields BEFORE INSERT OR UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.guard_user_reward_fields();
REVOKE EXECUTE ON FUNCTION public.guard_user_reward_fields() FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.earn_ask_credits(uuid,integer), public.spend_ask_credits(uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.earn_ask_credits(uuid,integer), public.spend_ask_credits(uuid,integer) TO service_role;
CREATE OR REPLACE FUNCTION public.spend_ask_credits(p_user_id uuid,p_amount integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b integer;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Positive credit amount required' USING ERRCODE='22023'; END IF;
  SELECT ask_credits INTO b FROM public.users WHERE id=p_user_id FOR NO KEY UPDATE;
  IF b IS NULL THEN RETURN jsonb_build_object('success',false,'reason','no_user','balance',0); END IF;
  IF b < p_amount THEN RETURN jsonb_build_object('success',false,'reason','insufficient','balance',b); END IF;
  UPDATE public.users SET ask_credits=b-p_amount WHERE id=p_user_id;
  RETURN jsonb_build_object('success',true,'balance',b-p_amount);
END;
$$;
-- Existing after-vote trigger stays installed, but the locked rewards trigger now
-- awards credits as part of the same transaction, before the old streak is lost.
CREATE OR REPLACE FUNCTION public.handle_vote_credits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN RETURN NEW; END;
$$;

CREATE OR REPLACE FUNCTION public.handle_vote_rewards()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _user_id uuid;
  _last_vote_date date;
  _current_streak int;
  _longest_streak int;
  _new_streak int;
  _vote_count int;
  _badge_record record;
  _points_to_add int := 5;
  _first_vote_date date;
  _today date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  _last_daily date;
  _credit_bonus integer := 1;
BEGIN
  _user_id := NEW.user_id;
  
  SELECT last_vote_date, current_streak, longest_streak, first_vote_date, last_daily_credit_date
  INTO _last_vote_date, _current_streak, _longest_streak, _first_vote_date, _last_daily
  FROM users
  WHERE id = _user_id FOR NO KEY UPDATE;
  
  -- Calculate new streak
  IF _last_vote_date IS NULL THEN
    _new_streak := 1;
  ELSIF _last_vote_date = _today THEN
    _new_streak := _current_streak;
  ELSIF _last_vote_date = _today - 1 THEN
    _new_streak := COALESCE(_current_streak, 0) + 1;
  ELSE
    _new_streak := 1;
  END IF;
  
  IF _new_streak > COALESCE(_longest_streak, 0) THEN
    _longest_streak := _new_streak;
  END IF;
  
  -- Update user with retention tracking
  UPDATE users
  SET 
    points = COALESCE(points, 0) + _points_to_add,
    current_streak = _new_streak,
    longest_streak = _longest_streak,
    last_vote_date = _today,
    first_vote_date = COALESCE(first_vote_date, _today),
    total_days_active = CASE 
      WHEN _last_vote_date IS NULL OR _last_vote_date < _today 
      THEN COALESCE(total_days_active, 0) + 1 
      ELSE COALESCE(total_days_active, 0) 
    END
  WHERE id = _user_id;
  
  IF _last_daily IS DISTINCT FROM _today THEN
    _credit_bonus := _credit_bonus + 1;
    UPDATE public.users SET last_daily_credit_date = _today WHERE id = _user_id;
  END IF;
  IF _new_streak > COALESCE(_current_streak, 0) THEN
    _credit_bonus := _credit_bonus + 2;
  END IF;
  PERFORM public.earn_ask_credits(_user_id, _credit_bonus);

  -- Get total vote count
  SELECT COUNT(*) INTO _vote_count
  FROM votes
  WHERE user_id = _user_id;
  
  -- Check for vote-based badges
  FOR _badge_record IN 
    SELECT b.id, b.requirement_value, b.points_reward
    FROM badges b
    WHERE b.badge_type = 'votes'
      AND b.requirement_value <= _vote_count
      AND NOT EXISTS (
        SELECT 1 FROM user_badges ub 
        WHERE ub.user_id = _user_id AND ub.badge_id = b.id
      )
  LOOP
    INSERT INTO user_badges (user_id, badge_id)
    VALUES (_user_id, _badge_record.id);
    UPDATE users SET points = COALESCE(points, 0) + COALESCE(_badge_record.points_reward, 0) WHERE id = _user_id;
  END LOOP;
  
  -- Check for streak-based badges
  FOR _badge_record IN 
    SELECT b.id, b.requirement_value, b.points_reward
    FROM badges b
    WHERE b.badge_type = 'streak'
      AND b.requirement_value <= _new_streak
      AND NOT EXISTS (
        SELECT 1 FROM user_badges ub 
        WHERE ub.user_id = _user_id AND ub.badge_id = b.id
      )
  LOOP
    INSERT INTO user_badges (user_id, badge_id)
    VALUES (_user_id, _badge_record.id);
    UPDATE users SET points = COALESCE(points, 0) + COALESCE(_badge_record.points_reward, 0) WHERE id = _user_id;
  END LOOP;
  
  RETURN NEW;
END;
$function$;
-- Credit-bearing client records must not forge completion or replay rewards.
CREATE OR REPLACE FUNCTION public.guard_challenge_credit_state()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF COALESCE((select auth.role()),'') NOT IN ('anon','authenticated') THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.challenger_id=NEW.challenged_id OR NEW.status <> 'pending' THEN
      RAISE EXCEPTION 'New challenges must be pending and have two participants' USING ERRCODE='42501';
    END IF;
  ELSE
    IF NEW.challenger_id IS DISTINCT FROM OLD.challenger_id OR NEW.challenged_id IS DISTINCT FROM OLD.challenged_id
       OR NEW.id IS DISTINCT FROM OLD.id OR (OLD.status='completed' AND NEW IS DISTINCT FROM OLD)
       OR (OLD.status <> 'pending' AND (NEW.poll_id IS DISTINCT FROM OLD.poll_id OR NEW.poll_ids IS DISTINCT FROM OLD.poll_ids)) THEN
      RAISE EXCEPTION 'Challenge reward identity is immutable' USING ERRCODE='42501';
    END IF;
    IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
      IF NOT EXISTS (SELECT 1 FROM public.votes WHERE user_id=NEW.challenger_id AND poll_id=NEW.poll_id)
        OR NOT EXISTS (SELECT 1 FROM public.votes WHERE user_id=NEW.challenged_id AND poll_id=NEW.poll_id)
        OR EXISTS (SELECT 1 FROM unnest(COALESCE(NEW.poll_ids,ARRAY[NEW.poll_id])) pid WHERE
           NOT EXISTS (SELECT 1 FROM public.votes WHERE user_id=NEW.challenger_id AND poll_id=pid)
           OR NOT EXISTS (SELECT 1 FROM public.votes WHERE user_id=NEW.challenged_id AND poll_id=pid)) THEN
        RAISE EXCEPTION 'Both participants must have voted before earning completion credits' USING ERRCODE='42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_challenge_credit_state BEFORE INSERT OR UPDATE ON public.poll_challenges FOR EACH ROW EXECUTE FUNCTION public.guard_challenge_credit_state();
REVOKE EXECUTE ON FUNCTION public.guard_challenge_credit_state() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.guard_prediction_credit_source()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.polls p WHERE p.id=NEW.poll_id AND p.is_active
    AND NOT public.is_poll_expired(p.expiry_type,p.ends_at)) THEN
    RAISE EXCEPTION 'Prediction requires an available poll' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_prediction_credit_source BEFORE INSERT ON public.predictions FOR EACH ROW EXECUTE FUNCTION public.guard_prediction_credit_source();
REVOKE EXECUTE ON FUNCTION public.guard_prediction_credit_source() FROM PUBLIC,anon,authenticated;

-- Direct reward status edits must not bypass the authenticated redemption RPC.
REVOKE INSERT,UPDATE,DELETE ON public.user_rewards FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.user_rewards TO authenticated;
GRANT ALL ON public.user_rewards TO service_role;
CREATE OR REPLACE FUNCTION public.redeem_reward(p_user_id uuid,p_reward_id uuid,p_cost_points integer,p_redemption_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b integer; actual_cost integer;
BEGIN
  IF (select auth.uid()) IS NULL OR (select auth.uid()) IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'You can redeem only your own rewards' USING ERRCODE='42501';
  END IF;
  SELECT cost_points INTO actual_cost FROM public.rewards WHERE id=p_reward_id AND is_active FOR SHARE;
  IF actual_cost IS NULL OR actual_cost < 0 THEN RETURN jsonb_build_object('error','Reward unavailable'); END IF;
  IF p_redemption_code IS NULL OR p_redemption_code !~ '^VERSA-[A-Z0-9]{8}$' THEN RETURN jsonb_build_object('error','Invalid redemption code'); END IF;
  SELECT points INTO b FROM public.users WHERE id=p_user_id FOR NO KEY UPDATE;
  IF b IS NULL THEN RETURN jsonb_build_object('error','User not found'); END IF;
  IF EXISTS(SELECT 1 FROM public.user_rewards WHERE user_id=p_user_id AND reward_id=p_reward_id AND status='redeemed') THEN
    RETURN jsonb_build_object('error','Already redeemed');
  END IF;
  IF b < actual_cost THEN RETURN jsonb_build_object('error','Insufficient points'); END IF;
  UPDATE public.users SET points=b-actual_cost WHERE id=p_user_id;
  INSERT INTO public.user_rewards(user_id,reward_id,status,redeemed_at,redemption_code)
    VALUES(p_user_id,p_reward_id,'redeemed',now(),p_redemption_code)
    ON CONFLICT(user_id,reward_id) DO UPDATE SET status='redeemed',redeemed_at=now(),redemption_code=EXCLUDED.redemption_code;
  RETURN jsonb_build_object('success',true,'code',p_redemption_code);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.redeem_reward(uuid,uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.redeem_reward(uuid,uuid,integer,text) TO authenticated,service_role;
REVOKE EXECUTE ON FUNCTION public.handle_vote_rewards(),public.handle_vote_credits(),public.handle_challenge_credits(),public.handle_prediction_credits(),public.award_suggestion_on_publish(),public.award_category_badges(),public.update_prediction_accuracy() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.handle_vote_rewards(),public.handle_vote_credits(),public.handle_challenge_credits(),public.handle_prediction_credits(),public.award_suggestion_on_publish(),public.award_category_badges(),public.update_prediction_accuracy() TO service_role;

-- Service-only atomic Live Ask creation: no stale read / absolute balance write.
CREATE OR REPLACE FUNCTION public.create_live_ask_with_credits(p_user_id uuid,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE u public.users%ROWTYPE; a public.live_asks%ROWTYPE; w date; used integer; cost integer;
BEGIN
  SELECT * INTO u FROM public.users WHERE id=p_user_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'profile not found'; END IF;
  IF u.created_at > now()-interval '30 days' AND (u.live_ask_unlocked_at IS NULL OR u.live_ask_unlocked_at>now()) THEN
    RETURN jsonb_build_object('error','Account must be at least 30 days old to create a Live Ask','code','ACCOUNT_TOO_NEW');
  END IF;
  w := date_trunc('week',now() AT TIME ZONE 'UTC')::date;
  used := CASE WHEN u.live_ask_week_start=w THEN u.live_asks_used_this_week ELSE 0 END;
  cost := CASE WHEN used>=1 THEN 5 ELSE 0 END;
  IF u.ask_credits < cost THEN RETURN jsonb_build_object('error','Need 5 credits for a 2nd Live Ask this week','code','INSUFFICIENT_CREDITS'); END IF;
  INSERT INTO public.live_asks(asker_id,photo_url,question,option_a,option_b,target_gender,target_age_ranges,target_cities,target_countries,vision_check,is_paid,credits_charged,reveal_at)
  SELECT p_user_id,x.photo_url,x.question,x.option_a,x.option_b,x.target_gender,x.target_age_ranges,x.target_cities,x.target_countries,x.vision_check,cost>0,cost,x.reveal_at
  FROM jsonb_populate_record(NULL::public.live_asks,p_payload) x RETURNING * INTO a;
  UPDATE public.users SET ask_credits=ask_credits-cost,live_asks_used_this_week=used+1,live_ask_week_start=w WHERE id=p_user_id;
  RETURN to_jsonb(a);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_live_ask_with_credits(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_live_ask_with_credits(uuid,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_challenge_credits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status='completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    -- Deterministic locks serialize rewards even for simultaneous duplicate duels.
    PERFORM id FROM public.users WHERE id IN (NEW.challenger_id,NEW.challenged_id) ORDER BY id FOR NO KEY UPDATE;
    IF NOT EXISTS(SELECT 1 FROM public.poll_challenges c WHERE c.id<>NEW.id AND c.status='completed'
      AND LEAST(c.challenger_id,c.challenged_id)=LEAST(NEW.challenger_id,NEW.challenged_id)
      AND GREATEST(c.challenger_id,c.challenged_id)=GREATEST(NEW.challenger_id,NEW.challenged_id)
      AND (SELECT array_agg(DISTINCT pid ORDER BY pid) FROM unnest(COALESCE(c.poll_ids,ARRAY[c.poll_id])) pid)
        = (SELECT array_agg(DISTINCT pid ORDER BY pid) FROM unnest(COALESCE(NEW.poll_ids,ARRAY[NEW.poll_id])) pid)) THEN
      PERFORM public.earn_ask_credits(NEW.challenger_id,5);
      PERFORM public.earn_ask_credits(NEW.challenged_id,5);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Live Ask creation must use the moderated, service-only endpoint.
REVOKE INSERT ON public.live_asks FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.live_asks TO service_role;
