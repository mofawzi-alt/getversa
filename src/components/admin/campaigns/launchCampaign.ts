import { supabase } from '@/integrations/supabase/client';
import { VERSA_CATEGORIES, type VersaCategory } from '@/lib/categoryMeta';

export const DEFAULT_CAMPAIGN_CATEGORY: VersaCategory = 'Money';
/** Questions can only be saved under one of the 8 VERSA categories; anything else falls back to the given one. */
export function campaignCategory(value?: string | null, fallback: VersaCategory = DEFAULT_CAMPAIGN_CATEGORY): VersaCategory {
  const wanted = (value || '').trim().toLowerCase();
  return VERSA_CATEGORIES.find((c) => c.toLowerCase() === wanted) || fallback;
}

export interface DraftPoll {
  question: string;
  option_a: string;
  option_b: string;
  image_a_url?: string;
  image_b_url?: string;
  category?: string;
}

export type CampaignVisibilityMode = 'mixed' | 'bundle_only' | 'hero_only';

export interface LaunchInput {
  userId: string;
  name: string;
  brandName: string;
  brandLogoUrl?: string;
  description?: string;
  releaseAt?: string; // datetime-local
  expiresAt?: string;
  /** Category for questions that carry none of their own. */
  category?: VersaCategory;
  visibilityMode?: CampaignVisibilityMode;
  polls: DraftPoll[];
  targeting?: {
    target_gender?: string | null;
    target_age_ranges?: string[] | null;
    target_countries?: string[] | null;
    target_cities?: string[] | null;
  };
}

export async function launchCampaign(input: LaunchInput): Promise<{ campaignId: string; pollCount: number }> {
  const {
    userId, name, brandName, brandLogoUrl, description, releaseAt, expiresAt, visibilityMode, polls, targeting, category,
  } = input;

  const { data: campaign, error: cErr } = await supabase
    .from('poll_campaigns')
    .insert({
      name: name.trim(),
      brand_name: brandName.trim(),
      brand_logo_url: brandLogoUrl?.trim() || null,
      description: description?.trim() || null,
      release_at: releaseAt ? new Date(releaseAt).toISOString() : null,
      expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      visibility_mode: visibilityMode || 'mixed',
      // New campaigns start PAUSED. An admin must review images/copy and activate
      // from the dashboard, which fires the launch push notification.
      is_active: false,
      created_by: userId,
      ...(targeting || {}),
    } as any)
    .select()
    .single();
  if (cErr) throw cErr;

  const startsAt = releaseAt ? new Date(releaseAt).toISOString() : new Date().toISOString();
  const endsAt = expiresAt ? new Date(expiresAt).toISOString() : null;

  const pollRows = polls.map((p) => ({
    question: p.question.trim(),
    option_a: p.option_a.trim(),
    option_b: p.option_b.trim(),
    image_a_url: p.image_a_url?.trim() || null,
    image_b_url: p.image_b_url?.trim() || null,
    category: campaignCategory(p.category, category),
    // Polls also start inactive — they activate when the admin launches the campaign
    is_active: false,
    starts_at: startsAt,
    ends_at: endsAt,
    campaign_id: campaign.id,
    created_by: userId,
    poll_type: 'campaign',
    expiry_type: endsAt ? 'campaign' : 'evergreen',
  }));

  const { data: createdPolls, error: pErr } = await supabase
    .from('polls')
    .insert(pollRows)
    .select('id');
  if (pErr) throw pErr;

  const links = (createdPolls || []).map((cp) => ({
    campaign_id: campaign.id,
    poll_id: cp.id,
    entity_name: brandName.trim(),
  }));
  if (links.length > 0) {
    const { error: lErr } = await supabase.from('campaign_polls').insert(links);
    if (lErr) throw lErr;
  }

  return { campaignId: campaign.id, pollCount: createdPolls?.length || 0 };
}
