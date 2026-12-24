import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

const PERIODS: { value: string; label: string; days: number | null }[] = [
  { value: '7', label: '7 days', days: 7 },
  { value: '30', label: '30 days', days: 30 },
  { value: '90', label: '90 days', days: 90 },
  { value: 'all', label: 'All time', days: null },
];
const KINDS: { key: string; label: string }[] = [
  { key: 'full_video', label: 'Video (full card)' },
  { key: 'option_video', label: 'Video (per option)' },
  { key: 'photo', label: 'Photo' },
];

/** Admin comparison of picks on video questions and photo questions, from genuine picks only. */
export default function MediaPickStats() {
  const [params, setParams] = useSearchParams();
  const period = PERIODS.find(p => p.value === params.get('media_days')) ?? PERIODS[1];
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-media-picks', period.value],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_media_pick_stats', { p_days: period.days });
      if (error) throw error;
      return (data ?? []).map(r => ({ media: r.media, questions: Number(r.questions), picks: Number(r.picks), reachedTen: Number(r.reached_ten) }));
    },
  });
  return (
    <Card data-testid="media-pick-stats">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Video vs photo questions</CardTitle>
            <CardDescription>
              Questions released in the chosen period, and all the picks they have received since. Starter votes are not counted.
              Video questions also carry a "Video" label in the Monitor tab.
            </CardDescription>
          </div>
          <div className="flex gap-1">
            {PERIODS.map(p => (
              <Button key={p.value} size="sm" variant={p.value === period.value ? 'default' : 'outline'}
                onClick={() => setParams(prev => { const next = new URLSearchParams(prev); next.set('media_days', p.value); return next; })}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}
        {error && <p className="text-sm text-destructive">Could not load these numbers. Please try again.</p>}
        {data && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 text-right font-medium">Questions</th>
                  <th className="py-2 pr-3 text-right font-medium">Picks</th>
                  <th className="py-2 pr-3 text-right font-medium">Picks per question</th>
                  <th className="py-2 text-right font-medium">Reached 10 picks</th>
                </tr>
              </thead>
              <tbody>
                {KINDS.map(kind => {
                  const row = data.find(r => r.media === kind.key) ?? { questions: 0, picks: 0, reachedTen: 0 };
                  return (
                    <tr key={kind.key} className="border-b last:border-0">
                      <td className="py-2 pr-3">{kind.label}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.questions}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.picks}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.questions > 0 ? (row.picks / row.questions).toFixed(1) : '—'}</td>
                      <td className="py-2 text-right tabular-nums">{row.questions > 0 ? `${row.reachedTen} (${Math.round((row.reachedTen / row.questions) * 100)}%)` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
