import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({
  select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }),
  insert: mocks.insert,
}) } }));
import { guestPickStep, guestVoteCount, migrateGuestVotesToUser, recordGuestPick } from './guestVoteMigration';
import { profileComplete } from './demographics';

const full = { age_range: '25-34', gender: 'Female', country: 'Egypt', city: 'Cairo' };
const sixPicks = () => { for (let i = 0; i < 6; i++) recordGuestPick({ pollId: `q${i}`, choice: i % 2 ? 'B' : 'A', category: 'Food' }); };

describe('guest picks and sign-up', () => {
  beforeEach(() => { localStorage.clear(); mocks.insert.mockReset(); mocks.insert.mockResolvedValue({ error: null }); });

  it('keeps the guest limit at 5 and saves the 6th pick before Sign Up', () => {
    expect([0, 4].map(guestPickStep)).toEqual(['show', 'show']);
    expect(guestPickStep(5)).toBe('save-and-join');
    expect([6, 9].map(guestPickStep)).toEqual(['join', 'join']);
    sixPicks();
    expect(guestVoteCount()).toBe(6);
  });

  it('needs age range, gender, country and city, all four, before a profile is complete', () => {
    expect(profileComplete(full)).toBe(true);
    for (const key of Object.keys(full)) expect(profileComplete({ ...full, [key]: null })).toBe(false);
    expect(profileComplete({ ...full, city: '  ' })).toBe(false);
    expect(profileComplete(null)).toBe(false);
  });

  it('does not count any pick until the profile is complete, and keeps the picks for later', async () => {
    sixPicks();
    expect(await migrateGuestVotesToUser('u1', { ...full, city: null })).toBe(0);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(guestVoteCount()).toBe(6);
  });

  it('counts all 6 picks as real votes once the profile is complete, even on a browser used before', async () => {
    localStorage.setItem('versa_guest_votes_migrated', '1');
    sixPicks();
    expect(await migrateGuestVotesToUser('u1', full)).toBe(6);
    expect(mocks.insert).toHaveBeenCalledTimes(6);
    expect(mocks.insert.mock.calls[5][0]).toEqual({ poll_id: 'q5', user_id: 'u1', choice: 'B', category: 'Food',
      voter_gender: 'Female', voter_age_range: '25-34', voter_country: 'Egypt', voter_city: 'Cairo' });
    expect(guestVoteCount()).toBe(0);
    expect(await migrateGuestVotesToUser('u1', full)).toBe(0);
  });
});
