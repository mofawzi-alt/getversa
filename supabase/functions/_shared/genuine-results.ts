// Totals from real recorded votes only. Starter votes are never added, so notification
// texts and reports cannot quote a figure that no real person produced.
// Rows keep the shape the older totals call returned, so callers read the same fields.
export interface GenuineResultRow { poll_id: string; total_votes: number; votes_a: number; votes_b: number; percent_a: number; percent_b: number }

// deno-lint-ignore no-explicit-any
export async function genuineResults(supabase: any, pollIds: string[]): Promise<{ data: GenuineResultRow[] | null; error: unknown }> {
  const ids = [...new Set((pollIds || []).filter(Boolean))];
  const out: GenuineResultRow[] = [];
  for (let i = 0; i < ids.length; i += 500) {
    const { data, error } = await supabase.rpc("get_genuine_poll_counts", { p_poll_ids: ids.slice(i, i + 500) });
    if (error) return { data: null, error };
    for (const row of data || []) {
      const a = Number(row.real_votes_a) || 0, b = Number(row.real_votes_b) || 0, total = a + b;
      const pa = total > 0 ? Math.round((a / total) * 100) : 0;
      out.push({ poll_id: row.poll_id, total_votes: total, votes_a: a, votes_b: b, percent_a: pa, percent_b: total > 0 ? 100 - pa : 0 });
    }
  }
  return { data: out, error: null };
}
