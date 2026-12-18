import { describe, expect, it } from 'vitest';
import { matchesAgeTarget, matchesGenderTarget, unansweredEligibleIds } from './audienceMatch';
import { marketCode } from '@/components/home-v2-preview/previewState';
import { resolveCollection, parseCalendarCsv, CSV_HEADERS } from './calendarCsv';
import { genuineSplit } from './genuineCounts';
import { collectionLinkRow } from '../../supabase/functions/_shared/calendar-release';

describe('question audience targeting', () => {
  it('keeps a 16-30 or 16-35 question hidden from a 45-54 member', () => {
    expect(matchesAgeTarget('16-30', '45-54')).toBe(false);
    expect(matchesAgeTarget('16-35', '45-54')).toBe(false);
  });
  it('shows a ranged question to members inside the range', () => {
    expect(matchesAgeTarget('16-30', '18-24')).toBe(true);
    expect(matchesAgeTarget('18-45', '25-34')).toBe(true);
    expect(matchesAgeTarget('55+', '45-54')).toBe(false);
    expect(matchesAgeTarget('55+', '65+')).toBe(true);
    expect(matchesAgeTarget('13-17', 'Under 18')).toBe(true);
    expect(matchesAgeTarget('18-24, 25-34', '25-34')).toBe(true);
  });
  it('treats empty and "all" in any letter case as everyone', () => {
    for (const target of [null, '', 'All', 'all', 'ALL']) {
      expect(matchesAgeTarget(target, '45-54')).toBe(true);
      expect(matchesGenderTarget(target, 'Male')).toBe(true);
      expect(matchesGenderTarget(target, null)).toBe(true);
    }
  });
  it('still enforces gender and unknown profiles', () => {
    expect(matchesGenderTarget('female', 'Male')).toBe(false);
    expect(matchesGenderTarget('Female', 'female')).toBe(true);
    expect(matchesGenderTarget('female', null)).toBe(false);
    expect(matchesAgeTarget('18-24', null)).toBe(false);
  });
});

describe('genuine results', () => {
  it('computes totals and percentages from the aggregate only', () => {
    expect(genuineSplit({ real_votes_a: 2, real_votes_b: 1 })).toEqual({ votesA: 2, votesB: 1, totalVotes: 3, percentA: 67, percentB: 33 });
    expect(genuineSplit(undefined, 50)).toEqual({ votesA: 0, votesB: 0, totalVotes: 0, percentA: 50, percentB: 50 });
  });
});

describe('Calendar collection assignment', () => {
  const collections = [{ id: 'c1', name: 'رمضان برأيك · Egypt decides.', name_ar: null }, { id: 'c2', name: 'Summer', name_ar: 'الصيف' }];
  it('resolves a collection by title or ID and rejects unknown names', () => {
    expect(resolveCollection('', collections)).toBeNull();
    expect(resolveCollection(' summer ', collections)).toBe('c2');
    expect(resolveCollection('الصيف', collections)).toBe('c2');
    expect(resolveCollection('c1', collections)).toBe('c1');
    expect(resolveCollection('Winter', collections)).toBeUndefined();
  });
  it('reads the optional collection column and keeps files without it working', () => {
    const header = CSV_HEADERS.join(',');
    const withCol = parseCalendarCsv(`${header}\n2027-02-10,Food,Konafa or basbousa?,Konafa,Basbousa,,,,,,,,,Egypt,,,21:00,Summer`);
    expect(withCol.errors).toEqual([]);
    expect(withCol.rows[0].collection).toBe('Summer');
    const old = parseCalendarCsv('release_date,category,question,option_a,option_b\n2027-02-10,Food,Konafa or basbousa?,Konafa,Basbousa');
    expect(old.errors).toEqual([]);
    expect(old.rows[0].collection).toBeUndefined();
  });
  it('links a published question only to a VERSA editorial collection', () => {
    const row = { collection_id: 'c1', question: 'Konafa or basbousa?' };
    expect(collectionLinkRow(row, 'p1', { id: 'c1', is_editorial: true })).toEqual({ campaign_id: 'c1', poll_id: 'p1', entity_name: 'Konafa or basbousa?' });
    expect(collectionLinkRow(row, 'p1', { id: 'c1', is_editorial: false })).toBeNull();
    expect(collectionLinkRow(row, 'p1', null)).toBeNull();
    expect(collectionLinkRow({ collection_id: null, question: 'q' }, 'p1', { id: 'c1', is_editorial: true })).toBeNull();
  });
});

describe('collection banner unanswered count', () => {
  const now = Date.parse('2027-02-15T12:00:00Z');
  const q = (id: string, extra: Record<string, unknown> = {}) => ({ id, image_a_url: '/a.webp', image_b_url: '/b.webp', is_active: true, starts_at: '2027-02-10T00:00:00Z', ends_at: null, ...extra });
  const questions = [
    q('open'), q('answered'),
    q('young', { target_age_range: '16-30' }),
    q('women', { target_gender: 'female' }),
    q('later', { starts_at: '2027-02-20T00:00:00Z' }),
    q('expired', { ends_at: '2027-02-14T00:00:00Z' }),
    q('unpublished', { is_active: false }),
    q('uae', { target_countries: ['UAE'] }),
    q('all', { target_age_range: 'ALL', target_gender: 'all' }),
  ];
  const member = { signedIn: true, market: 'EG', gender: 'Male', ageRange: '45-54' };
  it('counts only questions this member can see now and has not answered', () => {
    expect(unansweredEligibleIds(questions, member, ['answered'], now, marketCode)).toEqual(['open', 'all']);
  });
  it('includes targeted questions for the members they target', () => {
    expect(unansweredEligibleIds(questions, { signedIn: true, market: 'EG', gender: 'Female', ageRange: '18-24' }, [], now, marketCode))
      .toEqual(['open', 'answered', 'young', 'women', 'all']);
  });
  it('drops to zero once everything eligible is answered, whatever else is linked', () => {
    expect(unansweredEligibleIds(questions, member, ['open', 'answered', 'all'], now, marketCode)).toEqual([]);
  });
  it('gives a signed-out visitor only untargeted questions, minus those answered on this device', () => {
    expect(unansweredEligibleIds(questions, { signedIn: false, market: 'UNKNOWN' }, ['open'], now, marketCode)).toEqual(['answered', 'uae', 'all']);
  });
});
