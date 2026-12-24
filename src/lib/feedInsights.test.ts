import { describe, expect, it } from 'vitest';
import { chooseInsights, insightSlots, withInsights, INSIGHT_EVERY, INSIGHT_FIRST } from './feedInsights';
import type { FeedEntry } from './feedCarousels';

type Item = { id: string; ready?: boolean };
const cards = (count: number, readyFrom = 0): FeedEntry<Item>[] => Array.from({ length: count }, (_, i) => ({ kind: 'card', item: { id: `q${i}`, ready: i >= readyFrom } }));
const ready = (item: Item) => Boolean(item.ready);

describe('"Egypt said" results cards in the feed', () => {
  it('places one roughly every 8–10 cards', () => {
    expect(INSIGHT_EVERY).toBeGreaterThanOrEqual(8);
    expect(INSIGHT_EVERY).toBeLessThanOrEqual(10);
    expect(insightSlots(30)).toEqual([INSIGHT_FIRST, INSIGHT_FIRST + INSIGHT_EVERY, INSIGHT_FIRST + 2 * INSIGHT_EVERY]);
  });
  it('never puts a results card among the first three cards', () => {
    expect(Math.min(...insightSlots(200))).toBeGreaterThanOrEqual(3);
    expect(withInsights(cards(30), [{ id: 'x' }, { id: 'y' }]).slice(0, 3).every(entry => entry.kind === 'card')).toBe(true);
  });
  it('uses only questions that are ready, from further down the feed, never twice', () => {
    const entries = cards(30, 20);
    const chosen = chooseInsights([], entries, ready);
    expect(chosen).toEqual(['q20', 'q21', 'q23']);
    expect(chooseInsights([], cards(30, 99), ready)).toEqual([null, null, null]);
  });
  it('decides each place once: earlier choices stay, and an empty place is never filled later above the person', () => {
    const first = chooseInsights([], cards(12, 8), ready);
    expect(first).toEqual(['q8']);
    expect(chooseInsights(first, cards(30, 8), ready).slice(0, 1)).toEqual(first);
    const empty = chooseInsights([], cards(12, 99), ready);
    expect(empty).toEqual([null]);
    expect(chooseInsights(empty, cards(30, 20), ready)).toEqual([null, 'q20', 'q23']);
  });
  it('inserts the results card without removing or reordering questions', () => {
    const entries = cards(12);
    const out = withInsights(entries, [{ id: 'q9' }]);
    expect(out[INSIGHT_FIRST]).toEqual({ kind: 'insight', item: { id: 'q9' } });
    expect(out.filter(entry => entry.kind === 'card')).toEqual(entries);
    expect(withInsights(entries, [undefined])).toEqual(entries);
  });
});
