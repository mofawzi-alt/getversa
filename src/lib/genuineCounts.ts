import { supabase } from '@/integrations/supabase/client';

export interface GenuineCount { poll_id: string; real_votes_a: number; real_votes_b: number }
const CHUNK = 200;

/**
 * Genuine A/B totals per question from the server aggregate. Members cannot read other
 * people's vote rows, so totals must never be tallied from the votes table in the app.
 * Starter votes are not included. Throws when the aggregate cannot be read.
 */
export async function fetchGenuineCounts(pollIds: string[]): Promise<GenuineCount[]> {
  const ids = [...new Set(pollIds.filter(Boolean))];
  const out: GenuineCount[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    const { data, error } = await supabase.rpc('get_genuine_poll_counts', { p_poll_ids: ids.slice(i, i + CHUNK) });
    if (error) throw error;
    out.push(...((data || []) as GenuineCount[]));
  }
  return out;
}

/**
 * Genuine A/B totals per question for a time period (this week, last 24 hours…), from the
 * server aggregate. Only questions with at least one genuine vote in the period are returned,
 * most voted first. The server rounds the period outwards to whole hours.
 */
export async function fetchGenuineWindowCounts(since: Date | string, options: { until?: Date | string; pollIds?: string[] } = {}): Promise<GenuineCount[]> {
  const iso = (value: Date | string) => (typeof value === 'string' ? value : value.toISOString());
  const ids = options.pollIds ? [...new Set(options.pollIds.filter(Boolean))] : null;
  if (ids && ids.length === 0) return [];
  const out: GenuineCount[] = [];
  const chunks = ids ? Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK)) : [null];
  for (const chunk of chunks) {
    const { data, error } = await (supabase.rpc as any)('get_genuine_poll_counts_window', {
      p_since: iso(since), p_until: options.until ? iso(options.until) : null, p_poll_ids: chunk,
    });
    if (error) throw error;
    out.push(...((data || []) as GenuineCount[]));
  }
  return out;
}

/** Totals and rounded percentages for one question; zero votes gives the caller's neutral value. */
export function genuineSplit(row: Pick<GenuineCount, 'real_votes_a' | 'real_votes_b'> | undefined, emptyPercentA = 0) {
  const a = row?.real_votes_a ?? 0, b = row?.real_votes_b ?? 0, total = a + b;
  const percentA = total > 0 ? Math.round((a / total) * 100) : emptyPercentA;
  return { votesA: a, votesB: b, totalVotes: total, percentA, percentB: 100 - percentA };
}
