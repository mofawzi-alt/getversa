import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ImageIcon, Loader2, RefreshCcw, Wrench } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useT } from '@/hooks/useT';

type QualityRow = Tables<'poll_media_quality'>;
type PollSummary = Pick<Tables<'polls'>, 'id' | 'question' | 'option_a' | 'option_b' | 'image_a_url' | 'image_b_url' | 'is_active'>;
type QualityEntry = QualityRow & { poll?: PollSummary };
type Issue = { code?: string; side?: string; reason?: string; severity?: string; probability?: number };
type Media = { a?: string | null; b?: string | null };

const statuses = ['all', 'flagged', 'borderline', 'held', 'fixed', 'passed', 'pending'] as const;
const statusStyle: Record<string, string> = {
  flagged: 'bg-red-100 text-red-700 border-red-200',
  held: 'bg-red-100 text-red-700 border-red-200',
  borderline: 'bg-amber-100 text-amber-800 border-amber-200',
  fixed: 'bg-green-100 text-green-700 border-green-200',
  passed: 'bg-green-100 text-green-700 border-green-200',
  pending: 'bg-muted text-muted-foreground',
};
const mediaOf = (value: unknown): Media => value && typeof value === 'object' ? value as Media : {};
const issuesOf = (value: unknown): Issue[] => Array.isArray(value) ? value as Issue[] : [];

