import { describe, expect, it } from 'vitest';
import { chooseLabel, lowVoteLabel, resultsReady } from './resultGate';
import { pickAskSuggestions } from './askSuggestions';

describe('results need ten genuine votes', () => {
  it('hides results below ten votes and shows them from ten', () => {
    expect(resultsReady(0)).toBe(false);
    expect(resultsReady(9)).toBe(false);
    expect(resultsReady(10)).toBe(true);
    expect(resultsReady(undefined)).toBe(false);
  });
  it('words the low-vote line as the owner specified, in English and Arabic', () => {
    expect(lowVoteLabel(7)).toBe('7 people voted, results at 10 votes');
    expect(lowVoteLabel(1)).toBe('1 person voted, results at 10 votes');
    expect(lowVoteLabel(7, 'ar')).toBe('٧ صوّتوا، النتيجة عند ١٠ أصوات');
  });
  it('invites a person who has not chosen yet, with the vote count', () => {
    expect(chooseLabel(7)).toBe('7 votes · choose to see the result');
    expect(chooseLabel(1)).toBe('1 vote · choose to see the result');
  });
  it('uses Arabic number agreement before choosing: 1, 2, 3–10, 11+', () => {
    expect(chooseLabel(1, 'ar')).toBe('صوت واحد · اختار وشوف النتيجة');
    expect(chooseLabel(2, 'ar')).toBe('صوتين · اختار وشوف النتيجة');
    expect(chooseLabel(3, 'ar')).toBe('٣ أصوات · اختار وشوف النتيجة');
    expect(chooseLabel(10, 'ar')).toBe('١٠ أصوات · اختار وشوف النتيجة');
    expect(chooseLabel(11, 'ar')).toBe('١١ صوت · اختار وشوف النتيجة');
  });
});

describe('Ask Versa suggestions', () => {
  const q = (id: string, extra = {}) => ({ id, question: `Q ${id}?`, ...extra });
  const c = (poll_id: string, a: number, b: number) => ({ poll_id, real_votes_a: a, real_votes_b: b });
  it('suggests only questions with ten or more genuine votes, most voted first, with the real count', () => {
    const out = pickAskSuggestions([q('a'), q('b'), q('c'), q('d')], [c('a', 5, 4), c('b', 6, 4), c('c', 20, 3)], 'EG', false);
    expect(out).toEqual([{ id: 'c', text: 'Q c?', votes: 23 }, { id: 'b', text: 'Q b?', votes: 10 }]);
  });
  it('keeps questions aimed at another country out and uses Arabic wording when available', () => {
    const out = pickAskSuggestions([q('a', { target_country: 'United Arab Emirates' }), q('b', { question_ar: 'سؤال؟', target_country: 'Egypt' })], [c('a', 9, 9), c('b', 9, 9)], 'EG', true);
    expect(out).toEqual([{ id: 'b', text: 'سؤال؟', votes: 18 }]);
  });
});
