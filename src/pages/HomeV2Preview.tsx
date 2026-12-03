import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Bell, Camera, Check, ChevronRight, Coins, Home, LayoutGrid, MessageCircle,
  RotateCcw, Search, ShieldCheck, Sparkles, User, Users,
} from 'lucide-react';
import { translate } from '@/lib/i18n';
import PreviewCard from '@/components/home-v2-preview/PreviewCard';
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
    toast.success(t('+1 Ask credit · preview only'));
  }, [votes, scenario, t]);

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
      <div className="sticky top-0 z-40 flex min-h-[38px] items-center gap-1.5 overflow-x-auto bg-[var(--v2-ink)] px-2.5 py-1 text-[var(--v2-on-accent)] v2-no-scrollbar">
        <span className="h-1.5 w-1.5 flex-none rounded-full bg-[var(--v2-accent)]" />
        <span className="whitespace-nowrap text-[10px] font-extrabold uppercase tracking-wide">{t('Interactive preview')}</span>
        <div className="flex flex-none rounded-full bg-[var(--v2-on-accent)]/10 p-0.5" aria-label="Accent color">
          {(['blue', 'red'] as Accent[]).map((color) => (
            <button key={color} type="button" data-active={accent === color} onClick={() => setAccent(color)}
              className={`min-h-7 rounded-full px-2.5 text-[10px] font-bold ${accent === color ? 'bg-[var(--v2-surface)] text-[var(--v2-ink)]' : 'text-[var(--v2-on-accent)]'}`}>
              {t(color === 'blue' ? 'Blue' : 'Red')}
            </button>
          ))}
        </div>
        <select aria-label={t('Guest')} value={scenario} onChange={(event) => { const next = event.target.value as Scenario; setScenario(next); resetPreview(next); }}
          className="min-h-8 flex-none rounded-full border border-[var(--v2-on-accent)]/20 bg-[var(--v2-ink)] px-2 text-[10px] text-[var(--v2-on-accent)]">
          <option value="member">{t('Member')}</option>
          <option value="first">{t('First time')}</option>
          <option value="guest">{t('Guest')}</option>
        </select>
        <span className="min-w-1 flex-1" />
        <button type="button" onClick={() => setLang(isRTL ? 'en' : 'ar')} className="grid h-8 min-w-9 flex-none place-items-center rounded-full border border-[var(--v2-on-accent)]/20 px-2 text-[10px] font-extrabold" aria-label="Language">
          {isRTL ? 'EN' : 'ع'}
        </button>
        <button type="button" onClick={() => resetPreview()} aria-label={t('Reset preview')} className="grid h-8 w-8 flex-none place-items-center rounded-full border border-[var(--v2-on-accent)]/20"><RotateCcw className="h-3.5 w-3.5" /></button>
      </div>

      <main className="mx-auto w-full max-w-[720px]">
        <header className="flex min-h-[58px] items-center gap-1 border-b border-[var(--v2-line)] bg-[var(--v2-surface)] px-3.5 py-2">
          <div className="font-display text-[26px] font-bold leading-none tracking-[-.055em] text-[var(--v2-accent)]">VERSA</div>
          <span className="flex-1" />
          <button type="button" onClick={() => setSheet('search')} aria-label={t('Search content')} className="grid h-11 w-11 place-items-center rounded-full text-[var(--v2-ink)] hover:bg-[var(--v2-accent-soft)]"><Search className="h-5 w-5" /></button>
          <button key={credits} type="button" onClick={() => setSheet('credits')} className="v2-credit-pulse flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--v2-accent-soft)] px-3 text-xs font-extrabold text-[var(--v2-accent)]" aria-label={t('Ask credits')}><Coins className="h-4 w-4" />{credits}</button>
          <button type="button" onClick={() => navigate('/notifications')} aria-label={t('Notifications')} className="relative grid h-11 w-11 place-items-center rounded-full text-[var(--v2-ink)] hover:bg-[var(--v2-accent-soft)]"><Bell className="h-5 w-5" /><span className="absolute right-2.5 top-2 h-1.5 w-1.5 rounded-full bg-[var(--v2-live)]" /></button>
        </header>

        <nav aria-label="Discovery" className="grid grid-cols-4 border-b border-[var(--v2-line)] bg-[var(--v2-surface)] px-2">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} data-active={activeTab === tab.id}
              className={`relative min-h-11 px-1 text-xs font-bold ${activeTab === tab.id ? 'text-[var(--v2-accent)]' : 'text-[var(--v2-muted)]'}`}>
              {t(tab.label)}
              {activeTab === tab.id && <span className="absolute inset-x-[22%] bottom-0 h-[3px] rounded-t-full bg-[var(--v2-accent)]" />}
            </button>
          ))}
        </nav>

        <section aria-label={t('Daily Pulse')} className="v2-no-scrollbar flex gap-3.5 overflow-x-auto bg-[var(--v2-surface)] px-4 pb-2.5 pt-3">
          {previewStories.map((story, index) => (
            <button key={story.id} type="button" onClick={() => setStoryId(story.id)} className="w-[62px] flex-none text-center">
              <span className={`mx-auto mb-1 block h-[58px] w-[58px] rounded-full p-0.5 ${index % 2 ? 'bg-[var(--v2-gold)]' : 'bg-[var(--v2-accent)]'}`}>
                <img src={story.image} alt="" className="h-full w-full rounded-full border-2 border-[var(--v2-surface)] object-cover" />
              </span>
              <span className="block truncate text-[10px] font-semibold">{lang === 'ar' ? story.label.ar : story.label.en}</span>
            </button>
          ))}
        </section>

        <div className="px-3 pb-6 pt-3">
          <button type="button" onClick={() => navigate('/ask')} className="flex min-h-[68px] w-full items-center gap-3 rounded-[18px] border border-[var(--v2-line)] bg-[var(--v2-accent-softer)] p-3 text-start">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-[14px] bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Sparkles className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-extrabold text-[var(--v2-accent)]">{t('Ask Versa')}</span>
              <span className="block font-display text-base font-bold leading-tight">{t('What do you want to know today?')}</span>
              <span className="mt-0.5 block text-[10px] text-[var(--v2-muted)]">{t('Real opinions. Collective intelligence.')}</span>
            </span>
            <ChevronRight className="v2-rtl-flip h-5 w-5 flex-none text-[var(--v2-accent)]" />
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
            <section className="mt-4" aria-labelledby="daily-drop-heading">
              <div className="mb-2 flex items-end justify-between gap-3 px-0.5">
                <div><h1 id="daily-drop-heading" className="m-0 font-display text-xl font-bold tracking-[-.035em]">{t('Today’s Drop')}</h1><p className="mb-0 mt-1 text-[11px] text-[var(--v2-muted)]">{t('Your daily questions, freshly curated.')}</p></div>
                <span className="whitespace-nowrap text-[10px] text-[var(--v2-muted)]">{t('{done} of {total} completed', { done: completedDrops, total: 5 })}</span>
              </div>
              <div className="mb-2.5 grid grid-cols-5 gap-1.5" aria-label={t('{done} of {total} completed', { done: completedDrops, total: 5 })}>
                {dailyDropPolls.map((poll) => <span key={poll.id} className={`h-1 rounded-full ${votes[poll.id] ? 'bg-[var(--v2-accent)]' : 'bg-[var(--v2-line)]'}`} />)}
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

          <section className={`mt-5 grid gap-4 ${activeTab === 'for-you' ? '' : ''}`} aria-label={t('Curated for your world')}>
            <div className="px-0.5"><h2 className="m-0 font-display text-xl font-bold tracking-[-.035em]">{t('Curated for your world')}</h2><p className="mb-0 mt-1 text-[11px] text-[var(--v2-muted)]">{t('Useful decisions, not just another feed.')}</p></div>
            {feed.map((poll) => renderCard(poll))}
          </section>

          <footer>
            <div className="mt-6 rounded-[18px] border border-[var(--v2-line)] bg-[var(--v2-surface)] p-3.5">
              <p className="m-0 flex items-center gap-2 text-[11px] font-extrabold"><ShieldCheck className="h-4 w-4 text-[var(--v2-accent)]" />{t('Nothing is saved')}</p>
              <p className="mb-0 mt-1.5 text-[10px] leading-relaxed text-[var(--v2-muted)]">{t('Admin-only interactive concept. All votes, credits, stories, counts and insights on this screen are simulated locally.')}</p>
              <button type="button" onClick={() => navigate('/home')} className="mt-2 min-h-9 p-0 text-[11px] font-extrabold text-[var(--v2-accent)]">{t('Back to production Home')}</button>
            </div>
            <details className="mt-3 rounded-[18px] border border-[var(--v2-line)] bg-[var(--v2-surface)] px-3.5">
              <summary className="cursor-pointer py-3.5 text-[11px] font-extrabold">{t('Pre-launch technical priorities')}</summary>
              <p className="m-0 text-[10px] text-[var(--v2-muted)]">{t('Recorded separately — no backend changes are part of this preview.')}</p>
              <ul className="mb-3 mt-2 ps-5 text-[10px] leading-relaxed text-[var(--v2-muted)]">{priorities.map((priority) => <li key={priority}>{t(priority)}</li>)}</ul>
            </details>
          </footer>
        </div>
      </main>

      <nav aria-label="Main" className="fixed bottom-0 left-1/2 z-40 grid min-h-[70px] w-full max-w-[720px] -translate-x-1/2 grid-cols-5 border-t border-[var(--v2-line)] bg-[var(--v2-surface)]/95 px-2 pb-[calc(.375rem+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="flex min-h-[54px] flex-col items-center justify-center gap-1 text-[9px] font-bold text-[var(--v2-accent)]"><Home className="h-5 w-5" />{t('Home')}</button>
        <button type="button" onClick={openCategories} className="flex min-h-[54px] flex-col items-center justify-center gap-1 text-[9px] font-bold text-[var(--v2-muted)]"><LayoutGrid className="h-5 w-5" />{t('Categories')}</button>
        <button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/live-ask/new')} className="flex min-h-[54px] flex-col items-center justify-center gap-0 text-[9px] font-bold text-[var(--v2-muted)]"><span className="-mt-5 grid h-12 w-12 place-items-center rounded-full bg-[var(--v2-accent)] text-[var(--v2-on-accent)] shadow-lg"><Camera className="h-5 w-5" /></span>{t('Live Ask')}</button>
        <button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/messages')} className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 text-[9px] font-bold text-[var(--v2-muted)]"><MessageCircle className="h-5 w-5" /><span className="absolute right-[calc(50%-14px)] top-1 h-1.5 w-1.5 rounded-full bg-[var(--v2-live)]" />{t('Inbox')}</button>
        <button type="button" onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/profile')} className="flex min-h-[54px] flex-col items-center justify-center gap-1 text-[9px] font-bold text-[var(--v2-muted)]"><User className="h-5 w-5" />{t('Profile')}</button>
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
