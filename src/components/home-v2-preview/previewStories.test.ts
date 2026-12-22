import { describe, expect, it } from 'vitest';
import { guessOutcome, storyBody, storyCircles } from './previewStories';
import type { PreviewPoll } from './previewData';

const t = (key: string, vars: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));
const now = new Date('2026-12-21T16:00:00Z');
const poll = (id: string, extra: Partial<PreviewPoll> = {}): PreviewPoll => ({
  id, format: 'split', category: { en: 'Food', ar: 'أكل' }, question: { en: `Q ${id}`, ar: `س ${id}` },
  optionA: { en: 'Mango', ar: 'مانجو' }, optionB: { en: 'Pistachio', ar: 'فستق' }, heroImage: '', imageA: '', imageB: '',
  votes: 0, percentA: 0, evidenceKind: 'recorded', tabs: ['for-you'], ...extra,
});
const circles = (polls: PreviewPoll[], dropPolls: PreviewPoll[] = [], livePolls: PreviewPoll[] = []) =>
  storyCircles({ polls, dropPolls, livePolls, now, timeZone: 'Africa/Cairo' });

describe('Home story circles', () => {
  it('Daily Pulse shows the questions released today in the market', () => {
    const polls = [poll('old', { releasedAt: '2026-12-19T10:00:00Z' }), poll('today', { releasedAt: '2026-12-21T06:00:00Z' })];
    expect(circles(polls).pulse.map(p => p.id)).toEqual(['today']);
  });
  it('Daily Pulse falls back to today’s Drop when nothing was released today', () => {
    const old = poll('old', { releasedAt: '2026-12-19T10:00:00Z' });
    const drop = poll('drop', { releasedAt: '2026-12-18T10:00:00Z' });
    expect(circles([old, drop], [drop]).pulse.map(p => p.id)).toEqual(['drop']);
  });
  it('Hot Takes ranks by genuine votes from ten up, and ignores unavailable evidence', () => {
    const polls = [poll('nine', { votes: 9 }), poll('ten', { votes: 10 }), poll('fifty', { votes: 50 }), poll('fake', { votes: 900, evidenceKind: 'unavailable' }), poll('flag', { hotTake: true })];
    expect(circles(polls).hot.map(p => p.id)).toEqual(['fifty', 'ten']);
  });
  it('Hot Takes uses editor-flagged questions when engagement is not sufficient, and is empty without either', () => {
    expect(circles([poll('nine', { votes: 9 }), poll('flag', { hotTake: true })]).hot.map(p => p.id)).toEqual(['flag']);
    expect(circles([poll('nine', { votes: 9 })]).hot).toEqual([]);
  });
  it('Closing Soon holds only questions ending within 24 hours, soonest first', () => {
    const polls = [poll('none'), poll('later', { endsAt: '2026-12-23T16:00:00Z' }), poll('past', { endsAt: '2026-12-21T15:00:00Z' }),
      poll('tonight', { endsAt: '2026-12-21T22:00:00Z' }), poll('soon', { endsAt: '2026-12-21T17:00:00Z' })];
    expect(circles(polls).closing.map(p => p.id)).toEqual(['soon', 'tonight']);
    expect(circles([poll('none')]).closing).toEqual([]);
  });
  it('Live Ask holds only member questions', () => {
    const live = poll('ask', { sourceKind: 'live' });
    expect(circles([poll('a')], [], [live]).live.map(p => p.id)).toEqual(['ask']);
    expect(circles([poll('a')]).live).toEqual([]);
  });
  it('shows results only after the person answered and only from ten votes', () => {
    const p = poll('r', { votes: 4, percentA: 75 });
    expect(storyBody('pulse', p, false, now, 'en', t)).not.toMatch(/%/);
    expect(storyBody('pulse', p, true, now, 'en', t)).toBe('Mango or Pistachio? Your answer is in. 4 people voted, results at 10 votes');
    expect(storyBody('hot', poll('big', { votes: 40, percentA: 60 }), true, now, 'en', t)).toBe('Mango 60% · Pistachio 40% — 40 recorded votes');
  });
  it('never shows percentages without genuine evidence, even after answering', () => {
    expect(storyBody('pulse', poll('z', { votes: 0 }), true, now, 'en', t)).not.toMatch(/%/);
    expect(storyBody('live', poll('l', { votes: 30, percentA: 50, evidenceKind: 'unavailable' }), true, now, 'en', t)).not.toMatch(/%/);
  });
  it('tells how long a closing question has left', () => {
    expect(storyBody('closing', poll('c', { endsAt: '2026-12-21T18:30:00Z' }), false, now, 'en', t)).toContain('Closes in 3h');
  });
  it('Guess the Result never repeats a question another circle shows', () => {
    const polls = [poll('today', { releasedAt: '2026-12-21T06:00:00Z', votes: 30 }), poll('big', { votes: 40 }), poll('six', { votes: 6 }),
      poll('six', { votes: 6 }), poll('four', { votes: 4 }), poll('fixture', { votes: 900, evidenceKind: 'example' })];
    const c = storyCircles({ polls, dropPolls: [], livePolls: [poll('ask', { sourceKind: 'live', votes: 12 })], now, timeZone: 'Africa/Cairo' });
    expect(c.pulse.map(p => p.id)).toEqual(['today']);
    expect(c.hot.map(p => p.id)).toEqual(['big', 'today']);
    expect(c.guess.map(p => p.id)).toEqual(['six', 'four']);
  });
  it('Guess the Result reveals real percentages from ten genuine votes to someone who has voted', () => {
    expect(guessOutcome(poll('g', { votes: 10, percentA: 70 }), 'A', true)).toEqual({ state: 'revealed', votes: 10, percentA: 70, percentB: 30, winner: 'A', correct: true });
    expect(guessOutcome(poll('g', { votes: 25, percentA: 30 }), 'A', true)).toMatchObject({ winner: 'B', correct: false });
    expect(guessOutcome(poll('g', { votes: 12, percentA: 50 }), 'B', true)).toMatchObject({ winner: null, correct: null });
  });
  it('Guess the Result holds the results back until the person has cast their own vote', () => {
    expect(guessOutcome(poll('g', { votes: 40, percentA: 70 }), 'A', false)).toEqual({ state: 'vote-first' });
  });
  it('Guess the Result stays locked under ten genuine votes and says how many are needed', () => {
    expect(guessOutcome(poll('g', { votes: 9, percentA: 100 }), 'A', true)).toEqual({ state: 'locked', votes: 9, needed: 1, progress: 0.9 });
    expect(guessOutcome(poll('g', { votes: 0 }), 'B', false)).toEqual({ state: 'locked', votes: 0, needed: 10, progress: 0 });
    expect(guessOutcome(poll('g', { votes: 500, percentA: 60, evidenceKind: 'unavailable' }), 'A', true)).toEqual({ state: 'locked', votes: 0, needed: 10, progress: 0 });
    expect(guessOutcome(poll('g', { votes: 500, percentA: 60, evidenceKind: 'example' }), 'A', true).state).toBe('locked');
  });
});
