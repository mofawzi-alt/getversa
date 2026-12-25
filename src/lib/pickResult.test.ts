import { describe, expect, it } from 'vitest';
import { earlyTallyText, pickCountLabel, pickResult } from './pickResult';

describe('instant result after a pick', () => {
  it('shows raw counts and no percentages under 10 genuine votes', () => {
    const r = pickResult(6, 3, 'A')!;
    expect(r).toMatchObject({ mode: 'early', total: 9, votesA: 6, votesB: 3, percentA: 0, percentB: 0, standing: 'majority' });
    expect(pickCountLabel(r)).toBe('Early result · 9 votes');
    expect(pickCountLabel(r, 'ar')).toBe('نتيجة مبدئية · ٩ صوت');
  });
  it('shows percentages and the total from 10 genuine votes', () => {
    const r = pickResult(7, 3, 'B')!;
    expect(r).toMatchObject({ mode: 'full', total: 10, percentA: 70, percentB: 30, standing: 'minority' });
    expect(pickCountLabel(r)).toBe('10 votes');
    expect(pickCountLabel(r, 'ar')).toBe('١٠ صوت');
  });
  it('calls an equal split a tie, early or not', () => {
    expect(pickResult(4, 4, 'A')!.standing).toBe('tie');
    expect(pickResult(6, 6, 'B')!.standing).toBe('tie');
  });
  it("adds a guest's own pick to what they see, without unlocking percentages early", () => {
    expect(pickResult(4, 5, 'A', { uncountedPick: true })).toMatchObject({ mode: 'early', total: 9, votesA: 5, votesB: 5, percentA: 0, standing: 'tie' });
    expect(pickResult(0, 0, 'B', { uncountedPick: true })).toMatchObject({ mode: 'early', total: 0, votesB: 1, standing: 'first' });
    // A member whose vote is the only genuine vote is the first to choose; a second vote ends that.
    expect(pickResult(1, 0, 'A')).toMatchObject({ total: 1, standing: 'first' });
    expect(pickResult(2, 0, 'A')).toMatchObject({ standing: 'majority' });
    expect(pickResult(1, 0, 'B', { uncountedPick: true })).toMatchObject({ standing: 'tie' });
    expect(pickResult(7, 5, 'B', { uncountedPick: true })).toMatchObject({ mode: 'full', total: 12, votesA: 7, votesB: 6, percentA: 54, percentB: 46, standing: 'minority' });
    expect(pickResult(7, 5, 'B')).toMatchObject({ total: 12, votesB: 5 });
  });
  it('labels genuine votes separately from the guest pick without unlocking percentages', () => {
    const r = pickResult(4, 5, 'A', { uncountedPick: true })!;
    expect(r.total).toBe(9);
    expect(r.mode).toBe('early');
    expect(r.percentA).toBe(0);
    expect(r.percentB).toBe(0);
    expect(pickCountLabel(r)).toBe('Early result · 9 votes + you');
    expect(pickCountLabel(r, 'ar')).toBe('نتيجة مبدئية · ٩ أصوات + انت');
    expect(pickCountLabel(pickResult(0, 0, 'B', { uncountedPick: true })!)).toBe('Early result · 0 votes + you');
    expect(pickCountLabel(pickResult(7, 5, 'B', { uncountedPick: true })!)).toBe('12 votes');
  });
  it('shows nothing before a pick, with no votes, or with unreadable counts', () => {
    expect(pickResult(6, 3, undefined)).toBeNull();
    expect(pickResult(0, 0, 'A')).toBeNull();
    expect(pickResult(undefined, 3, 'A')).toBeNull();
  });
});

describe('separate visible guest tally', () => {
  it('adds shared guest counts to the early raw tally without unlocking percentages', () => {
    expect(pickResult(1, 1, 'A', { guestA: 1, guestB: 0 })).toMatchObject({ mode: 'early', total: 2, visibleTotal: 3, votesA: 2, votesB: 1, percentA: 0, percentB: 0 });
    expect(pickResult(5, 4, 'A', { guestA: 30, guestB: 20 })?.mode).toBe('early');
  });
  it('keeps percentages unchanged from ten member votes and ignores shared guests', () => {
    expect(pickResult(7, 3, 'A', { guestA: 30, guestB: 20 })).toMatchObject({ mode: 'full', total: 10, percentA: 70, percentB: 30 });
  });
});

it('formats the owner example with exact raw option counts', () => {
  const t = (key: string, vars?: Record<string, string | number>) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));
  expect(earlyTallyText(pickResult(1, 1, 'A', { guestA: 1 })!, 'Feteer', 'Koshary', t)).toBe('3 votes so far: 2 Feteer · 1 Koshary');
});
