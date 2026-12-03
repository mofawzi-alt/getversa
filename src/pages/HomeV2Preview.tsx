import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Bell, Camera, Check, ChevronRight, Coins, Home, LayoutGrid, MessageCircle,
  RotateCcw, Search, Settings2, ShieldCheck, Sparkles, User, Users,
} from 'lucide-react';
import { translate } from '@/lib/i18n';
import PreviewCard from '@/components/home-v2-preview/PreviewCard';
import EditorialStrip from '@/components/home-v2-preview/EditorialStrip';
import { ImmersiveViewer, PreviewSheet, StoryViewer } from '@/components/home-v2-preview/PreviewOverlays';
import {
  dailyDropPolls, previewPolls, previewStories,
  type PreviewLanguage, type PreviewPoll, type PreviewTab,
} from '@/components/home-v2-preview/previewData';
import '@/components/home-v2-preview/home-v2-preview.css';

type Accent = 'blue' | 'red';
type Scenario = 'member' | 'first' | 'guest';
type Sheet = 'search' | 'credits' | 'join' | null;
type Choice = 'A' | 'B';

const tabs: { id: PreviewTab; label: string }[] = [
  { id: 'for-you', label: 'For You' },
  { id: 'trending', label: 'Trending' },
  { id: 'local', label: 'Local' },
  { id: 'following', label: 'Following' },
];

const priorities = [
  'Exclude synthetic votes from genuine opinion evidence',
  'Recover credits safely after failed AI generation',
  'Reduce Live Ask onboarding friction safely',
  'Allow legitimate consumer product photography',
  'Avoid misleading broad-category Ask fallbacks',
  'Set stronger demographic evidence thresholds',
  'Respect Cairo daylight-saving changes in scheduling',
];

