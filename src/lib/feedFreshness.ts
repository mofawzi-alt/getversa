import { resultsReady } from '@/lib/resultGate';

/**
 * Freshness of the Home feed (owner, 25 Dec 2026). A question counts as seen once it has been
 * on screen for two seconds. On every load or refresh the feed is ordered in groups:
 * released today and unseen, other unseen, answered questions whose result changed since the
 * person last saw it, seen but unanswered, and finally answered questions with no change.
 * Nothing here labels a question as new or reports activity: it only orders what exists.
 */
export type Leader = 'A' | 'B' | null;
/** ready is null when the person had not answered, so they never saw a result to compare with. */
export interface SeenEntry { at: number; ready: boolean | null; leader: Leader }
export type SeenMap = Record<string, SeenEntry>;
export interface ResultState { ready: boolean | null; leader: Leader }
export interface FreshSnapshot { seen: SeenMap; answered: Set<string>; changed: Set<string> }
/** 0 released today and unseen · 1 unseen · 2 answered, result changed · 3 seen, unanswered · 4 answered. */
export type FreshGroup = 0 | 1 | 2 | 3 | 4;

export const SEEN_AFTER_MS = 2000;
export const AUTO_REFRESH_AFTER_MS = 30 * 60 * 1000;
export const NO_RESULT: ResultState = { ready: null, leader: null };

export function resultState(votesA: number, votesB: number): ResultState {
  return { ready: resultsReady(votesA + votesB), leader: votesA > votesB ? 'A' : votesB > votesA ? 'B' : null };
}

/** Meaningful change only: results unlocked at 10 votes, or the lead moved from one option to the other. */
export function resultChanged(previous: SeenEntry | undefined, current: ResultState): boolean {
  if (!previous || previous.ready === null || !current.ready) return false;
  if (!previous.ready) return true;
  return !!previous.leader && !!current.leader && previous.leader !== current.leader;
}

export function freshGroup(id: string, snapshot: FreshSnapshot | null | undefined, releasedToday: boolean): FreshGroup {
  if (!snapshot) return releasedToday ? 0 : 1;
  if (snapshot.answered.has(id)) return snapshot.changed.has(id) ? 2 : 4;
  if (snapshot.seen[id]) return 3;
  return releasedToday ? 0 : 1;
}

/** Groups in order; inside a group the given order (near-result first, personal matches) is kept. */
export function orderByFreshness<T>(items: T[], groupOf: (item: T) => FreshGroup): T[] {
  const groups: T[][] = [[], [], [], [], []];
  for (const item of items) groups[groupOf(item)].push(item);
  return groups.flat();
}

/** Breaks up runs of video questions with the next photo question, so the two are mixed. */
export function spreadVideos<T>(items: T[], isVideo: (item: T) => boolean): T[] {
  const rest = [...items];
  const out: T[] = [];
  while (rest.length) {
    let index = 0;
    if (out.length && isVideo(out[out.length - 1]) && isVideo(rest[0])) {
      const photo = rest.findIndex(item => !isVideo(item));
      if (photo > 0) index = photo;
    }
    out.push(rest.splice(index, 1)[0]);
  }
  return out;
}

/** The feed order for one load: freshness groups, with photo and video questions mixed among the unseen ones. */
export function arrangeFresh<T>(items: T[], groupOf: (item: T) => FreshGroup, isVideo: (item: T) => boolean): T[] {
  const groups: T[][] = [[], [], [], [], []];
  for (const item of items) groups[groupOf(item)].push(item);
  return [spreadVideos(groups[0], isVideo), spreadVideos(groups[1], isVideo), groups[2], groups[3], groups[4]].flat();
}

const dayKey = (ms: number, timeZone?: string) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms); }
  catch { return new Date(ms).toDateString(); }
};
/** True when the question was released on the current calendar day of the market (or the device). */
export function releasedToday(releasedAt: string | null | undefined, now: number, timeZone?: string): boolean {
  const released = releasedAt ? Date.parse(releasedAt) : NaN;
  return Number.isFinite(released) && released <= now && dayKey(released, timeZone) === dayKey(now, timeZone);
}

/** A write is needed for a first sighting, or when the result the person can see differs from the saved one. */
export function needsWrite(previous: SeenEntry | undefined, current: ResultState): boolean {
  if (!previous) return true;
  if (current.ready === null) return false;
  return previous.ready !== current.ready || previous.leader !== current.leader;
}

/** Two records of what was seen, keeping the more recent sighting of each question. */
export function mergeSeen(a: SeenMap, b: SeenMap): SeenMap {
  const out: SeenMap = { ...a };
  for (const [id, entry] of Object.entries(b)) if (!out[id] || entry.at > out[id].at) out[id] = entry;
  return out;
}

export const shouldAutoRefresh = (hiddenAt: number, now: number) => now - hiddenAt >= AUTO_REFRESH_AFTER_MS;
/** "You're all caught up": nothing unseen and no changed result. */
export const nothingNew = (groups: FreshGroup[]) => !groups.some(group => group <= 2);
