ALTER POLICY "Members read their own seen questions" ON public.poll_seen USING ((select auth.uid()) = user_id);
ALTER POLICY "Members add their own seen questions" ON public.poll_seen WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "Members update their own seen questions" ON public.poll_seen USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);