import { resultsReady } from '@/lib/resultGate';
/** UI-only editorial selection, never credit eligibility or publishing schedules. */
export const DEFAULT_DROP_SIZE = 5;
export interface DropSettings { size: number; active: boolean; timeZone: string; hour: number }
export const marketCode = (country?: string | null) => {
  const value = (country || '').trim().toLowerCase();
  if (['eg', 'egypt', 'مصر'].includes(value)) return 'EG';
  if (['ae', 'uae', 'united arab emirates', 'الإمارات'].includes(value)) return 'AE';
  if (['sa', 'saudi arabia', 'السعودية'].includes(value)) return 'SA';
  if (['om', 'oman', 'عمان'].includes(value)) return 'OM';
  return value.toUpperCase() || 'UNKNOWN';
};
export function defaultDropSettings(market: string, egyptHour = 7): DropSettings {
  const zones: Record<string, string> = { EG: 'Africa/Cairo', AE: 'Asia/Dubai', SA: 'Asia/Riyadh', OM: 'Asia/Muscat' };
  return { size: DEFAULT_DROP_SIZE, active: market === 'EG', timeZone: zones[market] || '', hour: market === 'EG' ? egyptHour : 7 };
}
export const validDropSize = (size: unknown) => typeof size === 'number' && Number.isInteger(size) && size >= 1 && size <= 20 ? size : DEFAULT_DROP_SIZE;
function localParts(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}
export function editorialDay(now: Date, settings: DropSettings): string | null {
  if (!settings.active || !settings.timeZone) return null;
  const p = localParts(now, settings.timeZone);
  const day = new Date(`${p.year}-${p.month}-${p.day}T00:00:00Z`);
  if (Number(p.hour) < settings.hour) day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}
/** The instant a market-local editorial day opens (its release hour in that market's own time, DST included). */
export function dropStartAt(day: string, settings: DropSettings): Date | null {
  if (!settings.timeZone || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const target = new Date(`${day}T00:00:00Z`);
  target.setUTCHours(settings.hour);
  let instant = target.getTime();
  for (let i = 0; i < 4; i++) {
    const p = localParts(new Date(instant), settings.timeZone);
    const represented = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
    instant += target.getTime() - represented;
  }
  return new Date(instant);
}
/** The editorial day before or after one, as YYYY-MM-DD. */
export function shiftDay(day: string, by: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}
export function nextDropAt(now: Date, settings: DropSettings): Date | null {
  const day = editorialDay(now, settings);
  return day ? dropStartAt(shiftDay(day, 1), settings) : null;
}
export const dropStorageKey = (userId: string, market: string, day: string) => `versa:home-v2:drop:v1:${userId}:${market}:${day}`;
export function restoreDrop(raw: string | null, available: string[], size: number, votes: Record<string, 'A' | 'B'> = {}): string[] {
  let previous: unknown;
  try { previous = raw ? JSON.parse(raw) : null; } catch { previous = null; }
  // Keep the day's selection even if a question later closes. Never refill a new day with already-voted questions.
  const ids = Array.isArray(previous) ? previous.filter((id): id is string => typeof id === 'string') : [];
  return [...new Set([...ids, ...available.filter(id => !votes[id])])].slice(0, validDropSize(size));
}
export function dropSnapshot(raw: string | null, available: string[], size: number, votes: Record<string, 'A' | 'B'> = {}) {
  let previousSize = 0;
  try { const previous: unknown = raw ? JSON.parse(raw) : []; previousSize = Array.isArray(previous) ? previous.length : 0; } catch { /* recover invalid UI storage */ }
  return restoreDrop(raw, available, Math.max(validDropSize(size), Math.min(previousSize, 20)), votes);
}
export const dropProgress = (ids: string[], votes: Record<string, 'A' | 'B'>) => ids.filter(id => votes[id]).length;
export type EvidenceKind = 'recorded' | 'example' | 'unavailable';
export function validEvidence(a: unknown, b: unknown, kind: EvidenceKind) {
  if (kind === 'unavailable' || typeof a !== 'number' || typeof b !== 'number' || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return { kind: 'unavailable' as EvidenceKind, total: 0, percentA: 0 };
  const total = a + b;
  return { kind, total, percentA: total ? Math.round(a / total * 100) : 0 };
}
/** Horizontal intent only: vertical discovery scrolling must never record a vote. */
export const SWIPE_VOTE_DISTANCE = 48;
export function previewSwipeChoice(dx: number, dy: number): 'A' | 'B' | null {
  if (Math.abs(dx) < SWIPE_VOTE_DISTANCE || Math.abs(dx) <= Math.abs(dy)) return null;
  return dx < 0 ? 'A' : 'B';
}

/** Shared display gate; counts and personal choice remain visible below it. */
export function canShowPercentages(total: number, kind: EvidenceKind | undefined): boolean {
  return Number.isInteger(total) && resultsReady(total) && (kind === 'recorded' || kind === 'example');
}

/** Under ten genuine votes no percentage is shown; the card says how many people voted instead. */
export const isEarlyResult = (total: number, kind: EvidenceKind | undefined) => kind === 'recorded' && Number.isInteger(total) && !resultsReady(total);

/** Existing 'people like you' alignment (own age/city) needs the same ten-vote evidence as overall results. */
export const demoBreakdownVisible = (demoTotal: number) => Number.isInteger(demoTotal) && demoTotal >= 10;

/** Presentation-only diversity: retain ranked order within each category and every eligible item. */
export function variedCategoryOrder<T>(items: T[], category: (item: T) => string): T[] {
  const remaining = [...items];
  const ordered: T[] = [];
  let last: string | undefined;
  while (remaining.length) {
    const different = remaining.findIndex(item => category(item) !== last);
    const index = different < 0 ? 0 : different;
    const [next] = remaining.splice(index, 1);
    ordered.push(next);
    last = category(next);
  }
  return ordered;
}
