import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchGenuineWindowCounts } from '@/lib/genuineCounts';
import { VERSA_CATEGORIES, mapToVersaCategory } from '@/lib/categoryMeta';
import { localDateKey } from '@/lib/pulseTime';

export type CategoryStoryData = {
  category: string;
  poll: {
    id: string;
    question: string;
    option_a: string;
    option_b: string;
    image_a_url: string | null;
    image_b_url: string | null;
    category: string | null;
  };
  tally: { a: number; b: number; total: number };
};

/**
 * Fetches the top voted active poll per Versa category in the last 24 hours.
 * Returns one entry per category that has activity.
 */
export function useCategoryStories() {
  return useQuery({
    queryKey: ['category-stories', localDateKey()],
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

      // Fetch a compact active sample; story circles must not compete with the feed.
      const { data: polls } = await supabase
        .from('polls')
        .select('id, question, option_a, option_b, image_a_url, image_b_url, category')
        .eq('is_active', true)
        .order('weight_score', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(500);

      if (!polls?.length) return [];

      // Genuine votes in the last 24 hours per question, from the server aggregate
      // (members cannot read other people's vote rows; starter votes are never included).
      const recent = await fetchGenuineWindowCounts(since).catch(() => []);
      const tally = new Map<string, { a: number; b: number; total: number }>();
      for (const r of recent) tally.set(r.poll_id, { a: r.real_votes_a, b: r.real_votes_b, total: r.real_votes_a + r.real_votes_b });

      // Group polls by category, mapping legacy/aliased names onto Versa categories
      const catMap = new Map<string, typeof polls>();
      for (const p of polls as any[]) {
        const vc = mapToVersaCategory(p.category);
        if (!vc || !VERSA_CATEGORIES.includes(vc as any)) continue;
        const list = catMap.get(vc) || [];
        list.push(p);
        catMap.set(vc, list);
      }


      // Pick top voted poll per category
      const results: CategoryStoryData[] = [];
      for (const cat of VERSA_CATEGORIES) {
        const catPolls = catMap.get(cat);
        if (!catPolls?.length) continue;

        // Photo first, then recent activity — a quiet category still gets a real photo
        const ranked = catPolls
          .map((p: any) => ({ poll: p, t: tally.get(p.id) || { a: 0, b: 0, total: 0 } }))
          .sort((a: any, b: any) => {
            const aHasImg = a.poll.image_a_url || a.poll.image_b_url ? 1 : 0;
            const bHasImg = b.poll.image_a_url || b.poll.image_b_url ? 1 : 0;
            if (bHasImg !== aHasImg) return bHasImg - aHasImg;
            return b.t.total - a.t.total;
          });

        if (ranked.length === 0) continue;

        const pick = ranked[0];
        results.push({
          category: cat,
          poll: pick.poll,
          tally: pick.t,
        });
      }

      return results;
    },
    staleTime: 5 * 60 * 1000,
  });
}

const HIDDEN_CATS_KEY = 'versa_hidden_story_categories';

export function getHiddenCategories(): Set<string> {
  try {
    const raw = localStorage.getItem(HIDDEN_CATS_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

export function setHiddenCategories(hidden: Set<string>) {
  localStorage.setItem(HIDDEN_CATS_KEY, JSON.stringify([...hidden]));
}
