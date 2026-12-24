import type { FeedEntry } from './feedCarousels';

/** A results card sits after the first five feed items (never among the first three, so Home opens on a question), then one every nine: roughly every 8–10 cards. */
export const INSIGHT_FIRST = 5;
export const INSIGHT_EVERY = 9;

export type InsightEntry<T> = FeedEntry<T> | { kind: 'insight'; item: T };

/** Feed positions (counted in items without results cards) that take a results card. */
export function insightSlots(count: number): number[] {
  const slots: number[] = [];
  for (let at = INSIGHT_FIRST; at < count; at += INSIGHT_EVERY) slots.push(at);
  return slots;
}

/**
 * Picks the question each results card shows, one decision per place, made once: when the feed
 * first reaches that place. Only a question that `ready` allows (the person already answered it
 * and it has enough genuine votes) and that sits further down the feed, so the card never repeats
 * something just above it. A place with nothing ready stays empty for the visit (`null`), so a
 * results card never appears or changes above the person later.
 */
export function chooseInsights<T extends { id: string }>(chosen: (string | null)[], entries: FeedEntry<T>[], ready: (item: T) => boolean): (string | null)[] {
  const out = [...chosen];
  const slots = insightSlots(entries.length);
  for (let k = out.length; k < slots.length; k++) {
    const next = entries.slice(slots[k]).find(entry => entry.kind === 'card' && !out.includes(entry.item.id) && ready(entry.item));
    out.push(next && next.kind === 'card' ? next.item.id : null);
  }
  return out;
}

/** Places the chosen results cards between the feed items; a missing one leaves its place empty. */
export function withInsights<T>(entries: FeedEntry<T>[], insights: (T | undefined)[]): InsightEntry<T>[] {
  const slots = insightSlots(entries.length);
  const out: InsightEntry<T>[] = [];
  entries.forEach((entry, index) => {
    const k = slots.indexOf(index);
    if (k >= 0 && insights[k]) out.push({ kind: 'insight', item: insights[k]! });
    out.push(entry);
  });
  return out;
}