export default function HomeV2Preview() {
  const navigate = useNavigate();
  const [lang, setLang] = useState<PreviewLanguage>('en');
  const [accent, setAccent] = useState<Accent>('blue');
  const [scenario, setScenario] = useState<Scenario>('member');
  const [activeTab, setActiveTab] = useState<PreviewTab>('for-you');
  const [votes, setVotes] = useState<Record<string, Choice>>({});
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [dropIndex, setDropIndex] = useState(0);
  const [credits, setCredits] = useState(24);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [storyId, setStoryId] = useState<string | null>(null);
  const [immersive, setImmersive] = useState(false);
  const [query, setQuery] = useState('');
  const [controlsOpen, setControlsOpen] = useState(false);
  const [creditBump, setCreditBump] = useState(0);
  const savedScroll = useRef(0);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(key, lang, vars), [lang]);
  const isRTL = lang === 'ar';
  const currentDrop = dailyDropPolls[dropIndex];
  const completedDrops = dailyDropPolls.filter((poll) => votes[poll.id]).length;
  const activeStory = previewStories.find((story) => story.id === storyId);
  const overlayOpen = Boolean(sheet || activeStory || immersive);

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

  const resetPreview = useCallback((nextScenario: Scenario = scenario) => {
    setVotes({});
    setRevealed(new Set());
    setSkipped(new Set());
    setDropIndex(0);
    setCredits(nextScenario === 'member' ? 24 : 0);
    setQuery('');
    setSheet(null);
    setStoryId(null);
    setImmersive(false);
    setActiveTab('for-you');
  }, [scenario]);

  const handleVote = useCallback((pollId: string, choice: Choice) => {
    if (votes[pollId]) return;
    if (scenario === 'guest' && Object.keys(votes).length >= 3) {
      setSheet('join');
      return;
    }
    setVotes((current) => ({ ...current, [pollId]: choice }));
    setRevealed((current) => new Set(current).add(pollId));
    setCredits((current) => current + 1);
    setCreditBump((n) => n + 1);
  }, [votes, scenario]);

  useEffect(() => {
    if (!creditBump) return;
    const timer = window.setTimeout(() => setCreditBump(0), 1800);
    return () => window.clearTimeout(timer);
  }, [creditBump]);

  const handleSkip = useCallback((pollId: string) => {
    if (currentDrop?.id === pollId) {
      setDropIndex((index) => Math.min(index + 1, dailyDropPolls.length));
    } else {
      setSkipped((current) => new Set(current).add(pollId));
    }
    toast(t('Skipped — no vote recorded'));
  }, [currentDrop, t]);

  const handleReveal = useCallback((pollId: string) => {
    setRevealed((current) => new Set(current).add(pollId));
    toast(t('Results opened — no vote or credit recorded'));
  }, [t]);

  const nextDrop = useCallback(() => {
    setDropIndex((index) => Math.min(index + 1, dailyDropPolls.length));
  }, []);

  const feed = useMemo(() => previewPolls.filter((poll) => {
    if (skipped.has(poll.id)) return false;
    if (activeTab === 'for-you') return poll.dropOrder === undefined;
    return poll.tabs.includes(activeTab);
  }), [activeTab, skipped]);

  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return previewPolls;
    return previewPolls.filter((poll) => [poll.question, poll.category, poll.optionA, poll.optionB]
      .some((value) => `${value.en} ${value.ar}`.toLowerCase().includes(normalized)));
  }, [query]);

  const openSearchResult = (poll: PreviewPoll) => {
    setSheet(null);
    setQuery('');
    setSkipped((current) => {
      const next = new Set(current);
      next.delete(poll.id);
      return next;
    });
    setActiveTab('for-you');
    if (poll.dropOrder !== undefined) setDropIndex(poll.dropOrder);
    window.setTimeout(() => document.getElementById(`preview-${poll.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
  };

  const openCategories = () => {
    navigate('/home');
    window.setTimeout(() => window.dispatchEvent(new CustomEvent('versa:open-categories')), 60);
  };

  const renderCard = (poll: PreviewPoll, isDrop = false) => (
    <PreviewCard
      key={poll.id}
      poll={poll}
      lang={lang}
      t={t}
      choice={votes[poll.id]}
      revealed={revealed.has(poll.id)}
      isDrop={isDrop}
      onVote={handleVote}
      onSkip={handleSkip}
      onReveal={handleReveal}
      onNext={isDrop ? nextDrop : undefined}
      onImmersive={() => setImmersive(true)}
    />
  );

  return (
    <div className="home-v2-preview" data-accent={accent} dir={isRTL ? 'rtl' : 'ltr'} lang={lang}>
      <div className="fixed top-[calc(46px+env(safe-area-inset-top))] end-3 z-50 flex flex-col-reverse items-end gap-2">
        {controlsOpen && (
          <div role="dialog" aria-label={t('Interactive preview')} className="w-[236px] rounded-2xl bg-[var(--v2-ink)] p-3 text-[var(--v2-on-accent)] shadow-2xl">
            <p className="m-0 mb-2 text-[10px] font-extrabold uppercase tracking-wide opacity-70">{t('Interactive preview')}</p>
            <div className="mb-2 flex rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.1)] p-0.5" aria-label="Accent color">
              {(['blue', 'red'] as Accent[]).map((color) => (
                <button key={color} type="button" data-active={accent === color} onClick={() => setAccent(color)}
                  className={`min-h-8 flex-1 rounded-full text-[11px] font-bold ${accent === color ? 'bg-[var(--v2-surface)] text-[var(--v2-ink)]' : 'text-[var(--v2-on-accent)]'}`}>
                  {t(color === 'blue' ? 'Blue' : 'Red')}
                </button>
              ))}
            </div>
            <select aria-label={t('Guest')} value={scenario} onChange={(event) => { const next = event.target.value as Scenario; setScenario(next); resetPreview(next); }}
              className="mb-2 min-h-9 w-full rounded-full border border-[rgb(var(--v2-on-accent-rgb)/0.2)] bg-[var(--v2-ink)] px-3 text-[11px] text-[var(--v2-on-accent)]">
              <option value="member">{t('Member')}</option>
              <option value="first">{t('First time')}</option>
              <option value="guest">{t('Guest')}</option>
            </select>
            <div className="flex gap-2">
              <button type="button" onClick={() => setLang(isRTL ? 'en' : 'ar')} className="min-h-9 flex-1 rounded-full border border-[rgb(var(--v2-on-accent-rgb)/0.2)] text-[11px] font-extrabold" aria-label="Language">{isRTL ? 'English' : 'العربية'}</button>
              <button type="button" onClick={() => resetPreview()} aria-label={t('Reset preview')} className="grid h-9 w-9 place-items-center rounded-full border border-[rgb(var(--v2-on-accent-rgb)/0.2)]"><RotateCcw className="h-3.5 w-3.5" /></button>
            </div>
            <div className="mt-3 border-t border-[rgb(var(--v2-on-accent-rgb)/0.15)] pt-2.5 text-[10px] leading-relaxed">
              <p className="m-0 flex items-center gap-1.5 font-extrabold"><ShieldCheck className="h-3.5 w-3.5" />{t('Nothing is saved')}</p>
              <p className="mb-0 mt-1 opacity-70">{t('Admin-only interactive concept. All votes, credits, stories, counts and insights on this screen are simulated locally.')}</p>
              <details className="mt-2"><summary className="cursor-pointer font-extrabold">{t('Pre-launch technical priorities')}</summary>
                <ul className="mb-0 mt-1 max-h-32 overflow-y-auto ps-4 opacity-70">{priorities.map((priority) => <li key={priority}>{t(priority)}</li>)}</ul>
              </details>
              <button type="button" onClick={() => navigate('/home')} className="mt-2 min-h-8 font-extrabold underline">{t('Back to production Home')}</button>
            </div>
          </div>
        )}
        <button type="button" onClick={() => setControlsOpen((v) => !v)} aria-expanded={controlsOpen} aria-label={t('Interactive preview')}
          className="grid h-8 w-8 place-items-center rounded-full bg-[var(--v2-ink)] text-[var(--v2-on-accent)] shadow-md"><Settings2 className="h-4 w-4" /></button>
      </div>

      <main className="mx-auto w-full max-w-[720px]">
        <div className="v2-glass sticky top-0 z-40 border-b border-[var(--v2-line)] pt-[env(safe-area-inset-top)]">
          <header className="flex h-[46px] items-center gap-2 px-4">
            <div className="font-display text-[22px] font-extrabold leading-none tracking-[-.06em] text-[var(--v2-accent)]">VERSA</div>
            <button type="button" onClick={() => setSheet('search')} aria-label={t('Search content')}
              className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-[var(--v2-canvas)] px-3 text-[12px] text-[var(--v2-subtle)] ring-1 ring-[var(--v2-line)]">
              <Search className="h-4 w-4 flex-none" /><span className="truncate">{t('Search content')}</span>
            </button>
            <div className="relative flex-none">
              <button key={credits} type="button" onClick={() => setSheet('credits')} className="v2-credit-pulse flex h-9 items-center gap-1 rounded-full bg-[var(--v2-accent-soft)] px-2.5 text-[12px] font-extrabold text-[var(--v2-accent)]" aria-label={t('Ask credits')}><Coins className="h-4 w-4" />{credits}</button>
              {creditBump > 0 && <span key={creditBump} role="status" className="v2-credit-chip pointer-events-none absolute end-full top-1/2 z-50 me-1.5 whitespace-nowrap rounded-full bg-[var(--v2-ink)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--v2-on-accent)]">{t('+1 credit')}</span>}
            </div>
            <button type="button" onClick={() => navigate('/notifications')} aria-label={t('Notifications')} className="relative grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--v2-ink)]"><Bell className="h-5 w-5" /><span className="absolute end-2 top-1.5 h-2 w-2 rounded-full border-2 border-[var(--v2-surface)] bg-[var(--v2-live)]" /></button>
          </header>
          <nav aria-label="Discovery" className="v2-no-scrollbar flex gap-1.5 overflow-x-auto pb-1.5 pe-14 ps-4">
            {tabs.map((tab) => (
              <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} data-active={activeTab === tab.id}
                className={`h-7 flex-none rounded-full px-3.5 text-[12px] font-bold transition-colors ${activeTab === tab.id ? 'bg-[var(--v2-ink)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-canvas)] text-[var(--v2-muted)] ring-1 ring-[var(--v2-line)]'}`}>
                {t(tab.label)}
              </button>
            ))}
          </nav>
        </div>

        <section aria-label={t('Daily Pulse')} className="v2-no-scrollbar flex gap-3 overflow-x-auto bg-[var(--v2-surface)] px-4 pb-1.5 pt-2">
          {previewStories.map((story, index) => (
            <button key={story.id} type="button" onClick={() => setStoryId(story.id)} className="w-[60px] flex-none text-center">
              <span className={`relative mx-auto mb-1 block h-[52px] w-[52px] rounded-full p-[2.5px] ${index > 2 ? 'v2-ring-seen' : 'v2-ring'}`}>
                <span className="block h-full w-full overflow-hidden rounded-full border-[2.5px] border-[var(--v2-surface)] bg-[var(--v2-line)]">
                  <img src={story.image} alt="" className="h-full w-full object-cover" />
                </span>
                {story.id.includes('live') && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border-2 border-[var(--v2-surface)] bg-[var(--v2-live)] px-1.5 text-[8px] font-extrabold leading-[14px] text-[var(--v2-on-accent)]">LIVE</span>}
              </span>
              <span className="block text-[10px] font-semibold leading-[1.15] text-[var(--v2-ink)]">{lang === 'ar' ? story.label.ar : story.label.en}</span>
            </button>
          ))}
        </section>

        <div className="px-3 pb-[calc(96px+env(safe-area-inset-bottom))] pt-1.5">
          <button type="button" onClick={() => navigate('/ask')} className="v2-accent-gradient flex w-full items-center gap-2.5 rounded-[18px] px-3 py-2 text-start text-[var(--v2-on-accent)] shadow-lg">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-[11px] bg-[rgb(var(--v2-on-accent-rgb)/0.18)]"><Sparkles className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-wider opacity-80">{t('Ask Versa')}</span>
              <span className="block font-display text-[15px] font-bold leading-tight">{t('What do you want to know today?')}</span>
            </span>
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[var(--v2-surface)] text-[var(--v2-accent)]"><ChevronRight className="v2-rtl-flip h-4 w-4" /></span>
          </button>

          {scenario === 'first' && (
            <div className="mt-2.5 flex items-center gap-2.5 rounded-2xl border border-[var(--v2-line)] bg-[var(--v2-surface)] p-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Sparkles className="h-4 w-4" /></span>
              <div><p className="m-0 text-xs font-extrabold">{t('Vote to reveal the crowd')}</p><p className="mb-0 mt-1 text-[10px] text-[var(--v2-muted)]">{t('Tap an option. Results appear instantly.')}</p></div>
            </div>
          )}
          {scenario === 'guest' && (
            <div className="mt-2.5 flex items-center gap-2.5 rounded-2xl border border-[var(--v2-line)] bg-[var(--v2-surface)] p-3">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Users className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1"><p className="m-0 text-xs font-extrabold">{t('Join Versa to keep your taste and credits')}</p><p className="mb-0 mt-1 text-[10px] leading-relaxed text-[var(--v2-muted)]">{t('This is a simulated guest state. No account or vote is created.')}</p></div>
              <button type="button" onClick={() => setSheet('join')} className="min-h-10 rounded-xl bg-[var(--v2-accent)] px-3 text-[11px] font-extrabold text-[var(--v2-on-accent)]">{t('Join')}</button>
            </div>
          )}

          {activeTab === 'for-you' && (
            <section className="mt-2.5" aria-labelledby="daily-drop-heading">
              <div className="mb-1.5 flex items-center justify-between gap-3 px-0.5">
                <h1 id="daily-drop-heading" className="m-0 flex items-center gap-2 font-display text-[17px] font-bold tracking-[-.03em]"><span className="h-2 w-2 animate-pulse rounded-full bg-[var(--v2-live)]" />{t('Today’s Drop')}</h1>
                <span className="whitespace-nowrap rounded-full bg-[var(--v2-accent-soft)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--v2-accent)]">{t('{done} of {total} completed', { done: completedDrops, total: 5 })}</span>
              </div>
              <div className="mb-2 grid grid-cols-5 gap-1" aria-label={t('{done} of {total} completed', { done: completedDrops, total: 5 })}>
                {dailyDropPolls.map((poll, index) => <span key={poll.id} className={`h-1.5 rounded-full transition-colors ${votes[poll.id] ? 'v2-accent-gradient' : index === dropIndex ? 'bg-[var(--v2-accent-soft)] ring-1 ring-[var(--v2-accent)]' : 'bg-[var(--v2-line)]'}`} />)}
              </div>

              {completedDrops === dailyDropPolls.length && (
                <div className="mb-3 flex items-center gap-3 rounded-[20px] border border-[var(--v2-line)] bg-[var(--v2-accent-soft)] p-4">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--v2-accent)] text-[var(--v2-on-accent)]"><Check className="h-5 w-5" /></span>
                  <div className="flex-1"><h2 className="m-0 font-display text-base font-bold">{t('Daily Drop complete')}</h2><p className="mb-0 mt-1 text-[11px] text-[var(--v2-muted)]">{t('Five local decisions, one useful daily ritual.')}</p></div>
                </div>
              )}

              {currentDrop ? renderCard(currentDrop, true) : (
                <div className="rounded-[24px] border border-[var(--v2-line)] bg-[var(--v2-surface)] p-6 text-center">
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Check className="h-6 w-6" /></span>
                  <h2 className="mb-1 mt-3 font-display text-xl font-bold">{completedDrops === 5 ? t('Daily Drop complete') : t('You’ve seen today’s five questions')}</h2>
                  <p className="text-xs text-[var(--v2-muted)]">{t('Keep discovering')}</p>
                  <button type="button" onClick={() => setDropIndex(0)} className="mt-3 min-h-11 rounded-xl bg-[var(--v2-accent)] px-4 text-xs font-extrabold text-[var(--v2-on-accent)]">{t('Review the drop')}</button>
                </div>
              )}
            </section>
          )}

          <section className={`mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 ${activeTab === 'for-you' ? '' : ''}`} aria-label={t('Curated for your world')}>
            <div className="px-0.5"><h2 className="m-0 font-display text-xl font-bold tracking-[-.035em]">{t('Curated for your world')}</h2><p className="mb-0 mt-0.5 text-[10px] font-semibold text-[var(--v2-subtle)]">{t('Simulated preview data')}</p></div>
            {feed.map((poll, index) => (
              <div key={poll.id} className="contents">
                {renderCard(poll)}
                {index === 1 && <EditorialStrip lang={lang} t={t} includePersonal={scenario !== 'guest'} onOpen={openSearchResult} />}
              </div>
            ))}
          </section>

        </div>
      </main>

      <nav aria-label="Main" className="v2-glass fixed bottom-0 left-1/2 z-40 grid w-full max-w-[720px] -translate-x-1/2 grid-cols-5 items-end border-t border-[var(--v2-line)] px-2 pb-[calc(.25rem+env(safe-area-inset-bottom))] pt-1">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-extrabold text-[var(--v2-accent)]"><Home className="h-[22px] w-[22px]" strokeWidth={2.4} />{t('Home')}</button>
        <button type="button" onClick={openCategories} className="flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><LayoutGrid className="h-5 w-5" />{t('Categories')}</button>
        <button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/live-ask/new')} className="flex min-h-[52px] flex-col items-center justify-end gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><span className="v2-accent-gradient v2-fab-shadow -mt-6 grid h-[54px] w-[54px] place-items-center rounded-full border-4 border-[var(--v2-surface)] text-[var(--v2-on-accent)]"><Camera className="h-6 w-6" /></span>{t('Live Ask')}</button>
        <button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/messages')} className="relative flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><MessageCircle className="h-5 w-5" /><span className="absolute right-[calc(50%-14px)] top-1 h-1.5 w-1.5 rounded-full bg-[var(--v2-live)]" />{t('Inbox')}</button>
        <button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/profile')} className="flex min-h-[52px] flex-col items-center justify-center gap-1 text-[10px] font-semibold text-[var(--v2-muted)]"><User className="h-5 w-5" />{t('Profile')}</button>
      </nav>

      {activeStory && <StoryViewer story={activeStory} onClose={() => setStoryId(null)} lang={lang} accent={accent} t={t} />}
      {immersive && <ImmersiveViewer lang={lang} accent={accent} t={t} votes={votes} revealed={revealed} onVote={handleVote} onSkip={handleSkip} onReveal={handleReveal} onClose={() => setImmersive(false)} />}

      {sheet === 'search' && (
        <PreviewSheet title={t('Search this preview')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-[var(--v2-line)] bg-[var(--v2-canvas)] px-3">
            <Search className="h-4 w-4 text-[var(--v2-muted)]" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Try “gold”, “Cairo”, or “phones”')} className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[var(--v2-ink)] outline-none" />
          </label>
          <div className="mt-3 grid gap-2">
            {searchResults.map((poll) => (
              <button key={poll.id} type="button" onClick={() => openSearchResult(poll)} className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-[var(--v2-line)] p-2 text-start">
                <img src={poll.heroImage} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <span className="min-w-0 flex-1"><span className="block text-[9px] font-extrabold uppercase tracking-wide text-[var(--v2-accent)]">{lang === 'ar' ? poll.category.ar : poll.category.en}</span><span className="mt-1 block text-xs font-bold leading-snug">{lang === 'ar' ? poll.question.ar : poll.question.en}</span></span>
                <ChevronRight className="v2-rtl-flip h-4 w-4 text-[var(--v2-muted)]" />
              </button>
            ))}
            {searchResults.length === 0 && <p className="py-8 text-center text-xs text-[var(--v2-muted)]">{t('No preview questions match that search.')}</p>}
          </div>
        </PreviewSheet>
      )}

      {sheet === 'credits' && (
        <PreviewSheet title={t('Your preview credits')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <div className="rounded-[22px] bg-[var(--v2-accent-soft)] p-5 text-center"><Coins className="mx-auto h-7 w-7 text-[var(--v2-accent)]" /><p className="mb-0 mt-2 font-display text-4xl font-bold text-[var(--v2-accent)]">{credits}</p><p className="mb-0 mt-1 text-xs text-[var(--v2-muted)]">{t('Ask credits')}</p></div>
          <h3 className="mb-1 mt-5 text-sm font-extrabold">{t('Participation loop')}</h3>
          <p className="m-0 text-xs leading-relaxed text-[var(--v2-muted)]">{t('Vote, reveal collective results, then use credits to ask Versa. This demonstration never changes your real balance.')}</p>
        </PreviewSheet>
      )}

      {sheet === 'join' && (
        <PreviewSheet title={t('Guest preview')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <p className="m-0 text-sm leading-relaxed text-[var(--v2-muted)]">{t('Create an account to save your taste, credits and place in the conversation.')}</p>
          <p className="text-xs leading-relaxed text-[var(--v2-muted)]">{t('This is a simulated guest state. No account or vote is created.')}</p>
          <button type="button" onClick={() => navigate('/auth')} className="mt-4 min-h-12 w-full rounded-2xl bg-[var(--v2-accent)] text-sm font-extrabold text-[var(--v2-on-accent)]">{t('Go to sign up')}</button>
        </PreviewSheet>
      )}
    </div>
  );
}
