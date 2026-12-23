import { describe, it, expect, vi, beforeEach } from 'vitest';

const inserted: Record<string, any[]> = {};
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      insert: (rows: any) => {
        const list = Array.isArray(rows) ? rows : [rows];
        (inserted[table] ||= []).push(...list);
        const result = { data: table === 'poll_campaigns' ? { id: 'c1' } : list.map((_, i) => ({ id: `p${i}` })), error: null };
        const chain: any = { select: () => chain, single: () => Promise.resolve(result), then: (ok: any, bad: any) => Promise.resolve(result).then(ok, bad) };
        return chain;
      },
    }),
  },
}));

import { launchCampaign, campaignCategory } from './launchCampaign';
import { VERSA_CATEGORIES } from '@/lib/categoryMeta';

const poll = { question: 'Q?', option_a: 'A', option_b: 'B' };

describe('campaign question category', () => {
  beforeEach(() => { for (const k of Object.keys(inserted)) delete inserted[k]; });

  it('saves questions under the chosen category', async () => {
    await launchCampaign({ userId: 'u', name: 'n', brandName: 'b', polls: [poll, poll], category: 'Food' });
    expect(inserted.polls.map((p) => p.category)).toEqual(['Food', 'Food']);
  });

  it('defaults to Money and never saves the removed "brands" category', async () => {
    await launchCampaign({ userId: 'u', name: 'n', brandName: 'b', polls: [poll, { ...poll, category: 'brands' }] });
    expect(inserted.polls.map((p) => p.category)).toEqual(['Money', 'Money']);
  });

  it('keeps campaigns and their questions paused', async () => {
    await launchCampaign({ userId: 'u', name: 'n', brandName: 'b', polls: [poll] });
    expect(inserted.poll_campaigns[0].is_active).toBe(false);
    expect(inserted.polls[0].is_active).toBe(false);
  });

  it('only ever returns one of the 8 allowed categories', () => {
    for (const v of ['brands', 'focus_group', '', undefined, 'food', 'Digital Life']) {
      expect(VERSA_CATEGORIES).toContain(campaignCategory(v));
    }
    expect(campaignCategory('food')).toBe('Food');
  });
});
