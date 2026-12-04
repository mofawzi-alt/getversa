CREATE OR REPLACE FUNCTION public.get_poll_reaction_count(_poll_id uuid, _reaction text DEFAULT 'fire')
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int FROM public.poll_reactions WHERE poll_id = _poll_id AND reaction = _reaction AND auth.uid() IS NOT NULL;
$$;
REVOKE EXECUTE ON FUNCTION public.get_poll_reaction_count(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_poll_reaction_count(uuid, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can view reactions" ON public.poll_reactions;
CREATE POLICY "Owners and admins can view reactions" ON public.poll_reactions
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));