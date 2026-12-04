import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Bell, Camera, Check, ChevronRight, Coins, Home, LayoutGrid, MessageCircle,
  RotateCcw, Search, Settings2, ShieldCheck, Sparkles, User, Users,
} from 'lucide-react';
import { useT } from '@/hooks/useT';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import Button from '@/components/home-v2-preview/PreviewButton';
import { useHomeV2Integration } from '@/components/home-v2-preview/useHomeV2Integration';
import { dropProgress, nextDropAt } from '@/components/home-v2-preview/previewState';
import { useEditorialStories } from '@/hooks/useEditorialStories';
import { useConversations } from '@/hooks/useMessages';
import { useQuery as useUnreadQuery } from '@tanstack/react-query';
import { supabase as unreadClient } from '@/integrations/supabase/client';
import EditorialStoryViewer from '@/components/pulse/EditorialStoryViewer';
import PreviewCard from '@/components/home-v2-preview/PreviewCard';
import EditorialStrip from '@/components/home-v2-preview/EditorialStrip';
import { ImmersiveViewer, PreviewSheet, StoryViewer } from '@/components/home-v2-preview/PreviewOverlays';
import {
  previewStories,
  type PreviewPoll, type PreviewTab,
} from '@/components/home-v2-preview/previewData';
import '@/components/home-v2-preview/home-v2-preview.css';

type Accent = 'blue' | 'red';
type Sheet = 'search' | 'credits' | 'join' | 'categories' | 'ask' | null;
type Choice = 'A' | 'B';

const tabs: { id: PreviewTab; label: string }[] = [
  { id: 'for-you', label: 'For You' },
  { id: 'trending', label: 'Trending' },
  { id: 'local', label: 'Local' },
  { id: 'following', label: 'Following' },
];

