import { useQuery } from '@tanstack/react-query';
import { fetchGenuineWindowCounts } from '@/lib/genuineCounts';

const TRENDING_THRESHOLD = 100;
const WINDOW_MS = 2 * 60 * 60 * 1000;

/**
 * Returns a Set of poll IDs that have received >100 votes in the last 2 hours.
 * Only checks the first 20 poll IDs to keep the query lightweight.
 */
export function useTrendingPolls(pollIds: string[]) {
  // Only check the first 20 polls for trending status
  const checkIds = pollIds.slice(0, 20);
  const idsKey = checkIds.join('|');

  return useQuery({
    queryKey: ['trending-pollIds', idsKey],
    queryFn: async () => {
      if (checkIds.length === 0) return new Set<string>();
      const since = new Date(Date.now() - WINDOW_MS).toISOString();

      // Genuine recent votes per question from the server aggregate: members cannot read
      // other people's vote rows, so counting rows here would only ever see their own vote.
      const counts = await fetchGenuineWindowCounts(since, { pollIds: checkIds }).catch(() => []);
      return new Set(counts.filter(c => c.real_votes_a + c.real_votes_b >= TRENDING_THRESHOLD).map(c => c.poll_id));
    },
    enabled: checkIds.length > 0,
    staleTime: 1000 * 60 * 5,
    refetchInterval: 1000 * 60 * 5,
  });
}
