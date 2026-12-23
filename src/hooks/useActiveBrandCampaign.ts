import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { unansweredEligibleIds, type AudienceQuestion } from '@/lib/audienceMatch';
import { marketCode } from '@/components/home-v2-preview/previewState';

/** Questions a signed-out visitor already answered on this device (existing guest storage). */
function guestAnsweredIds(): string[] {
  try { return (JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]') as { pollId?: string }[]).map(v => v.pollId).filter((id): id is string => !!id); } catch { return []; }
}

export interface ActiveBrandCampaign {
  id: string;
  name: string;
  brand_name: string | null;
  brand_logo_url: string | null;
  description: string | null;
  release_at: string | null;
  expires_at: string | null;
  total_polls: number;
  unvoted_polls: number;
  poll_ids: string[];
  /** VERSA-owned editorial collection: no brand wording, stays visible for its whole active period. */
  is_editorial: boolean;
  name_ar: string | null;
  description_ar: string | null;
}

const MAX_CAROUSEL_CAMPAIGNS = 3;

/**
 * Which campaigns the Home banner shows. Commercial packs sort by most unanswered
 * first, followed by completed packs. Editorial collections stay for
 * their whole active period, even when every question is answered, and come first.
 */
export function selectBannerCampaigns<T extends { id?: string; is_editorial: boolean; unvoted_polls: number }>(campaigns: T[], dismissedIds: string[] = []): T[] {
  const editorial = campaigns.filter(c => c.is_editorial);
  const commercial = campaigns.filter(c => !c.is_editorial && !dismissedIds.includes(c.id || '')).sort((a, b) => b.unvoted_polls - a.unvoted_polls);
  return [...editorial, ...commercial].slice(0, MAX_CAROUSEL_CAMPAIGNS);
}

/**
 * Returns up to 3 active, undismissed brand campaigns for the carousel banner,
 * sorted by most unvoted polls first. Excludes 'hero_only' campaigns.
 */
export function useActiveBrandCampaigns() {
  const { user, profile } = useAuth();

  return useQuery({
    queryKey: ['active-brand-campaigns', user?.id, profile?.gender, profile?.age_range, profile?.country],
    queryFn: async (): Promise<ActiveBrandCampaign[]> => {
      const now = new Date().toISOString();

      const { data: campaigns, error } = await supabase
        .from('poll_campaigns')
        .select('id, name, brand_name, brand_logo_url, description, release_at, expires_at, is_active, visibility_mode, is_editorial, name_ar, description_ar')
        .eq('is_active', true)
        .neq('visibility_mode', 'hero_only')
        .or(`release_at.is.null,release_at.lte.${now}`)
        .or(`expires_at.is.null,expires_at.gte.${now}`);

      if (error || !campaigns || campaigns.length === 0) return [];

      let dismissedIds: string[] = [];
      if (user) {
        const { data: dismissals, error: dismissalError } = await supabase
          .from('brand_pack_banner_dismissals').select('campaign_id').eq('user_id', user.id);
        if (dismissalError) throw dismissalError;
        dismissedIds = (dismissals || []).map(d => d.campaign_id);
      }

      const results = await Promise.all(
        campaigns.map(async (c) => {
          const { data: links } = await supabase
            .from('campaign_polls')
            .select('poll_id')
            .eq('campaign_id', c.id);

          const pollIds = (links || []).map((l) => l.poll_id);
          if (pollIds.length === 0 && !c.is_editorial) return null;

          let votedIds: string[] = [];
          if (user) {
            const { data: votes } = await supabase
              .from('votes')
              .select('poll_id')
              .eq('user_id', user.id)
              .in('poll_id', pollIds);
            votedIds = (votes || []).map((v) => v.poll_id);
          }

          let unvoted = pollIds.filter((id) => !votedIds.includes(id));
          if (c.is_editorial && pollIds.length > 0) {
            // Editorial collection: count only questions this person can see right now and has not
            // answered — the same eligibility rule as Home and the collection page.
            const { data: rows } = await supabase
              .from('campaign_polls')
              .select('poll:polls!inner(id, image_a_url, image_b_url, tags, target_country, target_countries, target_gender, target_age_range, is_active, starts_at, ends_at)')
              .eq('campaign_id', c.id);
            const questions = ((rows as any[]) || []).map(r => r.poll).filter(Boolean) as AudienceQuestion[];
            unvoted = unansweredEligibleIds(questions,
              { signedIn: !!user, market: marketCode(profile?.country), gender: profile?.gender, ageRange: profile?.age_range },
              user ? votedIds : guestAnsweredIds(), Date.now(), marketCode);
          }

          return {
            id: c.id,
            name: c.name,
            brand_name: c.brand_name,
            brand_logo_url: c.brand_logo_url,
            description: c.description,
            release_at: c.release_at,
            expires_at: c.expires_at,
            total_polls: pollIds.length,
            unvoted_polls: unvoted.length,
            poll_ids: pollIds,
            is_editorial: c.is_editorial === true,
            name_ar: c.name_ar ?? null,
            description_ar: c.description_ar ?? null,
          } as ActiveBrandCampaign;
        })
      );

      return selectBannerCampaigns(results.filter((r): r is ActiveBrandCampaign => r !== null), dismissedIds);
    },
    staleTime: 60_000,
    refetchOnMount: 'always',
    refetchInterval: 30_000,
  });
}

/**
 * Backward-compatible single-campaign hook (returns the top campaign).
 */
export function useActiveBrandCampaign() {
  const query = useActiveBrandCampaigns();
  return {
    ...query,
    data: query.data?.[0] ?? null,
  };
}
