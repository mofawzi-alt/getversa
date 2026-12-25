CREATE TABLE public.poll_seen (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE CASCADE,
  poll_id uuid NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL DEFAULT now(),
  result_ready boolean,
  leader text CHECK (leader IN ('A','B')),
  PRIMARY KEY (user_id, poll_id)
);
CREATE INDEX poll_seen_poll_id_idx ON public.poll_seen (poll_id);
CREATE INDEX poll_seen_user_seen_at_idx ON public.poll_seen (user_id, seen_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.poll_seen TO authenticated;
GRANT ALL ON public.poll_seen TO service_role;
ALTER TABLE public.poll_seen ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own seen questions" ON public.poll_seen FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Members add their own seen questions" ON public.poll_seen FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Members update their own seen questions" ON public.poll_seen FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
COMMENT ON TABLE public.poll_seen IS 'Home feed freshness: questions a member has had on screen for 2+ seconds, with the result state they last saw (answered questions only).';