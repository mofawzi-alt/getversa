-- Preserve notification governance bodies and all trusted server callers.
REVOKE EXECUTE ON FUNCTION public.can_send_notification(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_send_notification(uuid, text, integer) TO service_role;
REVOKE EXECUTE ON FUNCTION public.can_send_notification(uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_send_notification(uuid, text, integer, text) TO service_role;

-- Raw historical rows are private. Existing leaderboard screens use their
-- existing public-profile/leaderboard APIs, not this table.
ALTER POLICY "Anyone can view weekly leaderboard" ON public.weekly_leaderboard
TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
