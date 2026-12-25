import { describe, expect, it, vi } from 'vitest';

const ranges: [number, number][] = [];
vi.mock('@/integrations/supabase/client', () => {
  const total = 1241;
  const builder: any = { select: () => builder, eq: () => builder, order: () => builder,
    range: async (from: number, to: number) => { ranges.push([from, to]); return { data: Array.from({ length: Math.max(0, Math.min(to + 1, total) - from) }, (_, i) => ({ id: from + i })), error: null }; } };
  return { supabase: { from: () => builder } };
});
import { fetchAllVotes } from './allVotes';

describe('member vote history', () => {
  it('reads the full history past the first 1,000 rows', async () => {
    const rows = await fetchAllVotes('u1', 'id');
    expect(rows).toHaveLength(1241);
    expect(ranges[1][0]).toBe(1000);
  });
});
