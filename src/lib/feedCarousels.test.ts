import { describe, expect, it } from 'vitest';
import { planCarousels, withCarousels } from './feedCarousels';

type Q = { id: string; cat: string; voted?: boolean };
const q = (id: string, cat: string, voted = false): Q => ({ id, cat, voted });
const plan = (items: Q[], existing = []) => planCarousels(items, i => i.cat, i => !i.voted, existing);
const many = (cat: string, n: number, voted = false) => Array.from({ length: n }, (_, i) => q(`${cat}${i}`, cat, voted));

describe('feed carousels', () => {
  it('needs at least 3 unanswered questions in a category and takes at most 5', () => {
    expect(plan([...many('Food', 2), ...many('Money', 3, true)])).toEqual([]);
    expect(plan(many('Food', 7))).toEqual([{ category: 'Food', ids: ['Food0', 'Food1', 'Food2', 'Food3', 'Food4'] }]);
  });
  it('shows no more than 2 carousels in a session and keeps the ones already chosen', () => {
    const items = [...many('Food', 4), ...many('Money', 3), ...many('Egypt', 5)];
    const first = plan(items);
    expect(first.map(p => p.category)).toEqual(['Egypt', 'Food']);
    const answered = items.map(i => ({ ...i, voted: true }));
    expect(plan(answered, first as never)).toEqual(first);
  });
  it('never shows a question both in a carousel and as a single card', () => {
    const items = [...many('Food', 4), ...many('Other', 20).map((i, n) => ({ ...i, cat: `c${n}` }))];
    const feed = withCarousels(items, plan(items));
    const singles = feed.flatMap(e => e.kind === 'card' ? [e.item.id] : []);
    const inside = feed.flatMap(e => e.kind === 'carousel' ? e.items.map(i => i.id) : []);
    expect(inside).toEqual(['Food0', 'Food1', 'Food2', 'Food3']);
    expect(singles.filter(id => inside.includes(id))).toEqual([]);
    expect(new Set([...singles, ...inside]).size).toBe(items.length);
  });
  it('places one carousel after 8 single cards and the next after 9 more', () => {
    const items = [...many('Food', 3), ...many('Money', 3), ...many('a', 30).map((i, n) => ({ ...i, cat: `c${n}` }))];
    const feed = withCarousels(items, plan(items));
    expect(feed.map((e, i) => e.kind === 'carousel' ? i : -1).filter(i => i >= 0)).toEqual([8, 18]);
  });
  it('keeps questions as single cards when there is no room for their carousel', () => {
    const items = [...many('Food', 3), ...many('x', 4).map((i, n) => ({ ...i, cat: `c${n}` }))];
    const feed = withCarousels(items, plan(items));
    expect(feed.every(e => e.kind === 'card')).toBe(true);
    expect(feed).toHaveLength(7);
  });
});
