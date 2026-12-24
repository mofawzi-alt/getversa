ALTER TABLE public.polls ADD COLUMN presentation_style text;
ALTER TABLE public.polls ADD CONSTRAINT polls_presentation_style_check CHECK (presentation_style IS NULL OR presentation_style IN ('compare','editorial','video','type'));
COMMENT ON COLUMN public.polls.presentation_style IS 'Optional Home card layout chosen in Admin; NULL = automatic from the question media.';