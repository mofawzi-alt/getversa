import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  campaignId: string;
}

export default function CampaignEditDialog({ campaignId }: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    brand_name: '',
    brand_logo_url: '',
    description: '',
    release_at: '',
    expires_at: '',
    target_vote_count: '' as string,
    is_editorial: false,
    name_ar: '',
    description_ar: '',
  });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    supabase
      .from('poll_campaigns')
      .select('name, brand_name, brand_logo_url, description, release_at, expires_at, target_vote_count, is_editorial, name_ar, description_ar')
      .eq('id', campaignId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) toast.error(error.message);
        if (data) {
          setForm({
            name: data.name || '',
            brand_name: data.brand_name || '',
            brand_logo_url: data.brand_logo_url || '',
            description: data.description || '',
            release_at: data.release_at ? toLocal(data.release_at) : '',
            expires_at: data.expires_at ? toLocal(data.expires_at) : '',
            target_vote_count: data.target_vote_count != null ? String(data.target_vote_count) : '',
            is_editorial: data.is_editorial === true,
            name_ar: data.name_ar || '',
            description_ar: data.description_ar || '',
          });
        }
        setLoading(false);
      });
  }, [open, campaignId]);

  const save = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    setSaving(true);
    const payload: any = {
      name: form.name.trim(),
      brand_name: form.brand_name.trim() || null,
      brand_logo_url: form.brand_logo_url.trim() || null,
      description: form.description.trim() || null,
      release_at: form.release_at ? new Date(form.release_at).toISOString() : null,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      target_vote_count: form.target_vote_count ? Number(form.target_vote_count) : null,
      is_editorial: form.is_editorial,
      name_ar: form.name_ar.trim() || null,
      description_ar: form.description_ar.trim() || null,
    };
    // An editorial collection is VERSA-owned: it never carries a brand name.
    if (form.is_editorial) payload.brand_name = null;
    const { error } = await supabase.from('poll_campaigns').update(payload).eq('id', campaignId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success('Campaign updated');
    setOpen(false);
    queryClient.invalidateQueries({ queryKey: ['admin-brand-campaigns'] });
    queryClient.invalidateQueries({ queryKey: ['active-brand-campaign'] });
    queryClient.invalidateQueries({ queryKey: ['active-brand-campaigns'] });
  };

  const uploadArtwork = async (file: File) => {
    if (!file.type.startsWith('image/')) return toast.error('Please choose an image file');
    setUploading(true);
    const path = `collections/${campaignId}-${Date.now()}.${(file.name.split('.').pop() || 'png').toLowerCase()}`;
    const { error } = await supabase.storage.from('poll-images').upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) return toast.error(error.message);
    setForm((f) => ({ ...f, brand_logo_url: supabase.storage.from('poll-images').getPublicUrl(path).data.publicUrl }));
    toast.success('Artwork uploaded. Save to apply.');
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" title="Edit campaign">
          <Pencil className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md flex-col overflow-hidden rounded-lg [&_input]:min-w-0 [&_textarea]:text-base sm:[&_textarea]:text-sm">
        <DialogHeader>
          <DialogTitle>Edit Campaign</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
        ) : (
          <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain">
            <div>
              <Label className="text-xs">{form.is_editorial ? 'Title (English)' : 'Name'}</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <label className="flex items-start gap-2 rounded-lg border p-2 text-xs">
              <input type="checkbox" className="mt-0.5" checked={form.is_editorial} onChange={(e) => setForm({ ...form, is_editorial: e.target.checked })} />
              <span><strong>VERSA editorial collection</strong> — no brand, sponsor or client. Shown with neutral wording, stays on Home for its whole active period, and uses linked existing questions.</span>
            </label>
            {form.is_editorial ? (
              <div>
                <Label className="text-xs">Arabic title (optional — leave empty to show the main title in both languages)</Label>
                <Input dir="rtl" value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} placeholder="" />
              </div>
            ) : (
              <div>
                <Label className="text-xs">Brand name</Label>
                <Input value={form.brand_name} onChange={(e) => setForm({ ...form, brand_name: e.target.value })} />
              </div>
            )}
            <div>
              <Label className="text-xs">{form.is_editorial ? 'Artwork URL (square image, optional)' : 'Brand logo URL'}</Label>
              <div className="flex gap-2">
                <Input className="flex-1" value={form.brand_logo_url} onChange={(e) => setForm({ ...form, brand_logo_url: e.target.value })} placeholder="https://…" />
                <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => document.getElementById(`artwork-${campaignId}`)?.click()}>
                  {uploading ? 'Uploading…' : 'Upload'}
                </Button>
                <input id={`artwork-${campaignId}`} type="file" accept="image/png,image/webp,image/jpeg" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadArtwork(f); e.target.value = ''; }} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            {form.is_editorial && (
              <div>
                <Label className="text-xs">Arabic description</Label>
                <Textarea dir="rtl" rows={2} value={form.description_ar} onChange={(e) => setForm({ ...form, description_ar: e.target.value })} />
              </div>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0">
                <Label className="text-xs">Release at</Label>
                <Input type="datetime-local" value={form.release_at} onChange={(e) => setForm({ ...form, release_at: e.target.value })} />
              </div>
              <div className="min-w-0">
                <Label className="text-xs">Expires at</Label>
                <Input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Target vote count</Label>
              <Input type="number" min={0} value={form.target_vote_count} onChange={(e) => setForm({ ...form, target_vote_count: e.target.value })} />
            </div>
          </div>
        )}
        <DialogFooter className="shrink-0">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving || loading}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function toLocal(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
