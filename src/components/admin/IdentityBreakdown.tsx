import { useQuery } from '@tanstack/react-query';
import { Loader2, Fingerprint } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { identityName } from '@/lib/tasteIdentity';

type Row = { group_type: string; group_key: string; members: number; votes_a: number; votes_b: number };

function Table({ title, rows, optionA, optionB, label }: { title: string; rows: Row[]; optionA: string; optionB: string; label: (key: string) => string }) {
  if (rows.length === 0) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-muted-foreground">{title}</p>
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-1.5 pr-2 font-medium">Group</th>
            <th className="py-1.5 pr-2 text-right font-medium">Members</th>
            <th className="py-1.5 pr-2 text-right font-medium">{optionA}</th>
            <th className="py-1.5 text-right font-medium">{optionB}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const total = Number(row.votes_a) + Number(row.votes_b);
            const a = total > 0 ? Math.round((Number(row.votes_a) / total) * 100) : 0;
            return (
              <tr key={row.group_key} className="border-b last:border-0">
                <td className="py-1.5 pr-2">{label(row.group_key)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{row.members}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{a}%</td>
                <td className="py-1.5 text-right tabular-nums">{100 - a}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Admin only: one question's result by taste identity and by leaning. The server returns groups of 10+ members only. */
export default function IdentityBreakdown({ pollId, optionA, optionB }: { pollId: string; optionA: string; optionB: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-identity-results', pollId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_identity_results', { p_poll_id: pollId });
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });
  const identities = (data ?? []).filter(row => row.group_type === 'identity');
  const leanings = (data ?? []).filter(row => row.group_type === 'leaning');
  return (
    <div className="glass rounded-xl p-4 space-y-3" data-testid="identity-breakdown">
      <div className="flex items-center gap-2">
        <Fingerprint className="h-4 w-4 text-primary" />
        <h4 className="font-semibold text-sm">Results by taste identity</h4>
      </div>
      <p className="text-xs text-muted-foreground">
        Members who answered this question, grouped by their taste identity (20+ choices) and by each leaning.
        Only groups of 10 or more members are shown, so no one can be identified.
      </p>
      {isLoading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}
      {error && <p className="text-xs text-destructive">Could not load this breakdown. Please try again.</p>}
      {data && identities.length === 0 && leanings.length === 0 && (
        <p className="text-xs text-muted-foreground">No group has 10 members on this question yet.</p>
      )}
      <Table title="By identity" rows={identities} optionA={optionA} optionB={optionB} label={key => identityName(key, 'en')} />
      <Table title="By leaning" rows={leanings} optionA={optionA} optionB={optionB} label={key => key} />
    </div>
  );
}
