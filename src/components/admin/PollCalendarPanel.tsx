import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  Upload, Download, Sparkles, Check, Trash2, Pencil, Calendar as CalIcon, Camera, Bell,
  Loader2, ChevronLeft, ChevronRight, Image as ImageIcon, AlertTriangle,
} from 'lucide-react';
import { downloadCsvTemplate, parseCalendarCsv, resolveCollection, type CollectionOption } from '@/lib/calendarCsv';

type Status = 'draft' | 'image_pending' | 'approved' | 'published' | 'skipped';

interface CalendarRow {
  id: string;
  release_date: string;
  release_time: string | null;
  notify_on_release: boolean;
  skip_bulk_ai: boolean;
  collection_id: string | null;
  category: string | null;
  question: string;
  option_a: string;
  option_b: string;
  question_ar: string | null;
  option_a_ar: string | null;
  option_b_ar: string | null;
  subtitle_ar: string | null;
  image_a_url: string | null;
  image_b_url: string | null;
  ai_image_a_preview: string | null;
  ai_image_b_preview: string | null;
  why_viral: string | null;
  source: string | null;
  target_country: string | null;
  target_age_range: string | null;
  target_gender: string | null;
  status: Status;
  published_poll_id: string | null;
  notes: string | null;
}

const STATUS_STYLES: Record<Status, string> = {
  draft: 'bg-muted text-muted-foreground',
  image_pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
  approved: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  published: 'bg-primary/15 text-primary',
  skipped: 'bg-destructive/15 text-destructive',
};

function fmtMonthLabel(d: Date) {
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function endOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth() + 1, 0); }
function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function normalizeCalendarRow(row: CalendarRow): CalendarRow {
  if (
    row.status === 'image_pending' &&
    row.image_a_url &&
    row.image_b_url &&
    !row.ai_image_a_preview &&
    !row.ai_image_b_preview
  ) {
    return { ...row, status: 'draft' };
  }
  return row;
}

