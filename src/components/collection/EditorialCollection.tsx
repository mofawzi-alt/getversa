import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Moon, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/hooks/useT';
import { useAuth } from '@/contexts/AuthContext';
import Button from '@/components/home-v2-preview/PreviewButton';
import PreviewCard from '@/components/home-v2-preview/PreviewCard';
import { ImmersiveViewer } from '@/components/home-v2-preview/PreviewOverlays';
import { useHomeV2Integration } from '@/components/home-v2-preview/useHomeV2Integration';
import '@/components/home-v2-preview/home-v2-preview.css';

type Choice = 'A' | 'B';
export interface EditorialCampaign {
  id: string; name: string; name_ar?: string | null; description?: string | null; description_ar?: string | null;
  brand_logo_url?: string | null; release_at?: string | null; expires_at?: string | null; is_active?: boolean | null;
}

/** True while the collection's configured period is open. Presentation only; question access is enforced by the feed. */
export function collectionIsOpen(campaign: Pick<EditorialCampaign, 'release_at' | 'expires_at' | 'is_active'>, now: Date = new Date()): boolean {
  if (campaign.is_active === false) return false;
  if (campaign.release_at && new Date(campaign.release_at).getTime() > now.getTime()) return false;
  if (campaign.expires_at && new Date(campaign.expires_at).getTime() <= now.getTime()) return false;
  return true;
}

/**
 * VERSA-owned editorial collection (for example Ramadan). It shows the campaign's linked
 * questions with the same cards, voting, results and sharing as Home. Questions keep their
 * own IDs, votes, categories, release dates and audience rules.
 */
export default function EditorialCollection({ campaign }: { campaign: EditorialCampaign }) {
  const navigate = useNavigate();
  const { t, lang, isRTL } = useT();
  const { isAdmin } = useAuth();
  const open = collectionIsOpen(campaign) || isAdmin;
  const integration = useHomeV2Integration(null, open ? campaign.id : null);
  const { votes, collectionPolls } = integration;
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [immersive, setImmersive] = useState<string | null>(null);
  const title = lang === 'ar' && campaign.name_ar ? campaign.name_ar : campaign.name;
  const blurb = lang === 'ar' && campaign.description_ar ? campaign.description_ar : campaign.description;
  const polls = useMemo(() => collectionPolls.filter(p => !skipped.has(p.id)), [collectionPolls, skipped]);

  // Load the whole collection so newest-first order is complete.
  useEffect(() => {
    if (!open || integration.collectionLoading || !integration.collectionHasMore) return;
    void integration.collectionLoadMore();
  }, [open, integration.collectionLoading, integration.collectionHasMore, collectionPolls.length]);

  const handleVote = async (pollId: string, choice: Choice) => {
    try { await integration.vote(pollId, choice); }
    catch { toast.error(t('Vote failed. Please try again.')); }
  };
  const handleSkip = (pollId: string) => {
    setSkipped(current => new Set(current).add(pollId));
    toast(t('Skipped — no vote recorded'));
  };
  const handleReveal = (pollId: string) => {
    setRevealed(current => new Set(current).add(pollId));
    toast(t('Results opened — no vote or credit recorded'));
  };
  const ramadan = /ramadan|رمضان/i.test(`${campaign.name} ${campaign.name_ar || ''}`);

  return (
    <div className="home-v2-preview" data-accent="blue" dir={isRTL ? 'rtl' : 'ltr'} lang={lang}>
      <main className="mx-auto w-full max-w-[720px]">
        <div className="v2-glass sticky top-0 z-40 v2-safe-header">
          <header className="flex h-[46px] items-center gap-2 px-2">
            <Button type="button" onClick={() => navigate('/home')} aria-label={t('Back to Home')} className="grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--v2-ink)]">
              <ArrowLeft className="v2-rtl-flip h-5 w-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[9px] font-extrabold uppercase tracking-wider text-[var(--v2-accent)]">{t('VERSA Collection')}</p>
              <h1 className="m-0 truncate font-display text-[16px] font-bold leading-tight text-[var(--v2-ink)]">{title}</h1>
            </div>
          </header>
        </div>

        <section data-testid="collection-intro" className="mx-3 mt-2 flex items-center gap-3 rounded-2xl px-3.5 py-3 text-start text-white"
          style={{ background: 'linear-gradient(115deg, #10162b 0%, #1b2447 55%, #3a2a4f 100%)' }}>
          {campaign.brand_logo_url
            ? <img src={campaign.brand_logo_url} alt="" className="h-12 w-12 flex-none rounded-xl object-cover ring-1 ring-white/20" />
            : <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-white/10 text-[#f0cf8e]">{ramadan ? <Moon className="h-6 w-6" /> : <Sparkles className="h-6 w-6" />}</span>}
          <div className="min-w-0 flex-1">
            <p className="m-0 font-display text-[19px] font-bold leading-tight">{title}</p>
            {blurb && <p className="mb-0 mt-1 text-[12px] leading-snug text-white/80">{blurb}</p>}
          </div>
        </section>

        <section className="v2-feed-list mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 pb-[calc(28px+env(safe-area-inset-bottom))]" aria-label={title}>
          {!open && <p role="status" className="m-0 px-3 py-10 text-center text-sm text-[var(--v2-muted)]">{t('This collection is not open right now.')}</p>}
          {open && integration.collectionError && (
            <p role="alert" className="m-0 px-3 py-4 text-sm text-[var(--v2-muted)]">{t('Questions could not load. Please try again.')}
              <Button onClick={() => integration.collectionReload()} className="ms-2 underline">{t('Retry')}</Button></p>
          )}
          {open && polls.map(poll => (
            <PreviewCard key={poll.id} poll={poll} lang={lang} t={t} choice={votes[poll.id]}
              revealed={Boolean(votes[poll.id]) || revealed.has(poll.id)} pending={integration.pendingId === poll.id}
              onVote={handleVote} onSkip={handleSkip} onReveal={handleReveal} onImmersive={() => setImmersive(poll.id)} />
          ))}
          {open && integration.collectionLoading && <p role="status" className="m-0 py-8 text-center text-sm">{t('Loading your questions…')}</p>}
          {open && !integration.collectionLoading && !integration.collectionHasMore && !integration.collectionError && polls.length === 0 && (
            <p className="m-0 px-3 py-10 text-center text-sm text-[var(--v2-muted)]">{t('New questions are on the way. Check back soon.')}</p>
          )}
        </section>
      </main>
      {immersive && <ImmersiveViewer polls={polls} initialPollId={immersive} pendingId={integration.pendingId} lang={lang} accent="blue" t={t}
        votes={votes} revealed={revealed} onVote={handleVote} onSkip={handleSkip} onReveal={handleReveal} onClose={() => setImmersive(null)} />}
    </div>
  );
}
