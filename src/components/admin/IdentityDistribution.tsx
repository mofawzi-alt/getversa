import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { identityName } from '@/lib/tasteIdentity';

type Row = { week_end: string; identity_key: string; members: number; total_members: number };
const label = (key: string) => (key === 'Other' ? 'Other (groups under 10 members)' : key === 'None' ? 'No clear leaning' : identityName(key, 'en'));

/** Admin only: how Egypt's members with a full identity are spread across identities, week by week. */
export default function IdentityDistribution() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-identity-distribution'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_identity_distribution', { p_weeks: 8 });
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });
  const weeks = [...new Set((data ?? []).map(row => row.week_end))].sort().reverse();
  const keys = [...new Set((data ?? []).map(row => row.identity_key))].sort((a, b) => (a === 'Other' ? 1 : b === 'Other' ? -1 : 0));
  const cell = (week: string, key: string) => (data ?? []).find(row => row.week_end === week && row.identity_key === key);

  return (
    <div className="border-t pt-6" data-testid="identity-distribution">
      <h3 className="text-base font-semibold">Egypt's taste identities over time</h3>
      <p className="mb-4 text-sm text-muted-foreground">
        Members in Egypt with 20+ choices, by their identity at the end of each week (Cairo time), calculated from their full
        vote history with today's question tags. Identities with fewer than 10 members are merged into "Other".
      </p>
      {isLoading && <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
      {error && <p className="text-sm text-destructive">Could not load these numbers. Please try again.</p>}
      {data && (weeks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No member has a full identity yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Identity</th>
                {weeks.map(week => <th key={week} className="py-2 pr-3 text-right font-medium whitespace-nowrap">{week}</th>)}
              </tr>
            </thead>
            <tbody>
              {keys.map(key => (
                <tr key={key} className="border-b">
                  <td className="py-2 pr-3">{label(key)}</td>
                  {weeks.map(week => {
                    const row = cell(week, key);
                    return (
                      <td key={week} className="py-2 pr-3 text-right tabular-nums">
                        {row ? `${row.members} (${Math.round((row.members / Math.max(1, row.total_members)) * 100)}%)` : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td className="py-2 pr-3 font-medium">Members with a full identity</td>
                {weeks.map(week => <td key={week} className="py-2 pr-3 text-right font-medium tabular-nums">{cell(week, keys.find(key => cell(week, key)) ?? '')?.total_members ?? 0}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
