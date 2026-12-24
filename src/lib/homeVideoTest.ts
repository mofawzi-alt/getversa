import type { FeedEntry } from './feedCarousels';
import type { SessionCandidate } from './feedSession';

/** Owner's seven-day Home-only video test. No poll schedule or vote changes. */
export const VIDEO_TEST_START = Date.parse('2026-12-24T11:35:00Z');
export const VIDEO_TEST_END = Date.parse('2026-12-31T11:35:00Z');
export const VIDEO_TEST_IDS = [
  '681ac911-53fd-48c8-b857-89ce0577f240',
  '1006d573-6bdf-4420-a9d4-64dadde12fea',
  '471e2c1f-ec2c-4970-b984-07f7cd9f563f',
] as const;
export const videoTestActive = (now = Date.now()) => now >= VIDEO_TEST_START && now < VIDEO_TEST_END;
export const isHomeVideoTest = (id: string, now = Date.now()) => videoTestActive(now) && VIDEO_TEST_IDS.some(value => value === id);

/** Even a member who answered every loaded question needs intervening cards, not three adjacent videos. */
export function homeVideoTestCandidates(items: SessionCandidate[], now = Date.now()): SessionCandidate[] {
  if (!videoTestActive(now)) return items;
  let gaps = items.filter(item => !isHomeVideoTest(item.id, now) && !item.answered).length;
  return items.map(item => {
    if (isHomeVideoTest(item.id, now)) return { ...item, answered: false };
    if (gaps < 5 && item.answered) { gaps++; return { ...item, answered: false }; }
    return item;
  });
}

/** Standalone cards at positions 2, 5 and 8 in For You; never inside a carousel or duplicated. */
export function placeHomeVideoTest<T extends { id: string }>(entries: FeedEntry<T>[], now = Date.now()): FeedEntry<T>[] {
  if (!videoTestActive(now)) return entries;
  const all = entries.flatMap(entry => entry.kind === 'card' ? [entry.item] : entry.items);
  const byId = new Map(all.map(item => [item.id, item]));
  const out = entries.flatMap<FeedEntry<T>>(entry => {
    if (entry.kind === 'card') return isHomeVideoTest(entry.item.id, now) ? [] : [entry];
    const items = entry.items.filter(item => !isHomeVideoTest(item.id, now));
    return items.length ? [{ ...entry, items }] : [];
  });
  VIDEO_TEST_IDS.forEach((id, index) => {
    const item = byId.get(id);
    if (item) out.splice(Math.min(1 + index * 3, out.length), 0, { kind: 'card', item });
  });
  return out;
}