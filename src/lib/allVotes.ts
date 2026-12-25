import { supabase } from '@/integrations/supabase/client';

/**
 * Every vote row of one member, newest first. One request returns at most 1,000 rows, so
 * taste numbers read the history page by page instead of stopping at the first 1,000.
 */
export async function fetchAllVotes<T = Record<string, unknown>>(userId: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; ) {
    const { data, error } = await (supabase.from('votes') as any).select(columns).eq('user_id', userId)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, from + 999);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...(data as T[]));
    from += data.length;
  }
  return rows;
}
