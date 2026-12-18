import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Pencil, ListOrdered, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PollEditDialog from '../PollEditDialog';

interface Props {
  campaignId: string;
  campaignName: string;
  /** Editorial collections only link existing questions: removing one never deletes or alters the question. */
  editorial?: boolean;
}

export default function CampaignPollsEditDialog({ campaignId, campaignName, editorial = false }: Props) {
  const [open, setOpen] = useState(false);
  const [editingPoll, setEditingPoll] = useState<any | null>(null);

  const { data: polls, isLoading, refetch } = useQuery({
    queryKey: ['campaign-polls-edit', campaignId],
    enabled: open,
    queryFn: async () => {
      const { data: links } = await supabase
        .from('campaign_polls')
        .select('poll_id')
        .eq('campaign_id', campaignId);
      const ids = (links || []).map((l: any) => l.poll_id);
      if (!ids.length) return [];
      const { data } = await supabase
        .from('polls')
        .select('id, question, option_a, option_b, image_a_url, image_b_url, category, intent_tag, starts_at, ends_at, is_active, target_gender, target_age_range, target_country, target_countries, expiry_type, batch_slot, is_hot_take')
        .in('id', ids)
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost" title="Edit polls in this campaign">
            <ListOrdered className="w-4 h-4" />
          </Button>
        </DialogTrigger>
        <DialogContent className="left-4 right-4 top-4 max-h-[calc(100dvh-2rem)] w-auto max-w-none translate-x-0 translate-y-0 overflow-y-auto p-4 sm:left-[50%] sm:right-auto sm:top-[50%] sm:w-[calc(100vw-2rem)] sm:max-w-lg sm:translate-x-[-50%] sm:translate-y-[-50%] sm:p-6">
          <DialogHeader className="pr-6 text-left">
            <DialogTitle className="break-words leading-snug">Edit polls in “{campaignName}”</DialogTitle>
            <DialogDescription>
              {polls?.length || 0} poll{(polls?.length || 0) === 1 ? '' : 's'} linked to this campaign.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : !polls || polls.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No polls linked yet.</p>
          ) : (
            <div className="space-y-2 min-w-0">
              {polls.map((p: any) => (
                <div
                  key={p.id}
                  className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/30 p-2"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{p.question}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {p.option_a} vs {p.option_b}
                      {p.is_active === false && ' · Paused'}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1"
                    onClick={() => setEditingPoll(p)}
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    title={editorial ? 'Remove from collection' : 'Delete poll'}
                    onClick={async () => {
                      if (editorial) {
                        if (!confirm(`Remove "${p.question}" from this collection? The question, its votes and results stay exactly as they are.`)) return;
                        const { error: unlinkErr } = await supabase.from('campaign_polls').delete().eq('campaign_id', campaignId).eq('poll_id', p.id);
                        if (unlinkErr) return toast.error(unlinkErr.message);
                        toast.success('Removed from collection');
                        refetch();
                        return;
                      }
                      const alsoDelete = confirm(
                        `Delete poll "${p.question}"?\n\nOK = delete poll completely.\nCancel = just remove it from this campaign (keep poll).`
                      );
                      const { error: linkErr } = await supabase
                        .from('campaign_polls')
                        .delete()
                        .eq('campaign_id', campaignId)
                        .eq('poll_id', p.id);
                      if (linkErr) return toast.error(linkErr.message);
                      if (alsoDelete) {
                        const { error: pErr } = await supabase.from('polls').delete().eq('id', p.id);
                        if (pErr) return toast.error(`Unlinked, but failed to delete poll: ${pErr.message}`);
                        toast.success('Poll deleted');
                      } else {
                        await supabase.from('polls').update({ campaign_id: null }).eq('id', p.id);
                        toast.success('Poll removed from campaign');
                      }
                      refetch();
                    }}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PollEditDialog
        poll={editingPoll}
        open={!!editingPoll}
        onOpenChange={(o) => {
          if (!o) {
            setEditingPoll(null);
            refetch();
          }
        }}
      />
    </>
  );
}
