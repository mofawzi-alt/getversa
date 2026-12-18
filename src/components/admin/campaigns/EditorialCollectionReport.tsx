import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { BarChart3, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export interface CollectionQuestionRow {
  poll_id: string; question: string; question_ar: string | null; option_a: string; option_b: string; category: string | null;
  released_at: string | null; is_active: boolean; votes_a: number; votes_b: number; total_votes: number; percent_a: number; percent_b: number;
}
export interface CollectionDemoRow { poll_id: string | null; segment_type: string; segment_value: string; votes_a: number; votes_b: number; voters: number }

const SEGMENTS: { key: string; label: string }[] = [
  { key: 'gender', label: 'Gender' }, { key: 'age', label: 'Age group' }, { key: 'city', label: 'City' }, { key: 'country', label: 'Country' },
];
const cell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

/** Date inputs are whole days in the admin's local time; the end day is included. */
export function collectionRange(from: string, to: string): { p_from: string | null; p_to: string | null } {
  const start = from ? new Date(`${from}T00:00:00`) : null;
  const end = to ? new Date(`${to}T00:00:00`) : null;
  if (end) end.setDate(end.getDate() + 1);
  return { p_from: start ? start.toISOString() : null, p_to: end ? end.toISOString() : null };
}

/** Neutral editorial CSV: per-question results, then demographic breakdowns. No wins/losses. */
export function buildCollectionCsv(name: string, from: string, to: string, questions: CollectionQuestionRow[], demos: CollectionDemoRow[]): string {
  const byId = new Map(questions.map(q => [q.poll_id, q]));
  const lines = [
    `Collection report: ${cell(name)}`,
    `Period: ${from || 'start'} to ${to || 'now'}`,
    `Generated: ${new Date().toISOString()}`,
    'Basis: real recorded votes from self-selected VERSA participants. Not representative of the Egyptian population and not TV viewership ratings.',
    '',
    'QUESTION RESULTS',
    'Question,Category,Released,Option A,Votes A,Share A %,Option B,Votes B,Share B %,Total votes',
    ...questions.map(q => [cell(q.question), cell(q.category), cell(q.released_at?.slice(0, 16).replace('T', ' ')), cell(q.option_a), q.votes_a, q.percent_a, cell(q.option_b), q.votes_b, q.percent_b, q.total_votes].join(',')),
    '',
    'AUDIENCE (distinct participants across the collection)',
    'Group,Value,Participants',
    ...demos.filter(d => !d.poll_id).map(d => [cell(d.segment_type), cell(d.segment_value), d.voters].join(',')),
    '',
    'BREAKDOWN BY QUESTION',
    'Question,Group,Value,Option A,Votes A,Option B,Votes B,Participants',
    ...demos.filter(d => d.poll_id && byId.has(d.poll_id)).map(d => {
      const q = byId.get(d.poll_id!)!;
      return [cell(q.question), cell(d.segment_type), cell(d.segment_value), cell(q.option_a), d.votes_a, cell(q.option_b), d.votes_b, d.voters].join(',');
    }),
  ];
  return lines.join('\n');
}

function CollectionReport({ campaignId, campaignName }: { campaignId: string; campaignName: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [openPoll, setOpenPoll] = useState<string | null>(null);
  const range = useMemo(() => collectionRange(from, to), [from, to]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['collection-report', campaignId, range.p_from, range.p_to],
    queryFn: async () => {
      const [questions, demos] = await Promise.all([
        supabase.rpc('get_collection_question_results', { p_campaign_id: campaignId, ...range } as any),
        supabase.rpc('get_collection_demographics', { p_campaign_id: campaignId, ...range } as any),
      ]);
      if (questions.error) throw questions.error;
      if (demos.error) throw demos.error;
      const num = (v: unknown) => Number(v) || 0;
      return {
        questions: ((questions.data || []) as any[]).map(q => ({ ...q, votes_a: num(q.votes_a), votes_b: num(q.votes_b), total_votes: num(q.total_votes) })) as CollectionQuestionRow[],
        demos: ((demos.data || []) as any[]).map(d => ({ ...d, votes_a: num(d.votes_a), votes_b: num(d.votes_b), voters: num(d.voters) })) as CollectionDemoRow[],
      };
    },
  });
  const questions = data?.questions || [];
  const demos = data?.demos || [];
  const totalVotes = questions.reduce((sum, q) => sum + q.total_votes, 0);
  const participants = Math.max(0, ...SEGMENTS.map(s => demos.filter(d => !d.poll_id && d.segment_type === s.key).reduce((sum, d) => sum + d.voters, 0)));

  const exportCsv = () => {
    const blob = new Blob(['\uFEFF' + buildCollectionCsv(campaignName, from, to, questions, demos)], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `collection-report-${campaignName.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    toast.success('Report exported');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div><Label htmlFor="col-from" className="text-xs">From</Label><Input id="col-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-[150px]" /></div>
        <div><Label htmlFor="col-to" className="text-xs">To (inclusive)</Label><Input id="col-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-[150px]" /></div>
        {(from || to) && <Button variant="ghost" size="sm" onClick={() => { setFrom(''); setTo(''); }}>All dates</Button>}
        <Button variant="outline" size="sm" className="ml-auto gap-1.5" onClick={exportCsv} disabled={!questions.length}><Download className="h-3.5 w-3.5" />CSV</Button>
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Real recorded votes only; starter votes are never counted. Each linked question and each vote is counted once.
        Participants are self-selected VERSA members: do not present these figures as representative of the Egyptian population or as TV viewership ratings.
      </p>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <p role="alert" className="py-8 text-center text-sm text-destructive">{(error as Error).message}</p>
      ) : questions.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No questions linked to this collection yet.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[['Questions', questions.length], ['Votes in period', totalVotes], ['Participants', participants]].map(([label, value]) => (
              <div key={label} className="rounded-lg border p-2"><div className="text-lg font-bold">{Number(value).toLocaleString()}</div><div className="text-[11px] text-muted-foreground">{label}</div></div>
            ))}
          </div>

          <div>
            <h4 className="mb-2 text-sm font-semibold">Audience across the collection</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              {SEGMENTS.map(segment => {
                const rows = demos.filter(d => !d.poll_id && d.segment_type === segment.key).slice(0, 8);
                return (
                  <div key={segment.key} className="rounded-lg border p-2">
                    <div className="mb-1 text-xs font-semibold text-muted-foreground">{segment.label}</div>
                    {rows.length === 0 ? <p className="text-xs text-muted-foreground">No data</p> : rows.map(r => (
                      <div key={r.segment_value} className="flex justify-between text-xs"><span className="truncate">{r.segment_value}</span><span className="font-mono">{r.voters.toLocaleString()}</span></div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h4 className="mb-2 text-sm font-semibold">Question results (newest first)</h4>
            <div className="space-y-2">
              {questions.map(q => {
                const expanded = openPoll === q.poll_id;
                return (
                  <div key={q.poll_id} className="rounded-lg border p-2.5">
                    <button type="button" className="w-full text-left" onClick={() => setOpenPoll(expanded ? null : q.poll_id)} aria-expanded={expanded}>
                      <div className="text-sm font-semibold leading-snug">{q.question}</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {q.category || 'Uncategorised'} · released {q.released_at ? new Date(q.released_at).toLocaleString() : '—'}{q.is_active ? '' : ' · paused'} · {q.total_votes.toLocaleString()} votes
                      </div>
                      {q.total_votes > 0 ? (
                        <div className="mt-2 space-y-1 text-xs">
                          {([['A', q.option_a, q.votes_a, q.percent_a], ['B', q.option_b, q.votes_b, q.percent_b]] as const).map(([side, option, votes, percent]) => (
                            <div key={side}>
                              <div className="flex justify-between gap-2"><span className="truncate">{option}</span><span className="font-mono">{percent}% · {votes.toLocaleString()}</span></div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${percent}%` }} /></div>
                            </div>
                          ))}
                        </div>
                      ) : <p className="mt-1 text-xs text-muted-foreground">No votes in this period.</p>}
                    </button>
                    {expanded && (
                      <div className="mt-3 grid gap-2 border-t pt-2 sm:grid-cols-2">
                        {SEGMENTS.map(segment => {
                          const rows = demos.filter(d => d.poll_id === q.poll_id && d.segment_type === segment.key).slice(0, 8);
                          return (
                            <div key={segment.key}>
                              <div className="mb-1 text-[11px] font-semibold text-muted-foreground">{segment.label} · A / B</div>
                              {rows.length === 0 ? <p className="text-xs text-muted-foreground">No data</p> : rows.map(r => (
                                <div key={r.segment_value} className="flex justify-between text-xs"><span className="truncate">{r.segment_value}</span><span className="font-mono">{r.votes_a} / {r.votes_b}</span></div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function EditorialCollectionReportDialog({ campaignId, campaignName }: { campaignId: string; campaignName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5"><BarChart3 className="w-4 h-4" /><span className="hidden sm:inline">Report</span></Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto p-4 sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-left">{campaignName}</DialogTitle>
          <DialogDescription className="text-left">Editorial collection report</DialogDescription>
        </DialogHeader>
        {open && <CollectionReport campaignId={campaignId} campaignName={campaignName} />}
      </DialogContent>
    </Dialog>
  );
}
