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

/** Totals and rounded percentages for one question; zero votes gives the caller's neutral value. */
export function genuineSplit(row: Pick<GenuineCount, 'real_votes_a' | 'real_votes_b'> | undefined, emptyPercentA = 0) {
  const a = row?.real_votes_a ?? 0, b = row?.real_votes_b ?? 0, total = a + b;
  const percentA = total > 0 ? Math.round((a / total) * 100) : emptyPercentA;
  return { votesA: a, votesB: b, totalVotes: total, percentA, percentB: 100 - percentA };
}
