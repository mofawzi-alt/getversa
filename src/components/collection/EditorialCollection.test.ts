import { RAMADAN_IDENTITY, bidiSafeTitle } from '@/lib/ramadanIdentity';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { collectionIsOpen } from './EditorialCollection';
import { buildCollectionCsv, collectionRange } from '@/components/admin/campaigns/EditorialCollectionReport';

describe('Editorial collection', () => {
  const now = new Date('2027-02-15T12:00:00Z');
  it('is open only while active and inside its release and expiry dates', () => {
    expect(collectionIsOpen({ is_active: true, release_at: '2027-02-08T00:00:00Z', expires_at: '2027-03-12T00:00:00Z' }, now)).toBe(true);
    expect(collectionIsOpen({ is_active: true, release_at: '2027-02-20T00:00:00Z', expires_at: null }, now)).toBe(false);
    expect(collectionIsOpen({ is_active: true, release_at: null, expires_at: '2027-02-15T11:59:00Z' }, now)).toBe(false);
    expect(collectionIsOpen({ is_active: false, release_at: null, expires_at: null }, now)).toBe(false);
  });

  it('turns report dates into a range that includes the whole end day', () => {
    const { p_from, p_to } = collectionRange('2027-02-10', '2027-02-10');
    expect(new Date(p_to!).getTime() - new Date(p_from!).getTime()).toBe(24 * 60 * 60 * 1000);
    expect(collectionRange('', '')).toEqual({ p_from: null, p_to: null });
  });

  it('exports neutral editorial results without commercial win/loss wording', () => {
    const csv = buildCollectionCsv('رمضان برأيك · Egypt decides.', '', '', [
      { poll_id: 'p1', question: 'Konafa or basbousa?', question_ar: null, option_a: 'Konafa', option_b: 'Basbousa', category: 'Food', released_at: '2027-02-10T19:00:00Z', is_active: true, votes_a: 30, votes_b: 10, total_votes: 40, percent_a: 75, percent_b: 25 },
    ], [
      { poll_id: null, segment_type: 'gender', segment_value: 'female', votes_a: 0, votes_b: 0, voters: 22 },
      { poll_id: 'p1', segment_type: 'gender', segment_value: 'female', votes_a: 18, votes_b: 4, voters: 22 },
    ]);
    expect(csv).toContain('"Konafa or basbousa?","Food","2027-02-10 19:00","Konafa",30,75,"Basbousa",10,25,40');
    expect(csv).toContain('"gender","female",22');
    expect(csv).toContain('"Konafa or basbousa?","gender","female","Konafa",18,"Basbousa",4,22');
    expect(csv).not.toMatch(/win|loss|rank|brand/i);
    expect(csv).toContain('Not representative of the Egyptian population');
  });

  it('keeps the approved identity line intact and its full stop attached in Arabic layout', () => {
    expect(RAMADAN_IDENTITY).toBe('رمضان برأيك · Egypt decides.');
    expect(bidiSafeTitle(RAMADAN_IDENTITY)).toBe('رمضان برأيك · Egypt decides.\u200E');
    expect(bidiSafeTitle('رمضان برأيك')).toBe('رمضان برأيك');
  });
});
