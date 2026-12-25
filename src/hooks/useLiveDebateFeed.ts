import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { orderMainFeedParts, type FeedCandidate } from '@/lib/feedPriority';
import { VIDEO_TEST_IDS, videoTestActive } from '@/lib/homeVideoTest';
import { supabase } from '@/integrations/supabase/client';
import { fetchGenuineCounts, genuineSplit, type GenuineCount } from '@/lib/genuineCounts';
type PollCard = any;

const PAGE_SIZE = 40;
export const FEED_PAGE_SIZE = PAGE_SIZE;

export const POLL_SELECT =
  'id, question, subtitle, option_a, option_b, question_ar, option_a_ar, option_b_ar, subtitle_ar, image_a_url, image_b_url, category, created_at, starts_at, ends_at, weight_score, target_gender, target_age_range, target_country, target_countries, option_a_tag, option_b_tag, tags, is_hot_take, video_url, video_poster_url, video_a_url, video_b_url, presentation_style';

/**
 * Paginated, infinite-scroll feed of every active live poll.
 * Used as the secondary "deep" source for the Live Debates section on Home
 * so the feed never repeats — it just loads the next 40 polls.
 */
export function useLiveDebateFeed(enabled: boolean = true, includeFreshPolls: boolean = false, category?: string, collectionId?: string, arrangeRest?: (ids: string[]) => string[], regroup?: (ids: string[], rows: FeedCandidate[]) => string[]) {
  const qc = useQueryClient();
  // regroup: optional freshness order over the whole arranged list (unseen first, answered last), frozen per load by the caller.
  // arrangeRest: optional personal arrangement, applied inside the near-result block and inside the rest separately, so that block always stays first.
  const mainFeed = includeFreshPolls && !category && !collectionId;
  return useInfiniteQuery({
    queryKey: collectionId ? ['live-debate-feed-infinite', 'home-v2-collection', collectionId] : category ? ['live-debate-feed-infinite', 'home-v2-category', category] : includeFreshPolls ? ['live-debate-feed-infinite', 'home-v2'] : ['live-debate-feed-infinite'],
    initialPageParam: 0,
    enabled,
    staleTime: 1000 * 60,
    // Publication events are not guaranteed to reach every open web/iPhone session.
    refetchInterval: includeFreshPolls ? 30_000 : collectionId ? 60_000 : false,
    queryFn: async ({ pageParam }) => {
      const now = new Date().toISOString();
      const nowMs = Date.now();
      const from = (pageParam as number) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;

      // Main Home feed: the owner-approved order (questions nearest a result first, then
      // newest; old low-vote questions left out). If that list cannot be read, the feed
      // falls back to the weighted order below rather than going empty.
      const parts: { near: string[]; rest: string[]; rows: FeedCandidate[] } | null = mainFeed
        ? await qc.fetchQuery({ queryKey: ['home-feed-order'], staleTime: 25_000, queryFn: async () => {
            const { data, error } = await (supabase.rpc as any)('get_home_feed_candidates');
            if (error) throw error;
            const rows = (data || []) as FeedCandidate[];
            return { ...orderMainFeedParts(rows), rows };
          } }).catch(() => null)
        : null;
      const arranged: string[] | null = parts ? arrangeRest ? [...arrangeRest(parts.near), ...arrangeRest(parts.rest)] : [...parts.near, ...parts.rest] : null;
      const order: string[] | null = regroup ? (arranged ? regroup(arranged, parts!.rows) : (regroup([], []), null)) : arranged;
      const pageIds = order ? order.slice(from, to + 1) : null;

      let weightedRequest: any = pageIds
        ? (pageIds.length
          ? supabase.from('polls').select(POLL_SELECT).eq('is_active', true).in('id', pageIds)
          : Promise.resolve({ data: [], error: null }))
        : supabase
        .from('polls')
        .select(POLL_SELECT)
        .eq('is_active', true)
        .or(`starts_at.is.null,starts_at.lte.${now}`)
        .order('weight_score', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (category) {
        weightedRequest = weightedRequest.ilike('category', category).or(`ends_at.is.null,ends_at.gt.${now}`);
      }

      // Match classic Home's fresh-content supplement: new questions must not
      // disappear behind the first 40 older, higher-weight questions.
      const freshRequest = includeFreshPolls && !category && pageParam === 0
        ? supabase.from('polls').select(POLL_SELECT)
          .eq('is_active', true)
          .gte('created_at', new Date(nowMs - 48 * 60 * 60 * 1000).toISOString())
          .or(`starts_at.is.null,starts_at.lte.${now}`)
          .or(`ends_at.is.null,ends_at.gt.${now}`)
          .order('created_at', { ascending: false })
          .limit(80)
        : Promise.resolve({ data: [], error: null });
      // Editorial collection: the campaign's linked questions that are published and
      // unexpired right now, in actual release order (newest first). Same question rows,
      // IDs and access rules as the feed; nothing is copied.
      const collectionRequest = collectionId
        ? supabase.from('campaign_polls')
          .select(`poll:polls!inner(${POLL_SELECT})`)
          .eq('campaign_id', collectionId)
          .eq('poll.is_active', true)
          .or(`starts_at.is.null,starts_at.lte.${now}`, { referencedTable: 'poll' })
          .or(`ends_at.is.null,ends_at.gt.${now}`, { referencedTable: 'poll' })
          .order('poll(starts_at)', { ascending: false, nullsFirst: false })
          .order('poll(id)', { ascending: true })
          .range(from, to)
        : null;
      // Fetch the test questions explicitly: old questions may sit beyond the first page.
      const videoTestRequest = mainFeed && pageParam === 0 && videoTestActive(nowMs)
        ? supabase.from('polls').select(POLL_SELECT).in('id', [...VIDEO_TEST_IDS]).eq('is_active', true)
          .or(`starts_at.is.null,starts_at.lte.${now}`).or(`ends_at.is.null,ends_at.gt.${now}`)
        : Promise.resolve({ data: [], error: null });
      const [{ data: sourceRows, error }, { data: freshPolls, error: freshError }, { data: videoTests, error: videoTestError }] = await Promise.all([collectionRequest ?? weightedRequest, freshRequest, videoTestRequest]);
      const rawPolls: any[] = collectionRequest ? ((sourceRows as any[]) || []).map(row => row.poll).filter(Boolean) : ((sourceRows as any[]) || []);
      if (pageIds) { const rank = new Map(pageIds.map((id, i) => [id, i] as [string, number])); rawPolls.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)); }
      const hasMore = order ? order.length > to + 1 : rawPolls.length === PAGE_SIZE;
      if (error) throw error;
      if (freshError) throw freshError;
      if (videoTestError) throw videoTestError;
      const supplement = [...(videoTests || []), ...(freshPolls || [])];
      const seen = new Set<string>();
      const mergedPolls = [...supplement, ...(rawPolls || [])].filter(p => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });

      const polls = mergedPolls.filter((p) => {
        if (p.ends_at && new Date(p.ends_at).getTime() <= nowMs) return false;
        return true;
      });

      if (polls.length === 0) {
        return { polls: [] as PollCard[], nextPage: (category || collectionId || order) && hasMore ? (pageParam as number) + 1 : undefined as number | undefined };
      }

      const ids = polls.map((p) => p.id);
      // Genuine votes only (starter votes excluded), from the server aggregate.
      const results: GenuineCount[] = await fetchGenuineCounts(ids).catch(() => []);
      const resultsMap = new Map<string, GenuineCount>(results.map((r) => [r.poll_id, r] as [string, GenuineCount]));

      const enriched: PollCard[] = polls.map((p) => {
        const { totalVotes: total, votesA, votesB, percentA: pctA } = genuineSplit(resultsMap.get(p.id), 50);
        return {
          ...(p as any),
          totalVotes: total,
          percentA: pctA,
          percentB: 100 - pctA,
          votesA,
          votesB,
          recentVotes: 0,
          _recentVoterIds: [] as string[],
        };
      });

      return {
        polls: enriched,
        nextPage: hasMore ? (pageParam as number) + 1 : undefined,
      };
    },
    getNextPageParam: (last) => last.nextPage,
  });
}