export default function PollCalendarPanel() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [monthCursor, setMonthCursor] = useState(() => startOfMonth(new Date()));
  const [dayFilter, setDayFilter] = useState<string>('');
  const [editingRow, setEditingRow] = useState<CalendarRow | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number; running: boolean } | null>(null);
  const bulkAbortRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const monthStart = startOfMonth(monthCursor);
  const monthEnd = endOfMonth(monthCursor);

  // Settings (release hour)
  const { data: settings } = useQuery({
    queryKey: ['daily-poll-settings'],
    queryFn: async () => {
      const { data } = await supabase.from('daily_poll_settings').select('*').maybeSingle();
      return data as any;
    },
  });

  // VERSA editorial collections a Calendar row can be assigned to (linked after publishing).
  const { data: collections = [] } = useQuery({
    queryKey: ['calendar-editorial-collections'],
    queryFn: async () => {
      const { data, error } = await supabase.from('poll_campaigns').select('id, name, name_ar').eq('is_editorial', true).order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CollectionOption[];
    },
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['poll-calendar', ymd(monthStart), ymd(monthEnd)],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('poll_calendar')
        .select('*')
        .gte('release_date', ymd(monthStart))
        .lte('release_date', ymd(monthEnd))
        .order('release_date', { ascending: true })
        .order('release_time', { ascending: true, nullsFirst: true });
      if (error) throw error;
      return ((data || []) as CalendarRow[]).map(normalizeCalendarRow);
    },
  });

  const byDate = rows.reduce<Record<string, CalendarRow[]>>((acc, r) => {
    (acc[r.release_date] ||= []).push(r);
    return acc;
  }, {});

  // CSV upload
  const importCsv = useMutation({
    mutationFn: async (file: File) => {
      const text = await file.text();
      const { rows: parsed, errors } = parseCalendarCsv(text);
      if (errors.length) throw new Error(errors.join(' • '));
      if (!parsed.length) throw new Error('No rows found');

      // Optional collection column: every named collection must be one existing editorial collection.
      const unknown = Array.from(new Set(parsed.filter((p) => resolveCollection(p.collection, collections) === undefined).map((p) => p.collection)));
      if (unknown.length) throw new Error(`Unknown editorial collection: ${unknown.join(', ')}. Create it in Campaigns first, or use its exact title.`);

      const normalize = (s: string) =>
        (s || '').trim().toLowerCase().replace(/\s+/g, ' ');

      // Overwrite mode: every date present in the file is rebuilt from the file.
      const dates = Array.from(new Set(parsed.map((p) => p.release_date)));

      // Rows already published as real polls stay untouched.
      const { data: sameDates, error: sameErr } = await supabase
        .from('poll_calendar')
        .select('id, status')
        .in('release_date', dates);
      if (sameErr) throw sameErr;

      const removableIds = (sameDates || [])
        .filter((r: any) => r.status !== 'published')
        .map((r: any) => r.id);
      let replaced = 0;
      if (removableIds.length) {
        const { error: delErr } = await supabase.from('poll_calendar').delete().in('id', removableIds);
        if (delErr) throw delErr;
        replaced = removableIds.length;
      }

      // Still avoid re-adding questions that are already live polls, and dedupe inside the file.
      const { data: existingPolls, error: pollErr } = await supabase.from('polls').select('question');
      if (pollErr) throw pollErr;
      const livePollKeys = new Set<string>((existingPolls || []).map((r: any) => normalize(r.question)));

      const batchSeen = new Set<string>();
      const inserts = parsed
        .filter((p) => {
          const key = normalize(p.question);
          if (livePollKeys.has(key) || batchSeen.has(key)) return false;
          batchSeen.add(key);
          return true;
        })
        .map(({ collection, ...p }) => ({ ...p, collection_id: resolveCollection(collection, collections) ?? null, status: 'draft', created_by: user!.id }));

      if (inserts.length) {
        const { error } = await supabase.from('poll_calendar').insert(inserts);
        if (error) throw error;
      }
      const duplicates = parsed.length - inserts.length;
      return { inserted: inserts.length, duplicates, replaced };
    },
    onSuccess: ({ inserted, duplicates, replaced }) => {
      const parts = [`Added ${inserted} polls`];
      if (replaced) parts.push(`replaced ${replaced} existing entr${replaced > 1 ? 'ies' : 'y'}`);
      if (duplicates) parts.push(`skipped ${duplicates} already live`);
      toast.success(parts.join(' • '));
      qc.invalidateQueries({ queryKey: ['poll-calendar'] });
    },
    onError: (e: any) => toast.error(e.message),
  });



  const updateRow = useMutation({
    mutationFn: async (patch: Partial<CalendarRow> & { id: string }) => {
      const { id, ...rest } = patch;
      const normalizedPatch = normalizeCalendarRow({ ...(rows.find((row) => row.id === id) || ({} as CalendarRow)), id, ...rest } as CalendarRow);
      const { id: _ignored, ...payload } = normalizedPatch;
      const { error } = await supabase.from('poll_calendar').update(payload).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['poll-calendar'] }),
    onError: (e: any) => toast.error(e.message),
  });

  const deleteRow = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('poll_calendar').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Deleted');
      qc.invalidateQueries({ queryKey: ['poll-calendar'] });
    },
  });

  const generateImage = async (row: CalendarRow, option: 'A' | 'B' | 'both') => {
    setGeneratingId(row.id);
    try {
      const { error } = await supabase.functions.invoke('generate-calendar-image', {
        body: { calendar_id: row.id, option },
      });
      if (error) throw error;
      toast.success('AI preview ready — review and approve');
      qc.invalidateQueries({ queryKey: ['poll-calendar'] });
    } catch (e: any) {
      toast.error(e.message || 'Image generation failed');
    } finally {
      setGeneratingId(null);
    }
  };

  const bulkGenerateImages = async () => {
    // Fetch ALL draft/image_pending entries without approved images
    const { data: entries, error } = await supabase
      .from('poll_calendar')
      .select('id, question, image_a_url, image_b_url, status')
      .in('status', ['draft', 'image_pending'])
      .is('image_a_url', null)
      // Rows marked "authentic photo" are left for a manual upload.
      .eq('skip_bulk_ai', false)
      .order('release_date', { ascending: true });
    if (error || !entries?.length) {
      toast.info(entries?.length === 0 ? 'All entries already have images!' : 'Failed to fetch entries');
      return;
    }
    bulkAbortRef.current = false;
    setBulkProgress({ current: 0, total: entries.length, running: true });
    let succeeded = 0;
    let failed = 0;
    for (let i = 0; i < entries.length; i++) {
      if (bulkAbortRef.current) {
        toast.info(`Bulk generation stopped. ${succeeded} completed, ${failed} failed, ${entries.length - i} remaining.`);
        break;
      }
      setBulkProgress({ current: i + 1, total: entries.length, running: true });
      try {
        const { error: genErr } = await supabase.functions.invoke('generate-calendar-image', {
          body: { calendar_id: entries[i].id, option: 'both' },
        });
        if (genErr) throw genErr;
        succeeded++;
      } catch (e: any) {
        failed++;
        console.error(`Bulk gen failed for ${entries[i].id}:`, e);
        if (e?.message?.includes('402') || e?.message?.includes('429')) {
          toast.error('Rate limited or out of credits — stopping bulk generation.');
          break;
        }
      }
      // Refresh data every 5 entries
      if ((i + 1) % 5 === 0) {
        qc.invalidateQueries({ queryKey: ['poll-calendar'] });
      }
    }
    setBulkProgress(null);
    qc.invalidateQueries({ queryKey: ['poll-calendar'] });
    toast.success(`Bulk generation complete: ${succeeded} succeeded, ${failed} failed`);
  };

  const acceptAiImage = (row: CalendarRow, opt: 'A' | 'B') => {
    const preview = opt === 'A' ? row.ai_image_a_preview : row.ai_image_b_preview;
    if (!preview) return;
    const newAUrl = opt === 'A' ? preview : row.image_a_url;
    const newBUrl = opt === 'B' ? preview : row.image_b_url;
    const patch: any = {
      id: row.id,
      [opt === 'A' ? 'image_a_url' : 'image_b_url']: preview,
      [opt === 'A' ? 'ai_image_a_preview' : 'ai_image_b_preview']: null,
    };
    // Always clear image_pending once both images exist
    if (newAUrl && newBUrl && row.status === 'image_pending') {
      patch.status = 'draft';
    }
    updateRow.mutate(patch, {
      onSuccess: () => {
        // Sync the open dialog to fresh DB state
        setEditingRow((cur) =>
          cur && cur.id === row.id
            ? { ...cur, ...patch, image_a_url: newAUrl, image_b_url: newBUrl }
            : cur
        );
      },
    });
    toast.success(`Image ${opt} approved${newAUrl && newBUrl ? ' — ready for final approval' : ''}`);
  };

  const setStatus = (row: CalendarRow, status: Status) => {
    const patch: any = { id: row.id, status };
    if (status === 'approved') {
      patch.approved_by = user!.id;
      patch.approved_at = new Date().toISOString();
    }
    updateRow.mutate(patch);
  };

  const releaseHour = settings?.release_hour_cairo ?? 7;

  const updateReleaseHour = useMutation({
    mutationFn: async (hour: number) => {
      const { error } = await supabase
        .from('daily_poll_settings')
        .update({ release_hour_cairo: hour, updated_by: user!.id })
        .eq('id', settings.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Release hour updated');
      qc.invalidateQueries({ queryKey: ['daily-poll-settings'] });
    },
  });

  return (
    <div className="space-y-4">
      {/* Header controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-base font-semibold min-w-[140px] text-center">{fmtMonthLabel(monthCursor)}</h2>
            <Button variant="outline" size="icon" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { setMonthCursor(startOfMonth(new Date())); setDayFilter(ymd(new Date())); }}>Today</Button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <Label htmlFor="jump-date" className="text-xs text-muted-foreground whitespace-nowrap">Jump to day:</Label>
            <Input
              id="jump-date"
              type="date"
              value={dayFilter}
              onChange={(e) => {
                const v = e.target.value;
                setDayFilter(v);
                if (v) {
                  const [y, m] = v.split('-').map(Number);
                  setMonthCursor(new Date(y, m - 1, 1));
                }
              }}
              className="h-8 w-[150px]"
            />
            {dayFilter && (
              <Button variant="ghost" size="sm" onClick={() => setDayFilter('')}>Clear</Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={downloadCsvTemplate}>
            <Download className="h-4 w-4 mr-1" /> Template
          </Button>
          <Button size="sm" onClick={() => fileRef.current?.click()} disabled={importCsv.isPending}>
            {importCsv.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Upload className="h-4 w-4 mr-1" />}
            CSV
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importCsv.mutate(f);
              e.target.value = '';
            }}
          />
          {!bulkProgress?.running ? (
            <Button variant="secondary" size="sm" onClick={bulkGenerateImages} disabled={!!generatingId}>
              <Sparkles className="h-4 w-4 mr-1" /> Bulk AI
            </Button>
          ) : (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground">{bulkProgress.current}/{bulkProgress.total}</span>
              <Button variant="destructive" size="sm" className="h-7 text-xs" onClick={() => { bulkAbortRef.current = true; }}>
                Stop
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-lg border p-3 bg-muted/30">
        <CalIcon className="h-4 w-4 text-muted-foreground" />
        <Label htmlFor="release-hour" className="text-sm">Daily release hour (Cairo):</Label>
        <Input
          id="release-hour"
          type="number"
          min={0}
          max={23}
          defaultValue={releaseHour}
          className="w-20 h-8"
          onBlur={(e) => {
            const v = parseInt(e.target.value, 10);
            if (!isNaN(v) && v >= 0 && v <= 23 && v !== releaseHour) updateReleaseHour.mutate(v);
          }}
        />
        <span className="text-xs text-muted-foreground">Approved rows without their own release time auto-publish at this Cairo hour daily. Rows with a release time publish at that time instead (checked every 5 minutes).</span>
      </div>

      {/* Month grid */}
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : (
        <div className="grid grid-cols-7 gap-1 text-xs">
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d) => (
            <div key={d} className="text-center font-semibold text-muted-foreground py-1">{d}</div>
          ))}
          {(() => {
            const cells: JSX.Element[] = [];
            const firstDow = monthStart.getDay();
            for (let i = 0; i < firstDow; i++) cells.push(<div key={`pad-${i}`} />);
            for (let day = 1; day <= monthEnd.getDate(); day++) {
              const date = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), day);
              const key = ymd(date);
              const dayRows = byDate[key] || [];
              const approved = dayRows.filter((r) => r.status === 'approved').length;
              const pending = dayRows.filter((r) => r.status === 'draft' || r.status === 'image_pending').length;
              const published = dayRows.filter((r) => r.status === 'published').length;
              const isToday = key === ymd(new Date());
              return (
                <div
                  key={key}
                  onClick={() => setDayFilter(dayFilter === key ? '' : key)}
                  className={`min-h-[80px] rounded-md border p-1.5 cursor-pointer transition-colors ${dayFilter === key ? 'border-primary bg-primary/10 ring-1 ring-primary' : isToday ? 'border-primary bg-primary/5' : 'border-border bg-card/40 hover:bg-secondary/40'}`}
                >
                  <div className="text-[11px] font-semibold text-muted-foreground mb-1">{day}</div>
                  <div className="space-y-1">
                    {dayRows.slice(0, 3).map((r) => (
                      <button
                        key={r.id}
                        onClick={(e) => { e.stopPropagation(); setEditingRow(r); }}
                        className="w-full text-left text-[10px] leading-tight truncate rounded px-1 py-0.5 hover:bg-secondary"
                        title={r.question}
                      >
                        <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 align-middle ${
                          r.status === 'approved' ? 'bg-emerald-500' :
                          r.status === 'published' ? 'bg-primary' :
                          r.status === 'image_pending' ? 'bg-amber-500' :
                          r.status === 'skipped' ? 'bg-destructive' : 'bg-muted-foreground'
                        }`} />
                        {r.question.slice(0, 22)}
                      </button>
                    ))}
                    {dayRows.length > 3 && (
                      <div className="text-[10px] text-muted-foreground">+{dayRows.length - 3} more</div>
                    )}
                  </div>
                  {(approved + pending + published) > 0 && (
                    <div className="flex gap-0.5 mt-1">
                      {approved > 0 && <span className="text-[9px] px-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">{approved}✓</span>}
                      {pending > 0 && <span className="text-[9px] px-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400">{pending}⏳</span>}
                      {published > 0 && <span className="text-[9px] px-1 rounded bg-primary/15 text-primary">{published}●</span>}
                    </div>
                  )}
                </div>
              );
            }
            return cells;
          })()}
        </div>
      )}

      {/* List view of all month rows */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-muted-foreground">
          {dayFilter ? `Rows for ${dayFilter} (${rows.filter(r => r.release_date === dayFilter).length})` : `All rows this month (${rows.length})`}
        </h3>
        {(dayFilter ? rows.filter(r => r.release_date === dayFilter) : rows).map((r) => (
          <div key={r.id} className="rounded-lg border p-3 bg-card/40 flex flex-wrap gap-3 items-start">
            <div className="flex-1 min-w-[240px]">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-mono text-muted-foreground">{r.release_date}</span>
                <Badge variant="outline" className="text-[10px] font-mono">{r.release_time ? `${r.release_time.slice(0, 5)} Cairo` : 'Morning'}</Badge>
                {r.notify_on_release && <Badge variant="outline" className="text-[10px] gap-1"><Bell className="h-3 w-3" />Push</Badge>}
                {r.skip_bulk_ai && <Badge variant="outline" className="text-[10px] gap-1"><Camera className="h-3 w-3" />Authentic photo</Badge>}
                {r.collection_id && <Badge variant="outline" className="text-[10px]">{collections.find(c => c.id === r.collection_id)?.name || 'Collection'}</Badge>}
                {r.category && <Badge variant="outline" className="text-[10px]">{r.category}</Badge>}
                <Badge className={`text-[10px] ${STATUS_STYLES[r.status]}`}>{r.status}</Badge>
              </div>
              <p className="text-sm font-semibold leading-snug">{r.question}</p>
              <p className="text-xs text-muted-foreground mt-0.5">A: {r.option_a} • B: {r.option_b}</p>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => setEditingRow(r)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => generateImage(r, 'both')}
                disabled={generatingId === r.id}
              >
                {generatingId === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              </Button>
              {r.status !== 'published' && (
                <Button
                  size="sm"
                  variant={r.skip_bulk_ai ? 'secondary' : 'outline'}
                  title={r.skip_bulk_ai ? 'Authentic photo: skipped by Bulk AI. Click to include again.' : 'Mark as authentic photo (skip Bulk AI)'}
                  aria-pressed={r.skip_bulk_ai}
                  onClick={() => updateRow.mutate({ id: r.id, skip_bulk_ai: !r.skip_bulk_ai })}
                >
                  <Camera className="h-3.5 w-3.5" />
                </Button>
              )}
              {r.status !== 'approved' && r.status !== 'published' && (
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => setStatus(r, 'approved')}
                  disabled={!r.image_a_url || !r.image_b_url}
                  title={!r.image_a_url || !r.image_b_url ? 'Add/approve images first' : 'Approve for release'}
                >
                  <Check className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => deleteRow.mutate(r.id)}>
                <Trash2 className="h-3.5 w-3.5 text-destructive" />
              </Button>
            </div>
          </div>
        ))}
        {rows.length === 0 && (
          <div className="text-center py-8 text-sm text-muted-foreground border border-dashed rounded-lg">
            No polls scheduled this month. Upload a CSV to get started.
          </div>
        )}
      </div>

      {/* Edit dialog */}
      <Dialog open={!!editingRow} onOpenChange={(o) => !o && setEditingRow(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit calendar entry</DialogTitle>
          </DialogHeader>
          {editingRow && (() => {
            const fresh = rows.find((r) => r.id === editingRow.id) || editingRow;
            return (
              <EditForm
                key={`${fresh.id}-${fresh.image_a_url || ''}-${fresh.image_b_url || ''}-${fresh.ai_image_a_preview || ''}-${fresh.ai_image_b_preview || ''}`}
                row={fresh}
                onSave={(patch) => {
                  updateRow.mutate({ id: fresh.id, ...patch });
                  setEditingRow(null);
                }}
                onAcceptAi={(opt) => acceptAiImage(fresh, opt)}
                collections={collections}
                onGen={(opt) => generateImage(fresh, opt)}
                generating={generatingId === fresh.id}
              />
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditForm({
  row, onSave, onAcceptAi, onGen, generating, collections,
}: {
  row: CalendarRow;
  collections: CollectionOption[];
  onSave: (patch: Partial<CalendarRow>) => void;
  onAcceptAi: (opt: 'A' | 'B') => void;
  onGen: (opt: 'A' | 'B' | 'both') => void;
  generating: boolean;
}) {
  const [form, setForm] = useState({ ...row });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Release date</Label>
          <Input type="date" value={form.release_date} onChange={(e) => setForm({ ...form, release_date: e.target.value })} />
        </div>
        <div>
          <Label>Category</Label>
          <select
            value={form.category || ''}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full h-10 px-3 rounded-md bg-secondary border border-border text-sm"
          >
            <option value="">Select a category...</option>
            <option value="Relationships">❤️ Relationships</option>
            <option value="Money">💰 Money</option>
            <option value="Education">🎓 Education</option>
            <option value="Digital Life">📱 Digital Life</option>
            <option value="Food">🍔 Food</option>
            <option value="Entertainment">🎬 Entertainment</option>
            <option value="Lifestyle">🌍 Lifestyle</option>
            <option value="Egypt">🇪🇬 Egypt</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-lg border p-3">
        <div>
          <Label htmlFor="release-time">Release time (Cairo, optional)</Label>
          <Input id="release-time" type="time" value={form.release_time ? form.release_time.slice(0, 5) : ''}
            onChange={(e) => setForm({ ...form, release_time: e.target.value || null, notify_on_release: e.target.value ? form.notify_on_release : false })} />
          <p className="text-[11px] text-muted-foreground mt-1">Leave empty for the normal morning release.</p>
        </div>
        <div className="space-y-2 pt-1">
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" className="mt-0.5" checked={!!form.notify_on_release} disabled={!form.release_time}
              onChange={(e) => setForm({ ...form, notify_on_release: e.target.checked })} />
            <span>Send one push when this release goes live (off by default; timed releases only, within the daily limit and quiet hours)</span>
          </label>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" className="mt-0.5" checked={!!form.skip_bulk_ai}
              onChange={(e) => setForm({ ...form, skip_bulk_ai: e.target.checked })} />
            <span>Authentic photo needed (skip Bulk AI images)</span>
          </label>
        </div>
        <div className="col-span-2">
          <Label htmlFor="row-collection">Editorial collection (optional)</Label>
          <select id="row-collection" className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.collection_id || ''}
            onChange={(e) => setForm({ ...form, collection_id: e.target.value || null })}>
            <option value="">None</option>
            {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <p className="text-[11px] text-muted-foreground mt-1">The question is added to this collection automatically once it is published. It still appears on Home and in its category.</p>
        </div>
      </div>
      <div>
        <Label>Question</Label>
        <Textarea value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} rows={2} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Option A</Label>
          <Input value={form.option_a} onChange={(e) => setForm({ ...form, option_a: e.target.value })} />
        </div>
        <div>
          <Label>Option B</Label>
          <Input value={form.option_b} onChange={(e) => setForm({ ...form, option_b: e.target.value })} />
        </div>
      </div>

      {/* Arabic version — optional; left blank it is auto-filled on release */}
      <details className="rounded-lg border p-3">
        <summary className="text-xs font-semibold cursor-pointer text-muted-foreground">
          Arabic version (optional — auto-filled on release if empty)
        </summary>
        <div className="space-y-3 mt-3" dir="rtl">
          <div>
            <Label className="text-xs">السؤال</Label>
            <Textarea dir="rtl" value={form.question_ar || ''} onChange={(e) => setForm({ ...form, question_ar: e.target.value })} rows={2} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">الاختيار أ</Label>
              <Input dir="rtl" value={form.option_a_ar || ''} onChange={(e) => setForm({ ...form, option_a_ar: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">الاختيار ب</Label>
              <Input dir="rtl" value={form.option_b_ar || ''} onChange={(e) => setForm({ ...form, option_b_ar: e.target.value })} />
            </div>
          </div>
          <div>
            <Label className="text-xs">الجملة التشويقية (اختياري)</Label>
            <Input dir="rtl" value={form.subtitle_ar || ''} onChange={(e) => setForm({ ...form, subtitle_ar: e.target.value })} />
          </div>
        </div>
      </details>

      {/* Image A */}
      <ImageBlock
        label="Image A"
        approved={form.image_a_url}
        preview={form.ai_image_a_preview}
        onApprove={() => onAcceptAi('A')}
        onGen={() => onGen('A')}
        onUrlChange={(v) => setForm({ ...form, image_a_url: v })}
        generating={generating}
      />
      <ImageBlock
        label="Image B"
        approved={form.image_b_url}
        preview={form.ai_image_b_preview}
        onApprove={() => onAcceptAi('B')}
        onGen={() => onGen('B')}
        onUrlChange={(v) => setForm({ ...form, image_b_url: v })}
        generating={generating}
      />

      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label>Country</Label>
          <Input value={form.target_country || ''} onChange={(e) => setForm({ ...form, target_country: e.target.value })} placeholder="Egypt" />
        </div>
        <div>
          <Label>Age range</Label>
          <Input value={form.target_age_range || ''} onChange={(e) => setForm({ ...form, target_age_range: e.target.value })} placeholder="18-24" />
        </div>
        <div>
          <Label>Gender</Label>
          <Input value={form.target_gender || ''} onChange={(e) => setForm({ ...form, target_gender: e.target.value })} placeholder="male/female" />
        </div>
      </div>

      <div>
        <Label>Why it will go viral (notes)</Label>
        <Textarea value={form.why_viral || ''} onChange={(e) => setForm({ ...form, why_viral: e.target.value })} rows={2} />
      </div>
      <div>
        <Label>Source</Label>
        <Input value={form.source || ''} onChange={(e) => setForm({ ...form, source: e.target.value })} />
      </div>

      {(!form.image_a_url || !form.image_b_url) && (
        <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" /> Both images must be approved before this row can be marked Approved.
        </div>
      )}

      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={() => onSave(normalizeCalendarRow(form))}>Save changes</Button>
      </DialogFooter>
    </div>
  );
}

function ImageBlock({
  label, approved, preview, onApprove, onGen, onUrlChange, generating,
}: {
  label: string;
  approved: string | null;
  preview: string | null;
  onApprove: () => void;
  onGen: () => void;
  onUrlChange: (v: string) => void;
  generating: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image must be under 10MB');
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `uploads/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('poll-calendar-images')
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('poll-calendar-images').getPublicUrl(path);
      onUrlChange(pub.publicUrl);
      toast.success('Image uploaded');
    } catch (err: any) {
      toast.error(err?.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold">{label}</Label>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
            Upload
          </Button>
          <Button size="sm" variant="outline" onClick={onGen} disabled={generating}>
            {generating ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1" />}
            AI generate
          </Button>
        </div>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUpload}
      />
      <Input value={approved || ''} onChange={(e) => onUrlChange(e.target.value)} placeholder="https://... or upload above" className="text-xs" />
      <div className="grid grid-cols-2 gap-2">
        <div className="text-center">
          <div className="text-[10px] text-muted-foreground mb-1">Approved</div>
          {approved ? (
            <img src={approved} alt="" className="aspect-square w-full rounded object-cover border" />
          ) : (
            <div className="aspect-square w-full rounded border-dashed border flex items-center justify-center text-muted-foreground">
              <ImageIcon className="h-6 w-6" />
            </div>
          )}
        </div>
        <div className="text-center">
          <div className="text-[10px] text-muted-foreground mb-1">AI preview (pending)</div>
          {preview ? (
            <>
              <img src={preview} alt="" className="aspect-square w-full rounded object-cover border-2 border-amber-500" />
              <Button size="sm" variant="default" className="mt-1 h-7 text-xs" onClick={onApprove}>
                <Check className="h-3 w-3 mr-1" /> Approve
              </Button>
            </>
          ) : (
            <div className="aspect-square w-full rounded border-dashed border flex items-center justify-center text-muted-foreground">
              <ImageIcon className="h-6 w-6 opacity-40" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