export default function MediaQualityPanel() {
  const { t } = useT();
  const [filter, setFilter] = useState<(typeof statuses)[number]>('all');
  const queryClient = useQueryClient();
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['media-quality', filter],
    queryFn: async (): Promise<QualityEntry[]> => {
      let query = supabase.from('poll_media_quality').select('*').order('updated_at', { ascending: false }).limit(200);
      if (filter !== 'all') query = query.eq('status', filter);
      const { data: rows, error } = await query;
      if (error) throw error;
      const ids = (rows || []).map(row => row.poll_id);
      if (!ids.length) return [];
      const { data: polls, error: pollError } = await supabase.from('polls').select('id,question,option_a,option_b,image_a_url,image_b_url,is_active').in('id', ids);
      if (pollError) throw pollError;
      const byId = new Map((polls || []).map(poll => [poll.id, poll]));
      return (rows || []).map(row => ({ ...row, poll: byId.get(row.poll_id) }));
    },
  });
  const { data: weekly } = useQuery({
    queryKey: ['media-quality-weekly'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_media_quality_weekly');
      if (error) throw error;
      return data?.[0] || null;
    },
  });
  const { data: gate } = useQuery({
    queryKey: ['media-quality-gate'],
    queryFn: async () => {
      const { data, error } = await supabase.from('media_quality_settings').select('enabled').eq('id', true).maybeSingle();
      if (error) throw error;
      return data?.enabled ?? false;
    },
  });
  const review = useMutation({
    mutationFn: async ({ pollId, action }: { pollId: string; action: 'check' | 'repair' }) => {
      const { data, error } = await supabase.functions.invoke('review-poll-media', { body: { poll_id: pollId, action, source: 'admin' } });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['media-quality'] });
      queryClient.invalidateQueries({ queryKey: ['media-quality-weekly'] });
    },
  });

  const reasons = Array.isArray(weekly?.reasons) ? weekly.reasons as { reason: string; count: number }[] : [];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t('Photo & video quality')}</h2>
        <p className="text-sm text-muted-foreground">{t('AI checks each option against its own wording, then checks the pair for fairness and safety.')}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t('Automatic hold for new or changed media:')} <strong>{gate ? t('on') : t('off until owner approval')}</strong>.</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Card><CardContent className="p-3 text-center"><p className="text-2xl font-bold">{weekly?.checked ?? 0}</p><p className="text-[11px] text-muted-foreground">{t('Checked this week')}</p></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><p className="text-2xl font-bold text-red-600">{weekly?.flagged ?? 0}</p><p className="text-[11px] text-muted-foreground">{t('Flagged this week')}</p></CardContent></Card>
        <Card><CardContent className="p-3 text-center"><p className="text-2xl font-bold text-green-600">{weekly?.fixed ?? 0}</p><p className="text-[11px] text-muted-foreground">{t('Fixed this week')}</p></CardContent></Card>
      </div>

      {reasons.length > 0 && <Card><CardHeader className="p-3 pb-1"><CardTitle className="text-sm">{t('Top reasons this week')}</CardTitle></CardHeader><CardContent className="p-3 pt-0"><ul className="space-y-1 text-xs">{reasons.map(reason => <li key={reason.reason} className="flex justify-between gap-3"><span>{reason.reason}</span><strong>{reason.count}</strong></li>)}</ul></CardContent></Card>}

      <div className="flex items-center gap-2">
        <Select value={filter} onValueChange={value => setFilter(value as (typeof statuses)[number])}>
          <SelectTrigger className="w-[170px] h-9 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>{statuses.map(status => <SelectItem key={status} value={status}>{status === 'all' ? t('All reviewed') : t(status)}</SelectItem>)}</SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">{entries.length}{entries.length === 200 ? '+' : ''} {t('shown')}</span>
      </div>

      {isLoading ? <div className="flex justify-center py-10"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div> : entries.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{t('No quality reviews in this view yet.')}</CardContent></Card>
      ) : <div className="space-y-3">{entries.map(entry => {
        const before = mediaOf(entry.before_media);
        const after = mediaOf(entry.after_media);
        const issues = issuesOf(entry.issues);
        const afterIssues = issuesOf(entry.after_issues);
        const busy = review.isPending && review.variables?.pollId === entry.poll_id;
        return <Card key={entry.poll_id} data-testid={`media-quality-${entry.poll_id}`}>
          <CardContent className="p-3 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-sm leading-snug">{entry.poll?.question || entry.poll_id}</p>
                <p className="text-xs text-muted-foreground">{entry.poll?.option_a} vs {entry.poll?.option_b}</p>
              </div>
              <Badge variant="outline" className={statusStyle[entry.status] || ''}>{t(entry.status)}</Badge>
            </div>
            <div className="flex gap-3 overflow-x-auto">
              {(['a', 'b'] as const).map(side => <div key={side} className="flex gap-2">
                <MediaThumb url={before[side]} label={`${t('Before')} ${side.toUpperCase()}`} />
                {after[side] && after[side] !== before[side] && <MediaThumb url={after[side]} label={`${t('After')} ${side.toUpperCase()}`} />}
              </div>)}
            </div>
            {issues.length > 0 && <ul className="space-y-1 text-xs">{issues.map((issue, index) => <li key={`${issue.code}-${index}`} className="flex gap-1.5"><AlertTriangle className={`mt-0.5 h-3.5 w-3.5 flex-none ${issue.severity === 'fail' ? 'text-red-600' : 'text-amber-600'}`} /><span><strong>{issue.side === 'pair' ? t('Pair') : `${t('Option')} ${issue.side}`}:</strong> {issue.reason}</span></li>)}</ul>}
            {afterIssues.length > 0 && <p className="text-xs text-amber-700">{t('After repair:')} {afterIssues.map(issue => issue.reason).join(' · ')}</p>}
            {entry.last_error && <p className="text-xs text-red-600">{entry.last_error}</p>}
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => review.mutate({ pollId: entry.poll_id, action: 'check' })}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCcw className="h-3.5 w-3.5" />}{t('Re-check')}</Button>
              {(entry.status === 'flagged' || entry.status === 'held') && <Button size="sm" className="h-8 text-xs" disabled={busy} onClick={() => review.mutate({ pollId: entry.poll_id, action: 'repair' })}><Wrench className="h-3.5 w-3.5" />{t('Fix photos')}</Button>}
              {entry.status === 'passed' && <span className="inline-flex items-center gap-1 text-xs text-green-700"><Check className="h-3.5 w-3.5" />{t('No changes needed')}</span>}
            </div>
          </CardContent>
        </Card>;
      })}</div>}
    </div>
  );
}

function MediaThumb({ url, label }: { url?: string | null; label: string }) {
  return <div className="w-20 flex-none">
    <div className="h-24 w-20 overflow-hidden rounded-md bg-muted flex items-center justify-center">
      {url ? <img src={url} alt={label} className="h-full w-full object-cover" loading="lazy" /> : <ImageIcon className="h-5 w-5 text-muted-foreground" />}
    </div>
    <p className="mt-1 text-[10px] text-muted-foreground">{label}</p>
  </div>;
}
