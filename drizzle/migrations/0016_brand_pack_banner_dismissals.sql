CREATE TABLE public.brand_pack_banner_dismissals (
 user_id uuid NOT NULL,
 campaign_id uuid NOT NULL REFERENCES public.poll_campaigns(id) ON DELETE CASCADE,
 PRIMARY KEY (user_id, campaign_id)
);
CREATE INDEX brand_pack_banner_dismissals_campaign_idx ON public.brand_pack_banner_dismissals(campaign_id);
GRANT SELECT, INSERT ON public.brand_pack_banner_dismissals TO authenticated;
GRANT ALL ON public.brand_pack_banner_dismissals TO service_role;
ALTER TABLE public.brand_pack_banner_dismissals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own banner dismissals" ON public.brand_pack_banner_dismissals FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Save own banner dismissals" ON public.brand_pack_banner_dismissals FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());