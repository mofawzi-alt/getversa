/**
 * "Yesterday's results" on Home: which of yesterday's Today's Drop questions come back the
 * next morning. Presentation only; votes, counts and results keep their own sources.
 */
const strings = (raw: string | null): string[] => {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; }
};

/** The Drop this person was given yesterday on this device, in its saved order. */
export const savedDropIds = (raw: string | null) => [...new Set(strings(raw))];

/**
 * Yesterday's questions to show: never one that is also in today's Drop (a question is not
 * shown twice on the same screen), capped at the Drop size.
 */
export function yesterdaySlides<T extends { id: string }>(questions: T[], todayIds: string[], size: number): T[] {
  const today = new Set(todayIds);
  const seen = new Set<string>();
  return questions.filter(q => !today.has(q.id) && !seen.has(q.id) && (seen.add(q.id), true)).slice(0, Math.max(0, size));
}

export const yesterdaySeenKey = (userId: string, market: string, day: string) => `versa:home-v2:yesterday-seen:v1:${userId}:${market}:${day}`;

/** Seen = the person reached the last question; collapsed once they move past it or return later. */
export const reachedLastSlide = (index: number, count: number) => count > 0 && index >= count - 1;
export const movedPastLastSlide = (index: number, count: number) => count > 0 && index >= count;
