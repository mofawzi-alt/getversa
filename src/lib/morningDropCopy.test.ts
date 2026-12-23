import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { morningDropCopy, releasedYesterday, yesterdayWinner } from '../../supabase/functions/_shared/morning-drop-copy';

const q = (a: number, b: number, optionA = 'Koshary', optionB = 'Pizza') => ({ option_a: optionA, option_b: optionB, option_a_ar: 'كشري', option_b_ar: 'بيتزا', votes_a: a, votes_b: b });

describe('morning Drop notification wording', () => {
  it('leads with the winning option when a question from yesterday has 10+ genuine votes', () => {
    const winner = yesterdayWinner([q(7, 3)]);
    expect(morningDropCopy({ lang: 'en', country: 'Egypt', winner, fresh: 5 }).body).toBe('Yesterday Egypt picked Koshary + 5 new choices');
    expect(morningDropCopy({ lang: 'ar', country: 'Egypt', winner, fresh: 5 }).body).toBe('امبارح مصر اختارت كشري + ٥ اختيارات جديدة');
  });
  it('uses the waiting line when no question from yesterday has 10 genuine votes', () => {
    const winner = yesterdayWinner([q(9, 0), q(5, 4)]);
    expect(winner).toBeNull();
    expect(morningDropCopy({ lang: 'en', country: 'Egypt', winner, fresh: 5 }).body).toBe('5 new choices are waiting');
    expect(morningDropCopy({ lang: 'ar', country: 'Egypt', winner, fresh: 5 }).body).toBe('٥ اختيارات جديدة مستنياك');
  });
  it('never names a winner for a tie, and picks the most-voted question', () => {
    expect(yesterdayWinner([q(5, 5)])).toBeNull();
    expect(yesterdayWinner([q(8, 2), q(4, 20, 'Tea', 'Coffee')])?.en).toBe('Coffee');
  });
  it('never puts a percentage or a vote count in the text', () => {
    for (const lang of ['en', 'ar']) for (const fresh of [0, 1, 6]) for (const winner of [yesterdayWinner([q(31, 12)]), null]) {
      const { title, body } = morningDropCopy({ lang, country: 'EG', winner, fresh });
      expect(`${title} ${body}`).not.toMatch(/%|٪|31|12|43|٣١|١٢|٤٣/);
    }
  });
  it("keeps Egypt's result for people in Egypt, and follows each person's language", () => {
    const winner = yesterdayWinner([q(7, 3)]);
    expect(morningDropCopy({ lang: 'en', country: 'UAE', winner, fresh: 3 }).body).toBe('3 new choices are waiting');
    expect(morningDropCopy({ lang: null, country: 'Egypt', winner: null, fresh: 1 }).body).toBe('1 new choice is waiting');
    expect(morningDropCopy({ lang: 'ar', country: 'مصر', winner, fresh: 0 }).body).toBe('امبارح مصر اختارت كشري');
  });
  it('treats yesterday as the previous calendar day in Cairo', () => {
    const now = new Date('2026-12-23T06:05:00Z');
    expect(releasedYesterday('2026-12-22T05:00:00Z', now)).toBe(true);
    expect(releasedYesterday('2026-12-21T23:30:00Z', now)).toBe(true); // 01:30 on the 22nd in Cairo
    expect(releasedYesterday('2026-12-23T05:00:00Z', now)).toBe(false);
    expect(releasedYesterday('2026-12-21T12:00:00Z', now)).toBe(false);
    expect(releasedYesterday(null, now)).toBe(false);
  });
  it('the sender reads genuine totals and the shared wording', () => {
    const source = readFileSync('supabase/functions/batch-release-notify/index.ts', 'utf8');
    expect(source).toContain('genuineResults(');
    expect(source).toContain('morningDropCopy(');
    expect(source).not.toContain('get_poll_results');
    expect(source).not.toMatch(/70%|30%/);
  });
});