export default function HomeV2Preview() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { t, lang, isRTL } = useT();
  const { setLanguage } = useLanguage();
  const integration = useHomeV2Integration();
  const { polls, livePolls, votes, credits, dropPolls, settings } = integration;
  const [accent, setAccent] = useState<Accent>('blue');
  const scenario = user ? 'member' : 'guest';
  const [activeTab, setActiveTab] = useState<PreviewTab>('for-you');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [dropIndex, setDropIndex] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [storyId, setStoryId] = useState<string | null>(null);
  const [immersive, setImmersive] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [openEditorialId, setOpenEditorialId] = useState<string | null>(null);
  const { data: editorialStories } = useEditorialStories();
  const savedScroll = useRef(0);
  const allPolls = useMemo(() => [...polls, ...livePolls], [polls, livePolls]);
  const dailyDropPolls = dropPolls;
  const currentDrop = dailyDropPolls[dropIndex];
  const dropTotal = dailyDropPolls.length;
  const completedDrops = dropProgress(dailyDropPolls.map(p => p.id), votes);
  const dropComplete = dropTotal > 0 && completedDrops === dropTotal;
  const creditBump = integration.award;
  const nextRelease = nextDropAt(integration.now, settings);
  const stories = previewStories.map((story, i) => {
    const poll = story.id === 'live' ? livePolls[0] : polls[i % Math.max(1, polls.length)];
    return { ...story, image: poll?.heroImage || story.image,
      title: poll?.question || { en: t('Fresh decisions'), ar: 'قرارات جديدة' },
      body: { en: t('More evidence is needed for a reliable finding.'), ar: 'لسه محتاجين أدلة أكتر عشان نعرض نتيجة موثوقة.' } };
  });
  const viewerStories = stories.filter(story => story.id !== 'friends' && !(story.id === 'live' && livePolls[0]));
  const activeStoryIndex = viewerStories.findIndex(story => story.id === storyId);
  const activeStory = activeStoryIndex >= 0 ? viewerStories[activeStoryIndex] : undefined;
  const { totalUnread } = useConversations();
  const { data: unreadNotifications = 0 } = useUnreadQuery({
    queryKey: ['notifications', 'unread-count', user?.id],
    enabled: !!user,
    refetchInterval: 60000,
    queryFn: async () => {
      const { count } = await unreadClient.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user!.id).eq('is_read', false);
      return count ?? 0;
    },
  });
  const overlayOpen = Boolean(sheet || activeStory || immersive);
  useEffect(() => {
    if (integration.loading) return;
    const next = dropPolls.findIndex(p => !votes[p.id]);
    setDropIndex(next < 0 ? dropPolls.length : next);
  }, [integration.day, integration.market, user?.id, integration.dropIds.join(','), integration.loading]);
  useEffect(() => {
    if (!overlayOpen) return;
    savedScroll.current = window.scrollY;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      requestAnimationFrame(() => window.scrollTo({ top: savedScroll.current, behavior: 'auto' }));
    };
  }, [overlayOpen]);
  useEffect(() => {
    if (!creditBump) return;
    const timer = window.setTimeout(integration.clearAward, 1800);
    return () => window.clearTimeout(timer);
  }, [creditBump]);
  const handleVote = async (pollId: string, choice: Choice) => {
    try { await integration.vote(pollId, choice); }
    catch { toast.error(t('Vote failed. Please try again.')); }
  };
  const handleSkip = (pollId: string) => {
    if (currentDrop?.id === pollId) setDropIndex(index => Math.min(index + 1, dailyDropPolls.length));
    else setSkipped(current => new Set(current).add(pollId));
    toast(t('Skipped — no vote recorded'));
  };
  const handleReveal = (pollId: string) => {
    setRevealed(current => new Set(current).add(pollId));
    toast(t('Results opened — no vote or credit recorded'));
  };
  const nextDrop = () => setDropIndex(index => Math.min(index + 1, dailyDropPolls.length));
  const feed = useMemo(() => allPolls.filter(poll => {
    if (skipped.has(poll.id)) return false;
    if (categoryFilter && poll.category.en !== categoryFilter) return false;
    if (activeTab === 'following') return Boolean(integration.friendsByPoll[poll.id]?.length);
    if (activeTab === 'for-you') return Boolean(categoryFilter) || !integration.dropIds.includes(poll.id);
    return poll.tabs.includes(activeTab);
  }).sort((a, b) => activeTab === 'for-you' ? Number(integration.interests.includes(b.category.en)) - Number(integration.interests.includes(a.category.en)) : 0), [allPolls, activeTab, skipped, integration.dropIds, integration.friendsByPoll, integration.interests, categoryFilter]);
  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return allPolls.filter(poll => !normalized || [poll.question, poll.category, poll.optionA, poll.optionB].some(value => `${value.en} ${value.ar}`.toLowerCase().includes(normalized)));
  }, [allPolls, query]);
  const openSearchResult = (poll: PreviewPoll) => {
    setSheet(null);
    setQuery('');
    setSkipped(current => { const next = new Set(current); next.delete(poll.id); return next; });
    setActiveTab('for-you');
    setCategoryFilter(null);
    const index = dailyDropPolls.findIndex(p => p.id === poll.id);
    if (index >= 0) setDropIndex(index);
    window.setTimeout(() => document.getElementById(`preview-${poll.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
  };
  const openCategories = () => setSheet('categories');
  const renderCard = (poll: PreviewPoll, isDrop = false) => (
    <PreviewCard
      key={poll.id}
      poll={poll}
      lang={lang}
      t={t}
      choice={votes[poll.id]}
      revealed={Boolean(votes[poll.id]) || revealed.has(poll.id)}
      isDrop={isDrop}
      pending={integration.pendingId === poll.id}
      onVote={handleVote}
      onSkip={handleSkip}
      onReveal={handleReveal}
      onNext={isDrop ? nextDrop : undefined}
      onImmersive={() => setImmersive(poll.id)}
    />
  );

  return (
    <div className="home-v2-preview" data-accent={accent} dir={isRTL ? 'rtl' : 'ltr'} lang={lang}>
      {isAdmin && <div className="fixed top-[calc(46px+env(safe-area-inset-top))] end-3 z-50 flex flex-col-reverse items-end gap-2">
        {controlsOpen && (
          <div role="dialog" aria-label={t('Interactive preview')} className="w-[236px] rounded-2xl bg-[var(--v2-ink)] p-3 text-[var(--v2-on-accent)] shadow-2xl">
            <div className="mb-2 flex rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.1)] p-0.5">
              {(['blue', 'red'] as Accent[]).map(color => <Button key={color} onClick={() => setAccent(color)} className={`min-h-8 flex-1 rounded-full text-[11px] font-bold ${accent === color ? 'bg-[var(--v2-surface)] text-[var(--v2-ink)]' : 'text-[var(--v2-on-accent)]'}`}>{t(color === 'blue' ? 'Blue' : 'Red')}</Button>)}
            </div>
            <Button onClick={() => setLanguage(isRTL ? 'en' : 'ar')} className="min-h-9 w-full rounded-full border border-[rgb(var(--v2-on-accent-rgb)/0.2)] text-[11px] font-extrabold" aria-label={t('Language')}>{isRTL ? 'English' : 'العربية'}</Button>
            {isAdmin && <>
              <label className="mt-3 flex items-center justify-between gap-2 text-[11px]">{t('Drop size · this preview only')}<input type="number" min={1} max={20} value={settings.size} aria-label={t('Drop size · this preview only')} onChange={e => integration.configureDrop({ size: Number(e.target.value) })} className="w-14 rounded bg-[var(--v2-surface)] p-1 text-[var(--v2-ink)]" /></label>
              <label className="mt-3 flex items-center gap-2 text-[11px]"><input type="checkbox" checked={settings.active} disabled={!settings.timeZone} onChange={e => integration.configureDrop({ active: e.target.checked })} />{t('Market Drop active · this preview only')}</label>
            </>}
            <p className="mb-0 mt-3 text-[10px] leading-relaxed">{t('Example data · isolated preview')}</p>
            <Button onClick={() => navigate('/home-classic')} className="mt-2 min-h-8 text-[11px] font-extrabold underline">{t('Back to production Home')}</Button>
          </div>
        )}
        <Button type="button" onClick={() => setControlsOpen((v) => !v)} aria-expanded={controlsOpen} aria-label={t('Interactive preview')}
          className="grid h-8 w-8 place-items-center rounded-full bg-[var(--v2-ink)] text-[var(--v2-on-accent)] shadow-md"><Settings2 className="h-4 w-4" /></Button>
      </div>}

      <main className="mx-auto w-full max-w-[720px]">
        <div className="v2-glass sticky top-0 z-40 border-b border-[var(--v2-line)] pt-[env(safe-area-inset-top)]">
          <header className="flex h-[44px] items-center gap-2 px-4">
            <div className="font-display text-[22px] font-extrabold leading-none tracking-[-.06em] text-[var(--v2-accent)]">VERSA</div>
            <Button type="button" onClick={() => setSheet('search')} aria-label={t('Search content')}
              className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-[var(--v2-canvas)] px-3 text-[12px] text-[var(--v2-subtle)] ring-1 ring-[var(--v2-line)]">
              <Search className="h-4 w-4 flex-none" /><span className="truncate">{t('Search content')}</span>
            </Button>
            <div className="relative flex-none">
              <Button key={credits} type="button" onClick={() => setSheet('credits')} className="v2-credit-pulse flex h-9 items-center gap-1 rounded-full bg-[var(--v2-accent-soft)] px-2.5 text-[12px] font-extrabold text-[var(--v2-accent)]" aria-label={t('Ask credits')}><Coins className="h-4 w-4" />{credits}</Button>
              {creditBump > 0 && <span key={creditBump} role="status" className="v2-credit-chip pointer-events-none absolute end-full top-1/2 z-50 me-1.5 whitespace-nowrap rounded-full bg-[var(--v2-ink)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--v2-on-accent)]">{t('+{count} credits', { count: creditBump })}</span>}
            </div>
            <Button type="button" onClick={() => navigate('/notifications')} aria-label={t('Notifications')} className="relative grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--v2-ink)]"><Bell className="h-5 w-5" />{unreadNotifications > 0 && <span className="absolute end-2 top-1.5 h-2 w-2 rounded-full border-2 border-[var(--v2-surface)] bg-[var(--v2-live)]" />}</Button>
          </header>
          <nav aria-label="Discovery" className="v2-no-scrollbar flex gap-1.5 overflow-x-auto pb-1.5 pe-14 ps-4">
            {tabs.map((tab) => (
              <Button key={tab.id} type="button" onClick={() => { setCategoryFilter(null); setActiveTab(tab.id); }} data-active={activeTab === tab.id}
                className={`h-7 flex-none rounded-full px-3.5 text-[12px] font-bold transition-colors ${activeTab === tab.id ? 'bg-[var(--v2-ink)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-canvas)] text-[var(--v2-muted)] ring-1 ring-[var(--v2-line)]'}`}>
                {t(tab.label)}
              </Button>
            ))}
          </nav>
        </div>

        <section aria-label={t('Daily Pulse')} className="v2-no-scrollbar flex gap-2.5 overflow-x-auto bg-[var(--v2-surface)] px-4 pb-1 pt-1">
          {stories.map((story, index) => (
            <Button key={story.id} type="button" onClick={() => story.id === 'friends' ? navigate('/friends') : story.id === 'live' && livePolls[0] ? navigate(`/live-ask/${livePolls[0].id}`) : setStoryId(story.id)} className="w-[60px] flex-none text-center">
              <span className={`relative mx-auto mb-1 block h-[48px] w-[48px] rounded-full p-[2.5px] ${index > 2 ? 'v2-ring-seen' : 'v2-ring'}`}>
                <span className="block h-full w-full overflow-hidden rounded-full border-[2.5px] border-[var(--v2-surface)] bg-[var(--v2-line)]">
                  <img src={story.image} alt="" className="h-full w-full object-cover" />
                </span>
                {story.id.includes('live') && livePolls.length > 0 && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border-2 border-[var(--v2-surface)] bg-[var(--v2-live)] px-1.5 text-[8px] font-extrabold leading-[14px] text-[var(--v2-on-accent)]">{t('LIVE')}</span>}
              </span>
              <span className="block text-[10px] font-semibold leading-[1.15] text-[var(--v2-ink)]">{lang === 'ar' ? story.label.ar : story.label.en}</span>
            </Button>
          ))}
        </section>

        <div className="px-3 pb-[calc(96px+env(safe-area-inset-bottom))] pt-1.5">
          <Button type="button" onClick={() => navigate('/ask')} className="v2-accent-gradient flex w-full items-center gap-2 rounded-[12px] px-3 py-1.5 text-start text-[var(--v2-on-accent)]">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-[11px] bg-[rgb(var(--v2-on-accent-rgb)/0.18)]"><Sparkles className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-wider opacity-80">{t('Ask Versa')}</span>
              <span className="block font-display text-[15px] font-bold leading-tight">{t('What do you want to know today?')}</span>
            </span>
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[var(--v2-surface)] text-[var(--v2-accent)]"><ChevronRight className="v2-rtl-flip h-4 w-4" /></span>
          </Button>

          {scenario === 'guest' && (
            <div className="mt-2.5 flex items-center gap-2.5 rounded-2xl border border-[var(--v2-line)] bg-[var(--v2-surface)] p-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Users className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1"><p className="m-0 text-xs font-extrabold">{t('Join Versa to keep your taste and credits')}</p><p className="mb-0 mt-1 text-[10px] leading-relaxed text-[var(--v2-muted)]">{t('Create an account to save your taste, credits and place in the conversation.')}</p></div>
              <Button type="button" onClick={() => setSheet('join')} className="min-h-10 rounded-xl bg-[var(--v2-accent)] px-3 text-[11px] font-extrabold text-[var(--v2-on-accent)]">{t('Join')}</Button>
            </div>
          )}

          {activeTab === 'for-you' && !categoryFilter && (
            <section className="mt-2" aria-labelledby="daily-drop-heading">
              <div className="mb-1.5 flex items-center justify-between gap-3 px-0.5">
                <h1 id="daily-drop-heading" className="m-0 flex items-center gap-2 font-display text-[17px] font-bold tracking-[-.03em]">{settings.active && <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--v2-live)]" />}{t('Today’s Drop')}</h1>
                <span className="whitespace-nowrap rounded-full bg-[var(--v2-accent-soft)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--v2-accent)]">{t('{done} of {total} completed', { done: completedDrops, total: dropTotal })}</span>
              </div>
              <p className="mb-1.5 mt-0 text-[10px] font-semibold text-[var(--v2-muted)]">{!settings.active ? t('The morning Drop is not active for this market.') : nextRelease ? t('Next Drop: {time}', { time: new Intl.DateTimeFormat(lang, { timeZone: settings.timeZone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(nextRelease) }) : t('Keep discovering')}</p>
              <div className="mb-2 grid grid-flow-col auto-cols-fr gap-1" aria-label={t('{done} of {total} completed', { done: completedDrops, total: dropTotal })}>
                {dailyDropPolls.map((poll, index) => <span key={poll.id} className={`h-1.5 rounded-full transition-colors ${votes[poll.id] ? 'v2-accent-gradient' : index === dropIndex ? 'bg-[var(--v2-accent-soft)] ring-1 ring-[var(--v2-accent)]' : 'bg-[var(--v2-line)]'}`} />)}
              </div>

              {false && (
                <div className="mb-3 flex items-center gap-3 rounded-[20px] border border-[var(--v2-line)] bg-[var(--v2-accent-soft)] p-4">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--v2-accent)] text-[var(--v2-on-accent)]"><Check className="h-5 w-5" /></span>
                  <div className="flex-1"><h2 className="m-0 font-display text-base font-bold">{t('Daily Drop complete')}</h2><p className="mb-0 mt-1 text-[11px] text-[var(--v2-muted)]">{t('Keep discovering')}</p></div>
                </div>
              )}

              {integration.loading ? <p role="status" className="py-8 text-center text-sm">{t('Loading your questions…')}</p> : currentDrop ? renderCard(currentDrop, true) : (
                <div className="flex items-center gap-3 rounded-[18px] border border-[var(--v2-line)] bg-[var(--v2-surface)] p-3 text-start">
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Check className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1"><h2 className="m-0 font-display text-sm font-bold">{dropComplete ? t('Daily Drop complete') : t('More questions are on the way')}</h2>
                  <p className="mb-0 mt-0.5 text-[10px] text-[var(--v2-muted)]">{!settings.active ? t('The morning Drop is not active for this market.') : nextRelease ? t('Next Drop: {time}', { time: new Intl.DateTimeFormat(lang, { timeZone: settings.timeZone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(nextRelease) }) : t('Keep discovering')}</p></div>
                  {dropTotal > 0 && <Button type="button" onClick={() => setDropIndex(0)} className="min-h-9 flex-none rounded-xl bg-[var(--v2-accent)] px-3 text-[11px] font-extrabold text-[var(--v2-on-accent)]">{t('Review the drop')}</Button>}
                </div>
              )}
            </section>
          )}

          <section className={`mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 ${activeTab === 'for-you' ? '' : ''}`} aria-label={t('Curated for your world')}>
            <div className="px-0.5"><h2 className="m-0 font-display text-xl font-bold tracking-[-.035em]">{categoryFilter ? polls.find(p => p.category.en === categoryFilter)?.category[lang] : t('Curated for your world')}</h2></div>
            {integration.error && <p role="alert" className="text-sm text-[var(--v2-muted)]">{t('Questions could not load. Please try again.')}<Button onClick={() => integration.reload()} className="ms-2 underline">{t('Retry')}</Button></p>}
            {activeTab === 'following' && feed.length === 0 && <Button onClick={() => navigate('/friends')} className="min-h-20 text-sm text-[var(--v2-muted)]">{t('Find your friends and their decisions')}</Button>}
            {feed.map((poll, index) => (
              <div key={poll.id} className="contents">
                {renderCard(poll)}
                {index === 1 && <EditorialStrip lang={lang} t={t} includePersonal={Boolean(user)} polls={allPolls} onOpen={openSearchResult} />}
              </div>
            ))}
            {feed.length < 2 && <EditorialStrip lang={lang} t={t} includePersonal={Boolean(user)} polls={allPolls} onOpen={openSearchResult} />}
            {integration.hasMore && <Button disabled={integration.loadingMore} onClick={() => integration.loadMore()} className="min-h-11 text-sm text-[var(--v2-accent)]">{t('Keep discovering')}</Button>}
          </section>

        </div>
      </main>

      <nav aria-label="Main" className="v2-glass fixed bottom-0 left-1/2 z-40 grid w-full max-w-[720px] -translate-x-1/2 grid-cols-5 items-end border-t border-[var(--v2-line)] px-2 pb-[calc(.25rem+env(safe-area-inset-bottom))] pt-1">
        <Button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-extrabold text-[var(--v2-accent)]"><Home className="h-[22px] w-[22px]" strokeWidth={2.4} />{t('Home')}</Button>
        <Button type="button" onClick={openCategories} className="flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><LayoutGrid className="h-5 w-5" />{t('Categories')}</Button>
        <Button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/live-ask/new')} className="flex min-h-[52px] flex-col items-center justify-end gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><span className="v2-accent-gradient v2-fab-shadow -mt-6 grid h-[54px] w-[54px] place-items-center rounded-full border-4 border-[var(--v2-surface)] text-[var(--v2-on-accent)]"><Camera className="h-6 w-6" /></span>{t('Live Ask')}</Button>
        <Button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/messages')} className="relative flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><MessageCircle className="h-5 w-5" />{scenario !== 'guest' && totalUnread > 0 && <span className="absolute right-[calc(50%-14px)] top-1 h-1.5 w-1.5 rounded-full bg-[var(--v2-live)]" />}{t('Inbox')}</Button>
        <Button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/profile')} className="flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><User className="h-5 w-5" />{t('Profile')}</Button>
      </nav>

      {activeStory && <StoryViewer stories={viewerStories} index={activeStoryIndex} onIndexChange={i => setStoryId(viewerStories[i].id)} onClose={() => setStoryId(null)} lang={lang} accent={accent} t={t} />}
      {immersive && <ImmersiveViewer polls={allPolls} initialPollId={immersive} pendingId={integration.pendingId} lang={lang} accent={accent} t={t} votes={votes} revealed={revealed} onVote={handleVote} onSkip={handleSkip} onReveal={handleReveal} onClose={() => setImmersive(null)} />}
      <EditorialStoryViewer open={Boolean(openEditorialId)} story={editorialStories?.find(s => s.id === openEditorialId) || null} onClose={() => setOpenEditorialId(null)} />

      {sheet === 'categories' && <PreviewSheet title={t('Categories')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}><div className="grid grid-cols-2 gap-2">{[...new Set(polls.map(p => p.category.en))].map(category => <Button key={category} onClick={() => { setCategoryFilter(category); setActiveTab('for-you'); setSheet(null); window.scrollTo({ top: 0 }); }} className="min-h-12 rounded-xl border border-[var(--v2-line)] p-3 text-sm">{polls.find(p => p.category.en === category)?.category[lang]}</Button>)}</div></PreviewSheet>}

      {sheet === 'search' && (
        <PreviewSheet title={t('Search content')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-[var(--v2-line)] bg-[var(--v2-canvas)] px-3">
            <Search className="h-4 w-4 text-[var(--v2-muted)]" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Try “gold”, “Cairo”, or “phones”')} className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[var(--v2-ink)] outline-none" />
          </label>
          <div className="mt-3 grid gap-2">
            {searchResults.map((poll) => (
              <Button key={poll.id} type="button" onClick={() => openSearchResult(poll)} className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-[var(--v2-line)] p-2 text-start">
                <img src={poll.heroImage} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <span className="min-w-0 flex-1"><span className="block text-[9px] font-extrabold uppercase tracking-wide text-[var(--v2-accent)]">{lang === 'ar' ? poll.category.ar : poll.category.en}</span><span className="mt-1 block text-xs font-bold leading-snug">{lang === 'ar' ? poll.question.ar : poll.question.en}</span></span>
                <ChevronRight className="v2-rtl-flip h-4 w-4 text-[var(--v2-muted)]" />
              </Button>
            ))}
            {searchResults.length === 0 && <p className="py-8 text-center text-xs text-[var(--v2-muted)]">{t('No questions match that search.')}</p>}
          </div>
        </PreviewSheet>
      )}


      {sheet === 'credits' && (
        <PreviewSheet title={t('Ask credits')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <div className="rounded-[22px] bg-[var(--v2-accent-soft)] p-5 text-center"><Coins className="mx-auto h-7 w-7 text-[var(--v2-accent)]" /><p className="mb-0 mt-2 font-display text-4xl font-bold text-[var(--v2-accent)]">{credits}</p></div>
          <h3 className="mb-1 mt-5 text-sm font-extrabold">{t('Participation loop')}</h3>

          <div className="mt-4 grid grid-cols-2 gap-2"><Button onClick={() => navigate('/rewards')} className="min-h-11 rounded-xl bg-[var(--v2-accent)] text-[var(--v2-on-accent)]">{t('Rewards')}</Button><Button onClick={() => navigate('/taste-profile')} className="min-h-11 rounded-xl bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]">{t('Taste Profile')}</Button></div>
        </PreviewSheet>
      )}

      {sheet === 'join' && (
        <PreviewSheet title={t('Join Versa')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <p className="m-0 text-sm leading-relaxed text-[var(--v2-muted)]">{t('Create an account to save your taste, credits and place in the conversation.')}</p>
          <p className="text-xs leading-relaxed text-[var(--v2-muted)]">{t('Create an account to save your taste, credits and place in the conversation.')}</p>
          <Button type="button" onClick={() => navigate('/auth')} className="mt-4 min-h-12 w-full rounded-2xl bg-[var(--v2-accent)] text-sm font-extrabold text-[var(--v2-on-accent)]">{t('Go to sign up')}</Button>
        </PreviewSheet>
      )}
    </div>
  );
}
