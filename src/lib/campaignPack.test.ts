import { describe, expect, it } from 'vitest';
import { isPackOnly, nextPackStep, orderPack, packSummaryTitle } from './campaignPack';

describe('brand pack rules', () => {
  it('shows questions in the owner order, so question 1 opens the pack', () => {
    const polls = [{ id: 'c', series_order: 3 }, { id: 'x', series_order: null }, { id: 'a', series_order: 1 }, { id: 'b', series_order: 2 }];
    expect(orderPack(polls).map(p => p.id)).toEqual(['a', 'b', 'c', 'x']);
  });

  it('continues with the next unanswered question and ends on the summary', () => {
    const ids = ['a', 'b', 'c'];
    expect(nextPackStep(ids, {}, -1)).toBe(0);
    expect(nextPackStep(ids, { a: 'A', b: 'B' }, 0)).toBe(2);
    expect(nextPackStep(ids, { a: 'A', b: 'B', c: 'A' }, -1)).toBe(3);
  });

  it('keeps a pack-only question out of the feed, and no other question', () => {
    expect(isPackOnly({ tags: ['pack-only'] })).toBe(true);
    expect(isPackOnly({ tags: [] })).toBe(false);
    expect(isPackOnly({ tags: null })).toBe(false);
  });

  it('says "vs Egypt" only for an Egypt-only pack', () => {
    expect(packSummaryTitle(['Egypt'])).toBe('Your picks vs Egypt');
    expect(packSummaryTitle(['Egypt', 'UAE'])).toBe('Your picks vs everyone');
    expect(packSummaryTitle(null)).toBe('Your picks vs everyone');
  });
});
