import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from 'lucide-react';

const GROUPS: { key: string; label: string }[] = [
  { key: 'personalized', label: 'Personalized Home (20+ choices)' },
  { key: 'not_personalized_20_plus', label: 'Normal Home, 20+ choices (comparison group)' },
  { key: 'under_20', label: 'Normal Home, under 20 choices' },
];
const rate = (part: number, whole: number) => (whole > 0 ? `${part} of ${whole} (${Math.round((part / whole) * 100)}%)` : '—');

/** Admin only: picks per visit and return for members whose Home was personalized against those whose Home was not. */
export default function PersonalizationComparison({ days }: { days: number }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-personalization-comparison', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_personalization_comparison', { p_days: days });
      if (error) throw error;
      return data ?? [];
    },
  });
  return (
    <div className="border-t pt-6" data-testid="personalization-comparison">
      <h3 className="text-base font-semibold">Personalized vs normal Home</h3>
      <p className="mb-4 text-sm text-muted-foreground">
        Signed-in members, counted per day they opened Home. Picks per visit = choices made that day ÷ visits that day.
        Day 2 return = came back or voted the next day; Day 7 return = came back or voted six days later (Cairo time);
        days too recent to measure are not counted yet. About 1 in 5 members with 20+ choices stays on the normal Home
        permanently, chosen at random, as the comparison group. Recording started 25 Dec 2026.
      </p>
      {isLoading && <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
      {error && <p className="text-sm text-destructive">Could not load these numbers. Please try again.</p>}
      {data && (data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing recorded in this period yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Group</th>
                <th className="py-2 pr-3 text-right font-medium">Members</th>
                <th className="py-2 pr-3 text-right font-medium">Picks per visit</th>
                <th className="py-2 pr-3 text-right font-medium">Day 2 return</th>
                <th className="py-2 text-right font-medium">Day 7 return</th>
              </tr>
            </thead>
            <tbody>
              {GROUPS.map((group) => {
                const row = data.find((r) => r.grp === group.key);
                const visits = Number(row?.visits ?? 0);
                return (
                  <tr key={group.key} className="border-b last:border-0">
                    <td className="py-2 pr-3">{group.label}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{row ? Number(row.members) : 0}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{row && visits > 0 ? (Number(row.picks) / visits).toFixed(1) : '—'}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{row ? rate(Number(row.day2_back), Number(row.day2_base)) : '—'}</td>
                    <td className="py-2 text-right tabular-nums">{row ? rate(Number(row.day7_back), Number(row.day7_base)) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
