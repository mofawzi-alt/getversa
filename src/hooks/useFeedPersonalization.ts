import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { mapToVersaCategory } from '@/lib/categoryMeta';
import { isPreviewOrDevHost } from '@/lib/registerServiceWorker';
import { isBot } from '@/lib/visitTracking';
import { buildTaste, personalizationOn, personalizeOrder, tasteReady, type FeedSignal } from '@/lib/feedPersonalization';

type RawSignals = Record<string, { category?: string | null; shared?: boolean; dimensions?: string[] }>;
const recorded = new Set<string>();

/** The signed-in member's taste and the feed's question tags; inactive for guests, under 20 choices, or where personalization is off. */
export function useFeedPersonalization() {
  const { user, profile } = useAuth();
  const native = Capacitor?.isNativePlatform?.() === true;
  const preview = typeof window !== 'undefined' && isPreviewOrDevHost(window.location.hostname);
  const on = !!user && personalizationOn(preview, native);
  const tasteQuery = useQuery({ queryKey: ['feed-taste', user?.id], enabled: on, staleTime: 5 * 60_000, retry: 1, queryFn: async () => {
    const { data, error } = await supabase.rpc('get_my_feed_taste');
    if (error) throw error;
    return data as any;
  } });
  const signalsQuery = useQuery({ queryKey: ['home-feed-signals'], enabled: on, staleTime: 5 * 60_000, retry: 1, queryFn: async () => {
    const { data, error } = await supabase.rpc('get_home_feed_signals');
    if (error) throw error;
    return (data || {}) as RawSignals;
  } });
  const interests = profile?.category_interests;
  const taste = useMemo(() => buildTaste(tasteQuery.data, interests || [], mapToVersaCategory), [tasteQuery.data, interests]);
  const signals = signalsQuery.data;
  // A failed read leaves the normal feed in place.
  const active = on && tasteReady(taste) && !!signals;
  const settled = !on || ((tasteQuery.isSuccess || tasteQuery.isError) && (signalsQuery.isSuccess || signalsQuery.isError));
  const signalOf = useCallback((id: string): FeedSignal | undefined => {
    const row = signals?.[id];
    return row ? { category: mapToVersaCategory(row.category), shared: !!row.shared, dimensions: row.dimensions || [] } : undefined;
  }, [signals]);
  const arrange = useCallback(<T,>(items: T[], idOf: (item: T) => string): T[] => (active ? personalizeOrder(items, item => signalOf(idOf(item)), taste) : items), [active, signalOf, taste]);

  // For the Admin comparison: once per member per day, whether Home was personalized. Not recorded from the preview or by bots.
  useEffect(() => {
    if (!user || !settled || (!native && preview) || isBot(navigator.userAgent)) return;
    const key = `${user.id}:${new Date().toDateString()}`;
    if (recorded.has(key)) return;
    recorded.add(key);
    void supabase.rpc('record_feed_mode', { p_personalized: active }).then(({ error }) => { if (error) recorded.delete(key); });
  }, [user?.id, settled, active, native, preview]);

  return { active, settled, arrange };
}
