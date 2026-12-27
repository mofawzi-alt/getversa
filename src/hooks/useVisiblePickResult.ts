import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { pickResult } from '@/lib/pickResult';
import { TALLY_EVENT } from '@/lib/guestResultTally';

type VisibleTallyRow = { real_a: number; real_b: number; guest_a: number; guest_b: number };
const earlyTally = (row: VisibleTallyRow | null | undefined, fallbackA: number, fallbackB: number) => {
  const total = row ? row.real_a + row.real_b : fallbackA + fallbackB;
  return !Number.isFinite(total) || total < 10;
};

/** Refresh only visible early result screens; no guest tally enters feed ordering or reporting. */
export function useVisiblePickResult(pollId: string | undefined, a: number, b: number, choice?: 'A' | 'B' | null, guest = false, active = true) {
  const qc = useQueryClient();
  const query = useQuery<VisibleTallyRow | null>({ queryKey: ['visible-pick-result', pollId],
    enabled: active && !!choice && !!pollId && /^[0-9a-f-]{36}$/i.test(pollId),
    refetchInterval: query => active && earlyTally(query.state.data, a, b) ? 3000 : false,
    refetchOnWindowFocus: query => active && earlyTally(query.state.data, a, b),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_visible_early_tally', { p_poll_id: pollId! });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  useEffect(() => {
    const refresh = (event: Event) => { if ((event as CustomEvent).detail === pollId) void qc.invalidateQueries({ queryKey: ['visible-pick-result', pollId] }); };
    window.addEventListener(TALLY_EVENT, refresh);
    return () => window.removeEventListener(TALLY_EVENT, refresh);
  }, [qc, pollId]);
  const row = query.data;
  return row ? pickResult(row.real_a, row.real_b, choice, { uncountedPick: guest && row.real_a + row.real_b >= 10, guestA: row.guest_a, guestB: row.guest_b })
    : pickResult(a, b, choice, { uncountedPick: guest });
}
