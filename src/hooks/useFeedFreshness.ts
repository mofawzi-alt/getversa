import { useCallback, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAllVotes } from '@/lib/allVotes';
import { fetchGenuineCounts } from '@/lib/genuineCounts';
import type { FeedCandidate } from '@/lib/feedPriority';
import { freshGroup, mergeSeen, needsWrite, orderByFreshness, releasedToday, resultChanged, resultState, type FreshGroup, type FreshSnapshot, type ResultState, type SeenEntry, type SeenMap } from '@/lib/feedFreshness';
import { clearLocalSeen, fetchServerSeen, guestAnswered, pushSeen, readLocalSeen, writeLocalSeen } from '@/lib/seenStore';

const CHANGE_CHECK_LIMIT = 400;
const FLUSH_AFTER_MS = 4000;

/** What the person has seen and answered, read once per load or refresh so the order holds still during a visit. */
async function loadSnapshot(userId: string | null): Promise<FreshSnapshot> {
  let seen = readLocalSeen(userId);
  let answered = new Set<string>();
  if (userId) {
    try { seen = mergeSeen(await fetchServerSeen(userId), seen); } catch { /* the device copy still orders the feed */ }
    // What this person saw as a guest on this device carries into their account.
    const guest = readLocalSeen(null);
    const carried = Object.entries(guest).filter(([id]) => !seen[id]);
    if (carried.length) {
      seen = mergeSeen(seen, Object.fromEntries(carried));
      try { await pushSeen(userId, carried); clearLocalSeen(null); } catch { /* tried again on the next load */ }
    } else if (Object.keys(guest).length) clearLocalSeen(null);
    try { answered = new Set((await fetchAllVotes<{ poll_id: string }>(userId, 'poll_id')).map(vote => vote.poll_id)); } catch { /* answers on loaded cards still apply */ }
  } else answered = guestAnswered();
  // Changed results: only for answered questions whose result the person saw before, against today's genuine counts.
  const changed = new Set<string>();
  const compare = [...answered].filter(id => seen[id] && seen[id].ready !== null).sort((a, b) => seen[b].at - seen[a].at).slice(0, CHANGE_CHECK_LIMIT);
  if (compare.length) {
    try {
      for (const row of await fetchGenuineCounts(compare)) if (resultChanged(seen[row.poll_id], resultState(row.real_votes_a, row.real_votes_b))) changed.add(row.poll_id);
    } catch { /* unreadable counts mean no question is treated as changed */ }
  }
  writeLocalSeen(userId, seen);
  return { seen, answered, changed };
}

/** Seen-question tracking and the freshness order of the Home feed. */
export function useFeedFreshness(timeZone: () => string | undefined) {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  const query = useQuery({ queryKey: ['feed-freshness', userId ?? 'guest'], enabled: !loading, staleTime: Infinity, gcTime: 0,
    refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false, queryFn: () => loadSnapshot(userId) });
  const snapshot = useRef<FreshSnapshot | null>(null);
  snapshot.current = query.data ?? null;
  const live = useRef<SeenMap>({});
  const queue = useRef<Map<string, SeenEntry>>(new Map());
  const timer = useRef<number | null>(null);
  const leadCount = useRef(0);
  useEffect(() => { if (query.data) live.current = mergeSeen(query.data.seen, live.current); }, [query.data]);

  const flush = useCallback(async () => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    if (!queue.current.size) return;
    const entries = [...queue.current.entries()];
    queue.current.clear();
    writeLocalSeen(userId, live.current);
    if (userId) { try { await pushSeen(userId, entries); } catch { /* kept on the device; saved again when next seen */ } }
  }, [userId]);
  useEffect(() => () => { void flush(); live.current = {}; }, [flush]);

  /** Records that a question was on screen for two seconds, with the result the person could see, if any. */
  const mark = useCallback((id: string, state: ResultState, activityAt?: number) => {
    const previous = live.current[id];
    // Activity shown on the card (a repost) after the last sighting is recorded as seen again, so it is not raised twice.
    const sawActivity = !!previous && !!activityAt && previous.at < activityAt;
    if (!needsWrite(previous, state) && !sawActivity) return;
    const entry: SeenEntry = { at: Date.now(), ready: state.ready ?? previous?.ready ?? null, leader: state.leader ?? previous?.leader ?? null };
    live.current[id] = entry;
    queue.current.set(id, entry);
    if (!timer.current) timer.current = window.setTimeout(() => { timer.current = null; void flush(); }, FLUSH_AFTER_MS);
  }, [flush]);

  const groupOf = useCallback((id: string, releasedAt?: string | null): FreshGroup =>
    freshGroup(id, snapshot.current, releasedToday(releasedAt, Date.now(), timeZone())), [timeZone]);
  /** The whole candidate list in freshness order; also notes how many questions come before the seen-but-unanswered ones. */
  const regroup = useCallback((ids: string[], rows: FeedCandidate[]): string[] => {
    const released = new Map(rows.map(row => [row.poll_id, row.released_at] as [string, string | null]));
    const groups = new Map(ids.map(id => [id, groupOf(id, released.get(id))] as [string, FreshGroup]));
    leadCount.current = ids.filter(id => (groups.get(id) ?? 1) <= 2).length;
    return orderByFreshness(ids, id => groups.get(id) ?? 1);
  }, [groupOf]);

  /** A new load: saves what was seen, then reads seen, answered and changed again. */
  const refresh = useCallback(async () => {
    await flush();
    const result = await query.refetch();
    if (result.data) snapshot.current = result.data;
  }, [flush, query.refetch]);

  return { settled: query.isSuccess || query.isError, snapshot: query.data ?? null, groupOf, regroup, leadCount, mark, flush, refresh };
}
