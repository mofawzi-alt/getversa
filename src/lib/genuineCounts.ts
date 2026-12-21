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

export interface GenuineResult { poll_id: string; total_votes: number; votes_a: number; votes_b: number; percent_a: number; percent_b: number }
/**
 * Genuine totals in the shape older screens already read (total_votes, votes_a, percent_a…),
 * so a screen can switch source without changing how it displays results. A question with no
 * genuine vote reports 0 votes and 0%/0%, as the previous source did for a question without votes.
 */
export async function fetchGenuineResults(pollIds: string[]): Promise<GenuineResult[]> {
  return (await fetchGenuineCounts(pollIds)).map(row => {
    const { votesA, votesB, totalVotes, percentA } = genuineSplit(row);
    return { poll_id: row.poll_id, total_votes: totalVotes, votes_a: votesA, votes_b: votesB, percent_a: percentA, percent_b: totalVotes > 0 ? 100 - percentA : 0 };
  });
}

export interface GenderTeaserSplit { maleA: number; femaleA: number }

/**
 * Gender teaser figures for one question, decided entirely by the server: signed-in voters only,
 * and only when both men and women have at least 10 genuine votes. Anything else is null,
 * so the teaser is hidden rather than shown with a guessed or zero value.
 */
export async function fetchGenderTeaser(pollId: string): Promise<GenderTeaserSplit | null> {
  if (!pollId) return null;
  const { data, error } = await supabase.rpc('get_gender_teaser', { p_poll_id: pollId });
  const row = !error && Array.isArray(data) ? data[0] : null;
  if (!row || typeof row.male_percent_a !== 'number' || typeof row.female_percent_a !== 'number') return null;
  return { maleA: row.male_percent_a, femaleA: row.female_percent_a };
}

/**
 * Drop-in for screens that used the older totals call: the same rows, from genuine votes only,
 * answering { data, error } so callers keep their existing handling. Starter votes are never included.
 */
export async function genuineResultsRpc(pollIds: string[]): Promise<{ data: GenuineResult[] | null; error: unknown }> {
  try { return { data: await fetchGenuineResults(pollIds), error: null }; }
  catch (error) { return { data: null, error }; }
}
