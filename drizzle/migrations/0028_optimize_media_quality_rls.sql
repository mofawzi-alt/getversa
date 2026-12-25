ALTER POLICY "Admins can read media quality" ON public.poll_media_quality
  USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));
ALTER POLICY "Admins can read media quality settings" ON public.media_quality_settings
  USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));