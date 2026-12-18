import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import { fetchGenderTeaser, fetchGenuineResults, fetchGenuineWindowCounts } from './genuineCounts';

describe('genuine totals for result screens', () => {
  beforeEach(() => rpc.mockReset());

  it('reports only genuine votes on the shared question page, feeds and strips', async () => {
    rpc.mockResolvedValue({ data: [{ poll_id: 'p1', real_votes_a: 6, real_votes_b: 3 }, { poll_id: 'p2', real_votes_a: 0, real_votes_b: 0 }] });
    const results = await fetchGenuineResults(['p1', 'p2']);
    expect(rpc).toHaveBeenCalledWith('get_genuine_poll_counts', { p_poll_ids: ['p1', 'p2'] });
    expect(results[0]).toEqual({ poll_id: 'p1', total_votes: 9, votes_a: 6, votes_b: 3, percent_a: 67, percent_b: 33 });
    // A question with no genuine vote shows no votes rather than starter figures.
    expect(results[1]).toEqual({ poll_id: 'p2', total_votes: 0, votes_a: 0, votes_b: 0, percent_a: 0, percent_b: 0 });
  });

  it('fails loudly instead of inventing totals when the source cannot be read', async () => {
    rpc.mockResolvedValue({ data: null, error: new Error('unavailable') });
    await expect(fetchGenuineResults(['p1'])).rejects.toThrow('unavailable');
  });

  it('asks the server for a period, never for vote rows', async () => {
    rpc.mockResolvedValue({ data: [{ poll_id: 'p1', real_votes_a: 2, real_votes_b: 1 }] });
    const since = new Date('2027-02-10T20:00:00Z');
    expect(await fetchGenuineWindowCounts(since, { pollIds: ['p1', 'p1'] })).toEqual([{ poll_id: 'p1', real_votes_a: 2, real_votes_b: 1 }]);
    expect(rpc).toHaveBeenCalledWith('get_genuine_poll_counts_window', { p_since: '2027-02-10T20:00:00.000Z', p_until: null, p_poll_ids: ['p1'] });
    rpc.mockClear();
    expect(await fetchGenuineWindowCounts(since, { pollIds: [] })).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('shows a gender teaser only from the figures the server releases, and hides it otherwise', async () => {
    rpc.mockResolvedValue({ data: [{ male_percent_a: 67, female_percent_a: 25 }], error: null });
    expect(await fetchGenderTeaser('p1')).toEqual({ maleA: 67, femaleA: 25 });
    expect(rpc).toHaveBeenCalledWith('get_gender_teaser', { p_poll_id: 'p1' });
    // Below the minimum of 10 per group, or not yet voted: the server returns no row.
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await fetchGenderTeaser('p1')).toBeNull();
    // Signed out or refused: hidden, never a zero or a placeholder.
    rpc.mockResolvedValue({ data: null, error: new Error('authentication required') });
    expect(await fetchGenderTeaser('p1')).toBeNull();
  });
});
