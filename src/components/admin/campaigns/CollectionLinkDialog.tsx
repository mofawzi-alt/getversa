import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Link2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface Props { campaignId: string; campaignName: string }

/**
 * Links existing questions to an editorial collection. Only a link row is created:
 * the question keeps its ID, votes, category, dates and audience rules.
 */
export default function CollectionLinkDialog({ campaignId, campaignName }: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const { data: linked = [], refetch: refetchLinked } = useQuery({
    queryKey: ['collection-linked-ids', campaignId],
    enabled: open,
    queryFn: async () => {
      const ids: string[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('campaign_polls').select('poll_id').eq('campaign_id', campaignId).order('poll_id').range(from, from + 999);
        if (error) throw error;
        ids.push(...(data || []).map((r) => r.poll_id));
        if (!data || data.length < 1000) break;
      }
      return ids;
    },
  });

  const term = search.trim();
  const { data: results = [], isFetching } = useQuery({
    queryKey: ['collection-link-search', term],
    enabled: open,
    queryFn: async () => {
      let request = supabase.from('polls')
        .select('id, question, option_a, option_b, category, is_active, starts_at, created_at')
        .order('created_at', { ascending: false }).order('id').limit(60);
      if (term) request = request.ilike('question', `%${term.replace(/[%_]/g, '')}%`);
      const { data, error } = await request;
      if (error) throw error;
      return data || [];
    },
  });

  const count = Object.keys(picked).length;
  const link = async () => {
    if (!count) return;
    setSaving(true);
    // entity_name is required by the existing table; editorial reports never use it.
    const rows = Object.entries(picked).map(([poll_id, entity_name]) => ({ campaign_id: campaignId, poll_id, entity_name }));
    const { error } = await supabase.from('campaign_polls').upsert(rows, { onConflict: 'campaign_id,poll_id', ignoreDuplicates: true });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`${count} question${count === 1 ? '' : 's'} linked`);
    setPicked({});
    refetchLinked();
    for (const key of ['campaign-polls-edit', 'active-brand-campaigns', 'collection-report']) queryClient.invalidateQueries({ queryKey: [key] });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" title="Link existing questions"><Link2 className="w-4 h-4" /></Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-left">Link questions to “{campaignName}”</DialogTitle>
          <DialogDescription className="text-left">
            {linked.length} linked. Questions stay in their own category and keep their votes, results and release dates.
            Only published, unexpired questions show to members.
          </DialogDescription>
        </DialogHeader>
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions… (newest first)" />
        <div className="space-y-1.5">
          {isFetching && <div className="flex justify-center py-3"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>}
          {results.map((p) => {
            const already = linked.includes(p.id);
            return (
              <label key={p.id} className={`flex items-start gap-2 rounded-lg border p-2 text-sm ${already ? 'opacity-50' : 'cursor-pointer'}`}>
                <input type="checkbox" className="mt-1" disabled={already} checked={already || p.id in picked}
                  onChange={(e) => setPicked((current) => {
                    const next = { ...current };
                    if (e.target.checked) next[p.id] = p.option_a; else delete next[p.id];
                    return next;
                  })} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug">{p.question}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {p.category || 'Uncategorised'} · {p.option_a} vs {p.option_b}{p.is_active === false ? ' · Paused' : ''}{already ? ' · Already linked' : ''}
                  </span>
                </span>
              </label>
            );
          })}
          {!isFetching && results.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No questions match.</p>}
        </div>
        <Button onClick={link} disabled={!count || saving} className="w-full">
          {saving ? 'Linking…' : `Link ${count || ''} selected question${count === 1 ? '' : 's'}`}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
