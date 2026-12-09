-- Boost administration is not consumer-facing; retain existing admin writes.
DROP POLICY IF EXISTS "Anyone can view poll boosts" ON public.poll_boosts;
