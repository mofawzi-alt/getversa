import { describe, expect, it } from 'vitest';
import { buildTaste, matchScore, personalizationOn, personalizeOrder, tasteReady, type FeedSignal, type FeedTaste } from './feedPersonalization';

type Item = { id: string } & FeedSignal;
const cats = ['Food', 'Tech', 'Fashion', 'Sports', 'Money'];
// 100 questions in everyone's order, categories rotating.
const feed: Item[] = Array.from({ length: 100 }, (_, i) => ({ id: `q${i}`, category: cats[i % 5], shared: false, dimensions: i % 10 === 1 ? ['Budget vs Premium'] : [] }));
const foodie: FeedTaste = { choices: 40, categories: { Food: { answered: 25, liked: 6, skipped: 0 }, Tech: { answered: 5, liked: 0, skipped: 9 } }, interests: ['Food'], leans: {} };
const order = (items: Item[], taste: FeedTaste | null) => personalizeOrder(items, item => item, taste);

describe('Home personalization', () => {
  it('leaves guests and members under 20 choices on the normal feed', () => {
    expect(order(feed, null)).toBe(feed);
    expect(order(feed, { ...foodie, choices: 19 })).toBe(feed);
    expect(tasteReady({ ...foodie, choices: 20 })).toBe(true);
  });

  it('gives about 60% matched questions and 40% from everyone\'s order', () => {
    const first = order(feed, foodie).slice(0, 20);
    const matched = first.filter(item => item.category === 'Food').length;
    expect(matched).toBeGreaterThanOrEqual(12);
    // The shared slots are the next questions in everyone's order: q0 leads, as for everyone.
    expect(first[0].id).toBe('q0');
    const sharedSlots = [0, 3, 5, 8, 10, 13, 15, 18].map(i => first[i].id);
    const normalOrder = feed.filter(item => sharedSlots.includes(item.id)).map(item => item.id);
    expect(sharedSlots).toEqual(normalOrder);
  });

  it('never hides a category or drops a question', () => {
    const result = order(feed, foodie);
    expect(result).toHaveLength(feed.length);
    expect(new Set(result.map(item => item.id)).size).toBe(feed.length);
    expect(new Set(result.slice(0, 20).map(item => item.category))).toEqual(new Set(cats));
  });

  it('keeps brand, pinned and brand-new questions in the place everyone gets', () => {
    const withBrand = feed.map((item, i) => (i === 5 ? { ...item, shared: true } : item)); // q5 is Food and would otherwise match
    const result = order(withBrand, foodie);
    const normalBefore = withBrand.slice(0, 5).map(item => item.id);
    const position = result.findIndex(item => item.id === 'q5');
    // It arrives through a shared slot, after the earlier questions of everyone's order that were not already shown.
    expect(result.slice(0, position).filter(item => normalBefore.includes(item.id))).toHaveLength(5);
    expect(matchScore(withBrand[5], foodie)).toBeGreaterThan(0);
  });

  it('scores liked and answered categories up, skipped ones down, and leaned dimensions up', () => {
    const food = matchScore({ category: 'Food', shared: false, dimensions: [] }, foodie);
    const tech = matchScore({ category: 'Tech', shared: false, dimensions: [] }, foodie);
    expect(food).toBeGreaterThan(tech);
    const premium = { ...foodie, leans: { 'Budget vs Premium': -4 } };
    expect(matchScore({ category: 'Money', shared: false, dimensions: ['Budget vs Premium'] }, premium))
      .toBeGreaterThan(matchScore({ category: 'Money', shared: false, dimensions: [] }, premium));
  });

  it('builds taste from the member\'s own history, ignoring dimensions without a real lean', () => {
    const taste = buildTaste({ choices: 22, categories: [{ category: 'food', answered: 3, liked: 1, skipped: 0 }, { category: 'Food & Drink', answered: 4, liked: 0, skipped: 2 }],
      dimensions: [{ name: 'Local vs Global', score: -2, votes: 5 }, { name: 'Budget vs Premium', score: 3, votes: 1 }, { name: 'Health vs Indulgence', score: 0, votes: 9 }] }, ['food'], () => 'Food');
    expect(taste).toEqual({ choices: 22, categories: { Food: { answered: 7, liked: 1, skipped: 2 } }, interests: ['Food'], leans: { 'Local vs Global': -2 }, holdout: false });
  });

  it('is live for members on the published site, as approved', () => {
    expect(personalizationOn(false, false)).toBe(true);
  });

  it('keeps the comparison group on the normal feed even with 20+ choices', () => {
    expect(tasteReady({ ...foodie, holdout: true })).toBe(false);
    expect(order(feed, { ...foodie, holdout: true })).toBe(feed);
  });
});
