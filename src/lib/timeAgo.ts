const UNITS: [number, Intl.RelativeTimeFormatUnit][] = [
  [60, 'minute'], [3600, 'hour'], [86400, 'day'], [604800, 'week'], [2629800, 'month'], [31557600, 'year'],
];

/** Short "3h ago" style age of a published item, in the reader's language; empty when the time is unknown. */
export function timeAgo(iso: string | null | undefined, now: number, lang: string): string {
  const then = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(then)) return '';
  const seconds = Math.max(0, (now - then) / 1000);
  if (seconds < 60) return lang === 'ar' ? 'الآن' : 'now';
  let unit = UNITS[0];
  for (const candidate of UNITS) if (seconds >= candidate[0]) unit = candidate;
  return new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar-EG' : 'en', { numeric: 'always', style: 'narrow' }).format(-Math.floor(seconds / unit[0]), unit[1]);
}

/** A question counts as new for seven days after it is published. */
export const RECENT_MS = 7 * 86_400_000;
export const isRecent = (iso: string | null | undefined, now: number) => {
  const then = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(then) && now - then < RECENT_MS;
};

/**
 * What a card header shows after the category: how long ago for a question published in the
 * last seven days; for an older one today's picks when there are any, otherwise nothing.
 */
export function headerNote(iso: string | null | undefined, picksToday: number | undefined, now: number, lang: string): { kind: 'ago'; text: string } | { kind: 'today'; count: number } | null {
  if (isRecent(iso, now)) return { kind: 'ago', text: timeAgo(iso, now, lang) };
  return picksToday && picksToday > 0 ? { kind: 'today', count: picksToday } : null;
}
