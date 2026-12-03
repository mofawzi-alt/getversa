ALTER FUNCTION public.move_to_dlq(text,text,bigint,jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text,integer,integer) SET search_path = public, pgmq;
ALTER FUNCTION public.enqueue_email(text,jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text,bigint) SET search_path = public, pgmq;

ALTER POLICY "Anyone can view follows" ON public.follows USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "Anyone can view poll boosts" ON public.poll_boosts USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "Authenticated can view reactions" ON public.poll_reactions USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "Anyone can view customizations" ON public.profile_customizations USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "Anyone can view weekly leaderboard" ON public.weekly_leaderboard USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "Authenticated can read public profile fields" ON public.users USING ((select auth.uid()) IS NOT NULL);
ALTER POLICY "Anyone can view daily settings" ON public.daily_poll_settings USING ((select auth.uid()) IS NOT NULL);

ALTER POLICY "Anyone can view pulse" ON public.daily_pulse TO anon, authenticated USING ((select auth.role()) IN ('anon','authenticated'));
ALTER POLICY "Anyone view pulse settings" ON public.pulse_settings TO anon, authenticated USING ((select auth.role()) IN ('anon','authenticated'));
ALTER POLICY "Anyone can view seeding settings" ON public.seeding_settings USING ((select auth.role()) IN ('anon','authenticated'));