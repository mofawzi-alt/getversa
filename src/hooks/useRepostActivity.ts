import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { RepostMap } from '@/lib/feedReposts';

const NONE: RepostMap = {};

/**
 * Who reposted which question, for the signed-in member's Home: one combined entry per question,
 * read once per load or refresh. The server leaves out the member's own reposts, blocked accounts
 * and private accounts they do not follow, and never returns a voting choice. A failed read means
 * no repost activity, so the feed carries on as usual.
 */
export function useRepostActivity() {
  const { user, loading } = useAuth();
  const query = useQuery({
    queryKey: ['repost-activity', user?.id ?? 'visitor'],
    enabled: !loading && !!user,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    queryFn: async (): Promise<RepostMap> => {
      const { data, error } = await supabase.rpc('get_repost_activity');
      if (error) throw error;
      const out: RepostMap = {};
      for (const row of data || []) {
        if (!row.lead_name) continue;
        out[row.poll_id] = { count: row.reposter_count, followed: row.followed_count, name: row.lead_name, latestAt: Date.parse(row.latest_at) || 0 };
      }
      return out;
    },
  });
  return { activity: query.data ?? NONE, settled: loading ? false : !user || query.isSuccess || query.isError };
}
