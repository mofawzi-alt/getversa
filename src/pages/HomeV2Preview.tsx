import VersaLogo from '@/components/VersaLogo';
import PullToRefresh from '@/components/layout/PullToRefresh';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Bell, Camera, Check, ChevronRight, Coins, Home, LayoutGrid, MessageCircle,
  RotateCcw, Search, Settings2, ShieldCheck, Sparkles, User, Users, X,
} from 'lucide-react';
import { useT } from '@/hooks/useT';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import Button from '@/components/home-v2-preview/PreviewButton';
import { useHomeV2Integration } from '@/components/home-v2-preview/useHomeV2Integration';
import { dropProgress, nextDropAt, variedCategoryOrder } from '@/components/home-v2-preview/previewState';
import { useEditorialStories } from '@/hooks/useEditorialStories';
import { useConversations } from '@/hooks/useMessages';
import { useQuery as useUnreadQuery, useQueryClient } from '@tanstack/react-query';
import { supabase as unreadClient } from '@/integrations/supabase/client';
import EditorialStoryViewer from '@/components/pulse/EditorialStoryViewer';
import { useUserStories } from '@/hooks/useUserStories';
import UserStoryViewer from '@/components/stories/UserStoryViewer';
import PreviewCard from '@/components/home-v2-preview/PreviewCard';
import FeedImage from '@/components/home-v2-preview/FeedImage';
import EditorialStrip from '@/components/home-v2-preview/EditorialStrip';
import BrandPackBanner from '@/components/home/BrandPackBanner';
import { ImmersiveViewer, PreviewSheet, StoryViewer, type PreviewStory } from '@/components/home-v2-preview/PreviewOverlays';
import { guessOutcome, storyBody, storyAnswered, storyCircles, type StoryCircleId } from '@/components/home-v2-preview/previewStories';
import { pickResult } from '@/lib/pickResult';
import {
  previewStories,
  type PreviewFormat, type PreviewPoll, type PreviewTab,
} from '@/components/home-v2-preview/previewData';
import '@/components/home-v2-preview/home-v2-preview.css';
import { VERSA_CATEGORIES, mapToVersaCategory } from '@/lib/categoryMeta';
import { nearResultFirst } from '@/lib/feedPriority';
import { planCarousels, withCarousels, type CarouselPlan } from '@/lib/feedCarousels';
import { extendSession, sessionComplete } from '@/lib/feedSession';
import { arrangeFresh, nothingNew, NO_RESULT, resultState, shouldAutoRefresh } from '@/lib/feedFreshness';
import { useDwellTracker } from '@/hooks/useDwellTracker';
import { FEED_PAGE_SIZE } from '@/hooks/useLiveDebateFeed';
import { hapticLight } from '@/lib/haptics';
import { Capacitor } from '@capacitor/core';
import { isHomeVideoTest } from '@/lib/homeVideoTest';
import { isVideoPoll, placeVideoEntries, placeVideoItems } from '@/lib/videoFeed';
import { useVideoFeedRotation } from '@/hooks/useVideoFeedRotation';
import { shareOrigin } from '@/lib/sharePreview';
import PollCarousel from '@/components/home-v2-preview/PollCarousel';
import InsightCard, { insightReady } from '@/components/home-v2-preview/InsightCard';
import { chooseInsights, withInsights } from '@/lib/feedInsights';
import { followedRepostsFirst, placeReposts, repostIsNews, repostLabel } from '@/lib/feedReposts';
import { useRepostActivity } from '@/hooks/useRepostActivity';
import { mixLayouts } from '@/lib/cardTemplates';
import { movedPastLastSlide, reachedLastSlide, yesterdaySeenKey } from '@/lib/yesterdayResults';
import { categoryLabel } from '@/lib/pollText';
import CategoryTile from '@/components/category/CategoryTile';
import TasteRevealCinematic from '@/components/taste/TasteRevealCinematic';
import { identityEmoji, identityName, type TasteIdentity } from '@/lib/tasteIdentity';
import { leaningLine } from '@/components/taste/TasteIdentityCard';
import { claimHomeUnlockToast, collectHomeUnlockToasts, homeTasteTraitLabel, homeUnlockToastScope, mergeHomeUnlockToastScopes } from '@/lib/homeUnlockToasts';

type Accent = 'blue' | 'red';
type Sheet = 'search' | 'credits' | 'join' | 'categories' | 'ask' | null;
type Choice = 'A' | 'B';

const tabs: { id: PreviewTab; label: string }[] = [
  { id: 'for-you', label: 'For You' },
  { id: 'trending', label: 'Trending' },
  { id: 'local', label: 'Local' },
  { id: 'following', label: 'Following' },
];

const GUESS_STORAGE_KEY = 'versa:home-v2:story-guesses:v1';
/** Feed cards drawn at first and added each time the person nears the last drawn one. */
const FEED_DRAW_STEP = 10;
/** No repost activity: one shared empty set, so the feed's order is not recomputed. */
const NO_REPOSTS: Set<string> = new Set();
export default function HomeV2Preview() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isCurrentHome = pathname === '/home';
  const { user, isAdmin } = useAuth();
  const { t, lang, isRTL } = useT();
  const { setLanguage } = useLanguage();
  const [revealedIdentity, setRevealedIdentity] = useState<TasteIdentity | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const integration = useHomeV2Integration(categoryFilter, null, isCurrentHome);
  const queryClient = useQueryClient();
  const { polls, livePolls, votes, credits, dropPolls, settings, personal, fresh } = integration;
  useEffect(() => {
    if (!isCurrentHome || !user) return;
    try { mergeHomeUnlockToastScopes(localStorage, homeUnlockToastScope(), homeUnlockToastScope(user.id)); }
    catch { /* Home remains usable when device storage is unavailable. */ }
  }, [isCurrentHome, user?.id]);
  // A new load of the feed: bumping this lets the visit's order start again from the top.
  const [feedEpoch, setFeedEpoch] = useState(0);
  const [caughtUpCheck, setCaughtUpCheck] = useState(-1);
  const [caughtUp, setCaughtUp] = useState(false);
  const refreshing = useRef(false);
  const epochRef = useRef(0);
  const refreshFeed = useCallback(async (source: 'pull' | 'return') => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      if (source === 'pull') void hapticLight();
      // Seen, answered and changed results are read again, so the reload uses the freshness order.
      await fresh.refresh();
      // Reload from the first batch only; later batches load again as the person scrolls.
      queryClient.setQueryData(['live-debate-feed-infinite', 'home-v2'], (data: any) => data?.pages?.length > 1 ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } : data);
      await queryClient.invalidateQueries({ predicate: query => query.queryKey[0] !== 'feed-freshness' });
      if (source === 'return') window.scrollTo({ top: 0 });
      const next = ++epochRef.current;
      setFeedEpoch(next);
      if (source === 'pull') setCaughtUpCheck(next);
    } finally { refreshing.current = false; }
  }, [queryClient, fresh.refresh]);
  const refreshHome = useCallback(() => refreshFeed('pull'), [refreshFeed]);
  // Back after 30+ minutes away: the feed reloads by itself. A shorter absence changes nothing.
  const refreshFeedRef = useRef(refreshFeed);
  refreshFeedRef.current = refreshFeed;
  const flushSeenRef = useRef(fresh.flush);
  flushSeenRef.current = fresh.flush;
  useEffect(() => {
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    const away = () => { if (hiddenAt === null) hiddenAt = Date.now(); void flushSeenRef.current(); };
    const back = () => {
      if (hiddenAt === null) return;
      const since = hiddenAt;
      hiddenAt = null;
      if (shouldAutoRefresh(since, Date.now())) void refreshFeedRef.current('return');
    };
    const onVisibility = () => (document.hidden ? away() : back());
    document.addEventListener('visibilitychange', onVisibility);
    // The iPhone app also reports going to the background and coming back.
    let cancelled = false;
    let removeNative: (() => void) | null = null;
    if (Capacitor?.isNativePlatform?.() === true) {
      void import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', state => (state.isActive ? back() : away())))
        .then(handle => { if (cancelled) void handle.remove(); else removeNative = () => { void handle.remove(); }; }).catch(() => { /* visibility events still cover it */ });
    }
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisibility); removeNative?.(); };
  }, []);
  useEffect(() => {
    if (!caughtUp) return;
    const timer = window.setTimeout(() => setCaughtUp(false), 4000);
    return () => window.clearTimeout(timer);
  }, [caughtUp]);
  const [accent, setAccent] = useState<Accent>('blue');
  const scenario = user ? 'member' : 'guest';
  const [headerHidden, setHeaderHidden] = useState(false);
  const [activeTab, setActiveTab] = useState<PreviewTab>('for-you');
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
  // Members' own 24h stories (existing hook and viewer), shown first in the stories row as on classic Home.
  const { storyGroups, markViewed, deleteStory } = useUserStories();
  const [openUserStoryId, setOpenUserStoryId] = useState<string | null>(null);
  const openUserGroup = storyGroups.find(group => group.user_id === openUserStoryId) ?? null;
  const savedScroll = useRef(0);
  const allPolls = useMemo(() => [...polls, ...livePolls], [polls, livePolls]);
  const dailyDropPolls = dropPolls.filter(p => !isHomeVideoTest(p.id, integration.now.getTime()));
  const currentDrop = dailyDropPolls[dropIndex];
  const dropTotal = dailyDropPolls.length;
  const completedDrops = dropProgress(dailyDropPolls.map(p => p.id), votes);
  const dropComplete = dropTotal > 0 && completedDrops === dropTotal;
  // Presentation only: an inactive or empty Drop is hidden and its questions stay in the feed.
  const showDrop = settings.active && dropTotal > 0;
  // Yesterday's results sit above today's Drop; once every slide has been seen they fold into one line.
  const yesterdayPolls = integration.yesterdayPolls.filter(p => !isHomeVideoTest(p.id, integration.now.getTime()));
  const showYesterday = showDrop && yesterdayPolls.length > 0;
  const yesterdayIds = useMemo(() => new Set(showYesterday ? yesterdayPolls.map(p => p.id) : []), [showYesterday, yesterdayPolls]);
  const seenKey = user && integration.yesterday ? yesterdaySeenKey(user.id, integration.market, integration.yesterday) : null;
  const [yesterdayCollapsed, setYesterdayCollapsed] = useState(false);
  useEffect(() => {
    let seen = false;
    try { seen = !!seenKey && localStorage.getItem(seenKey) === '1'; } catch { /* storage unavailable */ }
    setYesterdayCollapsed(seen);
  }, [seenKey]);
  const onYesterdaySlide = (index: number) => {
    if (seenKey && reachedLastSlide(index, yesterdayPolls.length)) { try { localStorage.setItem(seenKey, '1'); } catch { /* still folds for this visit */ } }
    if (movedPastLastSlide(index, yesterdayPolls.length)) setYesterdayCollapsed(true);
  };
  const creditBump = integration.award;
  const nextRelease = nextDropAt(integration.now, settings);
  // Story circles present questions Home already loaded; a circle with nothing real to show is hidden (Friends and Live Ask always stay).
  // Guesses are a story game kept on this device only: never votes, never counted anywhere.
  const [guesses, setGuesses] = useState<Record<string, 'A' | 'B'>>(() => {
    try { const saved = JSON.parse(localStorage.getItem(GUESS_STORAGE_KEY) || '{}'); return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}; } catch { return {}; }
  });
  const predict = (pollId: string, choice: 'A' | 'B') => setGuesses(previous => {
    if (previous[pollId]) return previous;
    const next = Object.fromEntries([...Object.entries(previous).slice(-199), [pollId, choice]]) as Record<string, 'A' | 'B'>;
    try { localStorage.setItem(GUESS_STORAGE_KEY, JSON.stringify(next)); } catch { /* the guess still shows for this visit */ }
    return next;
  });
  const circles = storyCircles({ polls, dropPolls, livePolls, now: integration.now, timeZone: settings.timeZone });
  const circleOf = (id: string) => circles[id as StoryCircleId] ?? [];
  const stories = previewStories.filter(story => story.id === 'friends' || story.id === 'live' || circleOf(story.id).length > 0)
    .map(story => ({ ...story, image: circleOf(story.id)[0]?.heroImage || story.image, imageB: circleOf(story.id)[0]?.imageB || undefined }));
  const createLiveAsk = () => { setStoryId(null); if (user) navigate('/live-ask/new'); else setSheet('join'); };
  const viewerStories: PreviewStory[] = stories.filter(story => story.id !== 'friends').flatMap(story => {
    const base = { label: story.label, group: story.id };
    if (story.id === 'live' && circles.live.length === 0) {
      const body = t('Take a photo, add two choices and get real answers from members.');
      return [{ ...base, id: 'live:invite', image: story.image, title: { en: t('Ask your own question'), ar: t('Ask your own question') }, body: { en: body, ar: body },
        action: { label: t('Create a Live Ask'), onSelect: createLiveAsk } }];
    }
    if (story.id === 'guess') {
      const headline = t('What do you think most people picked?');
      return circles.guess.map(poll => {
        const voted = Boolean(votes[poll.id]);
        return { ...base, id: `guess:${poll.id}`, image: poll.heroImage || story.image, imageB: poll.imageB || undefined, optionA: poll.optionA, optionB: poll.optionB,
          title: { en: headline, ar: headline }, body: poll.question,
          guess: { predicted: guesses[poll.id], outcome: guessOutcome(poll, guesses[poll.id]),
            result: guesses[poll.id] && poll.evidenceKind === 'recorded' ? pickResult(poll.votesA, poll.votesB, guesses[poll.id]) : null, onPredict: (choice: 'A' | 'B') => predict(poll.id, choice) },
          action: { label: t('Open this question'), onSelect: () => { setStoryId(null); setImmersive(poll.id); } } };
      });
    }
    return circleOf(story.id).map(poll => {
      const voted = Boolean(votes[poll.id]);
      // Same instant result as the card, after the person's own pick only.
      const result = voted && poll.evidenceKind === 'recorded' ? pickResult(poll.votesA, poll.votesB, votes[poll.id], { uncountedPick: !user }) : null;
      const body = result ? storyAnswered(story.id as StoryCircleId, poll, lang, t) : storyBody(story.id as StoryCircleId, poll, voted, integration.now, lang, t);
      return { ...base, id: `${story.id}:${poll.id}`, image: poll.heroImage || story.image, imageB: poll.sourceKind === 'live' ? undefined : poll.imageB || undefined, optionA: poll.optionA, optionB: poll.optionB, title: poll.question, body: { en: body, ar: body },
        result: result ? { outcome: result, pollId: poll.sourceKind === 'poll' ? poll.id : undefined, choice: votes[poll.id], onSignIn: user ? undefined : () => { setStoryId(null); navigate('/auth'); } } : undefined,
        action: { label: t(voted ? 'Open this question' : 'Answer this question'),
          onSelect: () => { setStoryId(null); if (poll.sourceKind === 'live') navigate(`/live-ask/${poll.id}`); else setImmersive(poll.id); } } };
    });
  });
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
  const overlayOpen = Boolean(sheet || activeStory || immersive || openUserGroup);
  useEffect(() => {
    if (integration.loading) return;
    const next = dailyDropPolls.findIndex(p => !votes[p.id]);
    setDropIndex(next < 0 ? dailyDropPolls.length : next);
  }, [integration.day, integration.market, user?.id, dailyDropPolls.map(p => p.id).join(','), integration.loading]);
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
  useEffect(() => {
    let lastY = window.scrollY;
    let accumulated = 0;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        const y = Math.max(0, window.scrollY);
        const delta = y - lastY;
        accumulated = Math.sign(delta) === Math.sign(accumulated) ? accumulated + delta : delta;
        if (y < 40) setHeaderHidden(false);
        else if (Math.abs(accumulated) > 12) setHeaderHidden(accumulated > 0);
        lastY = y;
        frame = 0;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, []);
  const handleVote = async (pollId: string, choice: Choice) => {
    try {
      const progress = await integration.vote(pollId, choice);
      if (!isCurrentHome || !progress) return;
      const candidates = collectHomeUnlockToasts(progress);
      let event;
      try { event = claimHomeUnlockToast(localStorage, homeUnlockToastScope(user?.id), candidates); }
      catch { event = [...candidates].sort((a, b) => a.priority - b.priority)[0] ?? null; }
      if (!event) return;
      const vars = { ...event.vars };
      if (typeof vars.count === 'number') vars.count = new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(vars.count);
      if (typeof vars.trait === 'string') vars.trait = t(homeTasteTraitLabel(vars.trait));
      const message = t(event.message, vars);
      toast.custom((toastId) => (
        <div role="status" className="pointer-events-none mx-auto w-fit max-w-[calc(100vw-32px)] rounded-2xl border border-border bg-background px-4 py-2.5 text-center text-xs font-bold text-foreground shadow-lg">
          {event.kind === 'identity' ? (
            <button
              type="button"
              className="pointer-events-auto min-h-8 max-w-full cursor-pointer"
              aria-label={message}
              onClick={() => {
                toast.dismiss(toastId);
                if (!user) {
                  navigate('/auth?mode=signup&reason=vote');
                  return;
                }
                void unreadClient.rpc('get_my_taste_identity').then(({ data, error }) => {
                  if (!error && data) setRevealedIdentity(data as unknown as TasteIdentity);
                }, () => {});
              }}
            >{message}</button>
          ) : message}
        </div>
      ), {
        duration: 3000,
        position: 'top-center',
        style: { background: 'transparent', border: 'none', boxShadow: 'none', padding: 0, pointerEvents: 'none' },
      });
    }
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
  // Page the selected category itself, not the unrelated global Home feed.
  useEffect(() => {
    if (!categoryFilter || integration.categoryLoading || !integration.categoryHasMore) return;
    void integration.categoryLoadMore();
  }, [categoryFilter, integration.categoryLoading, integration.categoryHasMore, polls.length]);
  const reposts = useRepostActivity();
  const mainFeed = activeTab === 'for-you' && !categoryFilter;
  // Choose from the same For You questions as the feed, excluding Drop/Yesterday duplicates.
  const videoPool = useMemo(() => allPolls.filter(poll => {
    if (skipped.has(poll.id)) return false;
    return isHomeVideoTest(poll.id, integration.now.getTime()) || !showDrop || (!integration.dropIds.includes(poll.id) && !yesterdayIds.has(poll.id));
  }), [allPolls, skipped, showDrop, integration.dropIds, yesterdayIds, integration.now]);
  const videoRotation = useVideoFeedRotation({
    enabled: mainFeed && integration.settled,
    visitKey: `${user?.id ?? 'guest'}:${feedEpoch}`,
    userId: user?.id ?? null,
    items: videoPool,
    isVideo: isVideoPoll,
    answered: poll => Boolean(votes[poll.id]),
  });
  const feedPlan = useMemo(() => {
    const ranked = allPolls.filter(poll => {
    if (skipped.has(poll.id)) return false;
    if (categoryFilter && mapToVersaCategory(poll.category.en) !== categoryFilter) return false;
    if (activeTab === 'following') return Boolean(integration.friendsByPoll[poll.id]?.length) || (poll.sourceKind === 'poll' && (reposts.activity[poll.id]?.followed ?? 0) > 0);
    if (activeTab === 'for-you') return Boolean(categoryFilter) || isHomeVideoTest(poll.id, integration.now.getTime()) || !showDrop || (!integration.dropIds.includes(poll.id) && !yesterdayIds.has(poll.id));
    return poll.tabs.includes(activeTab);
  }).sort((a, b) => activeTab === 'for-you' && !personal.active ? Number(integration.interests.includes(b.category.en)) - Number(integration.interests.includes(a.category.en)) : 0);
    // Main feed: questions nearest a result (5–9 real votes) lead; the rest keep the existing arrangement.
    // Following: questions reposted by followed accounts lead, each with its one combined line.
    if (activeTab === 'following' && !categoryFilter) return { list: followedRepostsFirst(ranked, p => p.id, reposts.activity), noted: new Set(ranked.filter(p => (reposts.activity[p.id]?.followed ?? 0) > 0).map(p => p.id)) };
    if (activeTab !== 'for-you' || categoryFilter) return { list: ranked, noted: NO_REPOSTS };
    const arranged = nearResultFirst(ranked, p => p.sourceKind === 'poll' ? p.votes : 0, rest => personal.active
      // Personal arrangement: everyone's order (newest first, varied) supplies 40%, the member's best matches 60%; nothing is dropped.
      ? personal.arrange(variedCategoryOrder([...rest].sort((a, b) => (Date.parse(b.releasedAt || '') || 0) - (Date.parse(a.releasedAt || '') || 0)), p => mapToVersaCategory(p.category.en)), p => p.id)
      : variedCategoryOrder(rest, p => mapToVersaCategory(p.category.en)),
      // The 5–9-vote block still leads for everyone; inside it a member's matches take 60% of the places (owner, 25 Dec 2026).
      near => personal.arrange(near, p => p.id));
    // Freshness on every load: released today and unseen, other unseen (photo and video mixed), changed results,
    // seen but unanswered, then answered. The order above is kept inside each group.
    const freshOrder = arrangeFresh(arranged, p => p.sourceKind === 'poll' ? fresh.groupOf(p.id, p.releasedAt) : 1, p => Boolean(p.video || p.videoA || p.videoB));
    // Reposts are community activity, not new questions: an unanswered question reposted since the person last saw it
    // takes an occasional place. With no repost activity the order above is returned untouched.
    const placed = placeReposts(freshOrder, p => p.id, reposts.activity, id => repostIsNews(reposts.activity[id], Boolean(fresh.snapshot?.answered.has(id)), fresh.snapshot?.seen[id]?.at));
    return { list: placeVideoItems(placed.order, videoRotation.highIds), noted: placed.noted.size ? placed.noted : NO_REPOSTS };
  }, [reposts.activity, allPolls, activeTab, skipped, integration.dropIds, integration.friendsByPoll, integration.interests, categoryFilter, showDrop, yesterdayIds, integration.now, personal.active, personal.arrange, fresh.snapshot, fresh.groupOf, videoRotation]);
  const feed = feedPlan.list;
  const repostNoted = feedPlan.noted;
  // For You keeps one order for the whole visit: unanswered questions first, new batches added below,
  // answered questions after them, nothing shown twice. Chosen high videos may include one answered question.
  const [sessionOrder, setSessionOrder] = useState<string[]>([]);
  const carouselPlans = useRef<CarouselPlan[] | null>(null);
  const insightIds = useRef<(string | null)[]>([]);
  useEffect(() => { setSessionOrder([]); carouselPlans.current = null; insightIds.current = []; }, [user?.id, feedEpoch]);
  useEffect(() => {
    if (!mainFeed || !integration.settled || !reposts.settled) return;
    // An answered question whose result changed is shown like an unanswered one; seen-but-unanswered ones wait until the unseen are placed.
    const leadDone = !integration.hasMore || integration.pagesLoaded * FEED_PAGE_SIZE >= fresh.leadCount.current;
    setSessionOrder(previous => extendSession(previous, feed.map(p => {
      const group = p.sourceKind === 'poll' ? fresh.groupOf(p.id, p.releasedAt) : 1;
      return { id: p.id, answered: Boolean(votes[p.id]) && group !== 2, releasedAt: p.releasedAt, hold: group === 3 && !repostNoted.has(p.id), high: videoRotation.highIds.includes(p.id) };
    }), !integration.hasMore, leadDone));
  }, [mainFeed, integration.settled, reposts.settled, integration.hasMore, integration.pagesLoaded, feed, votes, feedEpoch, videoRotation]);
  // Seen: a question card on screen for two seconds, answered or not. After an answer, the result now visible is saved too.
  const mainRef = useRef<HTMLElement>(null);
  const pollById = useMemo(() => new Map(polls.map(p => [p.id, p])), [polls]);
  const markSeen = (id: string) => {
    const poll = pollById.get(id);
    if (!poll || poll.sourceKind !== 'poll') return;
    const visible = user && votes[id] && poll.evidenceKind === 'recorded' && poll.votesA != null && poll.votesB != null;
    fresh.mark(id, visible ? resultState(poll.votesA!, poll.votesB!) : NO_RESULT, repostNoted.has(id) ? reposts.activity[id]?.latestAt : undefined);
  };
  const dwelling = useDwellTracker(mainRef, markSeen, Boolean(sheet || storyId || immersive || openUserStoryId));
  useEffect(() => { dwelling.current.forEach(markSeen); }, [votes, pollById]);
  // After a pull-down refresh with nothing unseen and no changed result: "You're all caught up".
  useEffect(() => {
    if (caughtUpCheck !== feedEpoch || !integration.settled || integration.loading) return;
    setCaughtUpCheck(-1);
    const groups = allPolls.filter(p => p.sourceKind === 'poll' && !integration.dropIds.includes(p.id)).map(p => fresh.groupOf(p.id, p.releasedAt));
    setCaughtUp(nothingNew(groups) && repostNoted.size === 0 && !dailyDropPolls.some(p => !votes[p.id]));
  }, [caughtUpCheck, feedEpoch, integration.settled, integration.loading, allPolls, votes]);
  const sessionFeed = useMemo(() => {
    if (!mainFeed) return feed;
    const byId = new Map(feed.map(p => [p.id, p]));
    return sessionOrder.map(id => byId.get(id)).filter((p): p is PreviewPoll => !!p);
  }, [mainFeed, feed, sessionOrder]);
  const feedDone = mainFeed && integration.settled && sessionComplete(sessionOrder, feed, Boolean(integration.hasMore));
  // Swipeable category collections in For You: chosen once per visit from the first questions shown,
  // and only the ones that have room, so a collection never appears or changes above the person later.
  const feedEntries = useMemo(() => {
    if (!mainFeed) return feed.map(item => ({ kind: 'card' as const, item }));
    if (!carouselPlans.current && sessionFeed.length > 0) {
      const plans = planCarousels(sessionFeed, p => p.sourceKind === 'poll' ? mapToVersaCategory(p.category.en) : null, p => !isHomeVideoTest(p.id, integration.now.getTime()) && !videoRotation.highIds.includes(p.id) && !(fresh.groupOf(p.id, p.releasedAt) === 0 && isVideoPoll(p)) && !votes[p.id] && !revealed.has(p.id) && !repostNoted.has(p.id));
      const shown = new Set(withCarousels(sessionFeed, plans).flatMap(entry => entry.kind === 'carousel' ? [entry.category] : []));
      carouselPlans.current = plans.filter(plan => shown.has(plan.category));
    }
    return placeVideoEntries(withCarousels(sessionFeed, carouselPlans.current || []), videoRotation.highIds);
  }, [feed, sessionFeed, mainFeed, votes, revealed, integration.now, videoRotation]);
  // "Egypt said" results cards in For You: real results of questions the person already answered, each place decided once per visit.
  const renderEntries = useMemo(() => {
    if (!mainFeed) return withInsights(feedEntries, []);
    insightIds.current = chooseInsights(insightIds.current, feedEntries, poll => insightReady(poll, votes[poll.id]));
    const byId = new Map(allPolls.map(poll => [poll.id, poll]));
    return withInsights(feedEntries, insightIds.current.map(id => id ? byId.get(id) : undefined));
  }, [feedEntries, mainFeed, votes, allPolls]);
  // Layout mixing follows the order on screen: one layout never shows more than twice in a row.
  // A collection or a results card starts a new run, so a short typography card never sits right under a results card.
  const layouts = useMemo(() => {
    const mixed = mixLayouts<PreviewFormat, PreviewPoll>(renderEntries.map(entry => entry.kind === 'card' ? entry.item : null));
    for (const entry of renderEntries) if (entry.kind === 'carousel') mixLayouts<PreviewFormat, PreviewPoll>(entry.items).forEach((format, id) => mixed.set(id, format));
    return mixed;
  }, [renderEntries]);
  const insightLabel = t(['EG', 'UNKNOWN'].includes(integration.market) ? 'Egypt said' : 'People said');
  // Only the cards near the screen are drawn; the next ones are added just before the person reaches them.
  // Presentation only: the order, the questions and what counts as seen are unchanged.
  const [drawn, setDrawn] = useState(FEED_DRAW_STEP);
  const [wantedId, setWantedId] = useState<string | null>(null);
  useEffect(() => { setDrawn(FEED_DRAW_STEP); }, [user?.id, feedEpoch, activeTab, categoryFilter]);
  useEffect(() => {
    if (!wantedId) return;
    const index = renderEntries.findIndex(entry => entry.kind === 'carousel' ? entry.items.some(p => p.id === wantedId) : entry.kind === 'card' && entry.item.id === wantedId);
    if (index >= drawn) setDrawn(index + 2);
  }, [wantedId, renderEntries, drawn]);
  const canWindow = typeof IntersectionObserver !== 'undefined';
  const moreToDraw = canWindow && renderEntries.length > drawn;
  const drawnEntries = moreToDraw ? renderEntries.slice(0, drawn) : renderEntries;
  const drawRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = drawRef.current;
    if (!node || !moreToDraw) return;
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) setDrawn(count => count + FEED_DRAW_STEP); }, { rootMargin: '0px 0px 1500px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [moreToDraw, drawn]);
  // The next batch loads by itself a few cards before the bottom; no tap needed.
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || moreToDraw || categoryFilter || !integration.hasMore || integration.loadingMore || !integration.settled) return;
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) void integration.loadMore(); }, { rootMargin: '0px 0px 1500px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [categoryFilter, activeTab, integration.hasMore, integration.loadingMore, integration.settled, sessionOrder.length, moreToDraw]);
  const inviteFriend = async () => {
    const url = `${shareOrigin()}/`;
    const text = t('Come answer with me on Versa');
    try {
      if (navigator.share) { await navigator.share({ title: 'Versa', text, url }); return; }
      await navigator.clipboard.writeText(url);
      toast.success(t('Link copied!'));
    } catch { /* the person closed the share sheet */ }
  };
  const searchResults = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return allPolls.filter(poll => !normalized || [poll.question, poll.category, poll.optionA, poll.optionB].some(value => `${value.en} ${value.ar}`.toLowerCase().includes(normalized)));
  }, [allPolls, query]);
  // Questions outside the loaded feed (older low-vote ones included) stay findable: search the full live catalog too.
  const searchTerm = query.trim().replace(/[,()%*"\\]/g, ' ').trim();
  const { data: catalogResults = [] } = useUnreadQuery({ queryKey: ['home-v2-catalog-search', searchTerm], enabled: sheet === 'search' && searchTerm.length >= 2, staleTime: 60_000, queryFn: async () => {
    const like = `%${searchTerm}%`;
    const nowIso = new Date().toISOString();
    const { data, error } = await unreadClient.from('polls').select('id, question, question_ar, category, image_a_url')
      .eq('is_active', true).or(`starts_at.is.null,starts_at.lte.${nowIso}`)
      .or(['question', 'option_a', 'option_b', 'question_ar', 'option_a_ar', 'option_b_ar'].map(column => `${column}.ilike."${like}"`).join(','))
      .order('created_at', { ascending: false }).order('id').limit(20);
    if (error) throw error;
    return data || [];
  } });
  const catalogOnly = useMemo(() => { const shown = new Set(searchResults.map(p => p.id)); return searchTerm.length >= 2 ? catalogResults.filter(row => !shown.has(row.id)) : []; }, [catalogResults, searchResults, searchTerm]);
  const openSearchResult = (poll: PreviewPoll) => {
    setSheet(null);
    setQuery('');
    setSkipped(current => { const next = new Set(current); next.delete(poll.id); return next; });
    setActiveTab('for-you');
    setCategoryFilter(null);
    const index = dailyDropPolls.findIndex(p => p.id === poll.id);
    if (index >= 0) setDropIndex(index);
    setWantedId(poll.id);
    window.setTimeout(() => document.getElementById(`preview-${poll.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
  };
  // After joining, bring the person back to the question whose pick opened Sign Up.
  useEffect(() => {
    if (!user) return;
    let id: string | null = null;
    try { id = sessionStorage.getItem('versa_vote_intent'); } catch { /* storage unavailable */ }
    if (!id) return;
    const card = document.getElementById(`preview-${id}`);
    if (!card) { if (wantedId !== id) setWantedId(id); return; }
    try { sessionStorage.removeItem('versa_vote_intent'); } catch { /* storage unavailable */ }
    card.scrollIntoView({ block: 'center' });
  });
  const openCategories = () => setSheet('categories');
  const renderCard = (poll: PreviewPoll, isDrop = false, inCarousel = false, carouselNext?: () => void) => (
    <PreviewCard
      inCarousel={inCarousel}
      onCarouselNext={carouselNext}
      repostNote={!isDrop && !inCarousel && repostNoted.has(poll.id) && reposts.activity[poll.id] ? repostLabel(reposts.activity[poll.id], t, lang) : undefined}
      key={poll.id}
      poll={poll}
      format={layouts.get(poll.id)}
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
      {isCurrentHome && revealedIdentity && (
        <TasteRevealCinematic
          archetype={{
            name: identityName(revealedIdentity.key, lang, revealedIdentity.female),
            emoji: identityEmoji(revealedIdentity.key),
            description: leaningLine(revealedIdentity, lang, t),
          }}
          rarityPct={revealedIdentity.rarity_percent ?? null}
          choices={revealedIdentity.choices}
          onComplete={() => setRevealedIdentity(null)}
        />
      )}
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

      <main ref={mainRef} className="mx-auto w-full max-w-[720px]">
        <div className="v2-glass v2-feed-header sticky top-0 z-40 v2-safe-header" data-hidden={headerHidden && !overlayOpen}>
          <header className="flex h-[42px] items-center gap-1.5 px-3">
            <VersaLogo size="sm" className="[&_img]:!h-[22px]" />
            <Button type="button" onClick={() => setSheet('search')} aria-label={t('Search content')}
              className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full bg-[var(--v2-canvas)] px-3 text-[12px] text-[var(--v2-subtle)]">
              <Search className="h-4 w-4 flex-none" /><span className="truncate">{t('Search content')}</span>
            </Button>
            <Button type="button" onClick={() => navigate('/ask')} aria-label={t('Ask Versa')} data-testid="header-ask-versa"
              className="flex h-8 flex-none items-center gap-1 rounded-full bg-[var(--v2-accent)] px-2.5 text-[11px] font-extrabold text-[var(--v2-on-accent)]">
              <Sparkles className="h-3.5 w-3.5" />{t('Ask')}
            </Button>
            <div className="relative flex-none">
              <Button key={credits} type="button" onClick={() => setSheet('credits')} className="v2-credit-pulse flex h-9 items-center gap-1 rounded-full bg-[var(--v2-accent-soft)] px-2.5 text-[12px] font-extrabold text-[var(--v2-accent)]" aria-label={t('Ask credits')}><Coins className="h-4 w-4" />{credits}</Button>
              {creditBump > 0 && <span key={creditBump} role="status" className="v2-credit-chip pointer-events-none absolute end-full top-1/2 z-50 me-1.5 whitespace-nowrap rounded-full bg-[var(--v2-ink)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--v2-on-accent)]">{t('+{count} credits', { count: creditBump })}</span>}
            </div>
            <Button type="button" onClick={() => navigate('/notifications')} aria-label={t('Notifications')} className="relative grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--v2-ink)]"><Bell className="h-5 w-5" />{unreadNotifications > 0 && <span className="absolute end-2 top-1.5 h-2 w-2 rounded-full border-2 border-[var(--v2-surface)] bg-[var(--v2-live)]" />}</Button>
          </header>
          <nav aria-label="Discovery" className="v2-discovery v2-no-scrollbar flex gap-4 overflow-x-auto px-3">
            {tabs.map((tab) => (
              <Button key={tab.id} type="button" onClick={() => { setCategoryFilter(null); setActiveTab(tab.id); }} data-active={activeTab === tab.id}
                className={`h-8 flex-none border-b-2 px-0.5 text-[12px] font-bold transition-colors ${activeTab === tab.id ? 'border-[var(--v2-accent)] text-[var(--v2-ink)]' : 'border-transparent text-[var(--v2-muted)]'}`}>
                {t(tab.label)}
              </Button>
            ))}
          </nav>
        </div>

        <PullToRefresh onRefresh={refreshHome}>
        {caughtUp && <p role="status" data-testid="feed-caught-up" className="m-0 flex items-center justify-center gap-1.5 bg-[var(--v2-surface)] py-2 text-[12px] font-extrabold text-[var(--v2-muted)]">{t("You're all caught up")}<Check className="h-3.5 w-3.5 text-[var(--v2-accent)]" aria-hidden="true" /></p>}
        <section aria-label={t('Daily Pulse')} className="v2-stories v2-no-scrollbar flex overflow-x-auto bg-[var(--v2-surface)] px-3 pb-1 pt-2">
          {storyGroups.map(group => {
            const own = group.user_id === user?.id;
            const cover = group.avatar_url || group.stories[0]?.image_url || group.stories[0]?.content?.image_url;
            const name = own ? t('Your Story') : (group.username || t('Friends'));
            return (
              <Button key={`user-${group.user_id}`} type="button" onClick={() => setOpenUserStoryId(group.user_id)} aria-label={name} className="v2-story flex-none text-center">
                <span className={`v2-story-ring relative mx-auto mb-1 block rounded-full p-[3px] ${group.hasUnviewed ? 'v2-ring' : 'v2-ring-seen'}`}>
                  <span className="grid h-full w-full place-items-center overflow-hidden rounded-full border-[3px] border-[var(--v2-surface)] bg-[var(--v2-accent-soft)] font-display text-2xl font-bold text-[var(--v2-accent)]">
                    {cover ? <FeedImage thumb={240} src={cover} alt="" className="h-full w-full object-cover" /> : (group.username || '?').charAt(0).toUpperCase()}
                  </span>
                </span>
                <span className="block truncate text-[11px] font-semibold leading-[1.2] text-[var(--v2-ink)]">{name}</span>
              </Button>
            );
          })}
          {stories.map((story, index) => (
            <Button key={story.id} type="button" onClick={() => story.id === 'friends' ? navigate('/friends') : setStoryId(viewerStories.find(slide => slide.group === story.id)?.id ?? null)} className="v2-story flex-none text-center">
              <span className={`v2-story-ring relative mx-auto mb-1 block rounded-full p-[3px] ${story.id !== 'guess' && stories.filter(s => s.id !== 'guess').indexOf(story) > 2 ? 'v2-ring-seen' : 'v2-ring'}`}>
                <span className="block h-full w-full overflow-hidden rounded-full border-[3px] border-[var(--v2-surface)] bg-[var(--v2-line)]">
                  {story.imageB && story.imageB !== story.image
                    ? <span className="flex h-full w-full" dir="ltr"><FeedImage thumb={240} src={story.image} alt="" className="h-full w-1/2 object-cover" /><FeedImage thumb={240} src={story.imageB} alt="" className="h-full w-1/2 object-cover" /></span>
                    : <FeedImage thumb={240} src={story.image} alt="" className="h-full w-full object-cover" />}
                </span>
                {story.id.includes('live') && livePolls.length > 0 && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border-2 border-[var(--v2-surface)] bg-[var(--v2-live)] px-1.5 text-[8px] font-extrabold leading-[14px] text-[var(--v2-on-accent)]">{t('LIVE')}</span>}
              </span>
              <span className="block truncate text-[11px] font-semibold leading-[1.2] text-[var(--v2-ink)]">{lang === 'ar' ? story.label.ar : story.label.en}</span>
            </Button>
          ))}
        </section>

        <div className="v2-feed-body pb-[calc(80px+env(safe-area-inset-bottom))] pt-1.5">
          <Button type="button" onClick={() => navigate('/ask')} className="v2-ask-entry mx-3 flex h-10 w-[calc(100%-1.5rem)] items-center gap-2 rounded-full px-3 text-start text-[var(--v2-ink)]">
            <Sparkles className="h-4 w-4 flex-none text-[var(--v2-accent)]" />
            <span className="flex-none text-[11px] font-extrabold uppercase text-[var(--v2-accent)]">{t('Ask Versa')}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[var(--v2-muted)]">{t('What do you want to know today?')}</span>
            <ChevronRight className="v2-rtl-flip h-4 w-4 flex-none text-[var(--v2-accent)]" />
          </Button>

          {/* Existing admin-controlled campaign banner; renders nothing when no campaign is active. */}
          <BrandPackBanner className="mx-3 mt-1.5" />

          {scenario === 'guest' && (
            <div className="mx-3 mt-1.5 flex h-9 items-center gap-2 bg-[var(--v2-surface)] ps-3">
              <Users className="h-4 w-4 flex-none text-[var(--v2-accent)]" />
              <p className="m-0 min-w-0 flex-1 truncate text-[12px] font-bold">{t('Join Versa to keep your taste and credits')}</p>
              <Button type="button" onClick={() => setSheet('join')} className="h-8 flex-none rounded-full bg-[var(--v2-accent)] px-4 text-[12px] font-extrabold text-[var(--v2-on-accent)]">{t('Join')}</Button>
            </div>
          )}

          {activeTab === 'for-you' && !categoryFilter && showDrop && (
            <section className="mt-2" aria-labelledby="daily-drop-heading">
              {showYesterday && (yesterdayCollapsed ? (
                <Button type="button" data-testid="yesterday-collapsed" onClick={() => setYesterdayCollapsed(false)} className="mx-3 mb-2 flex min-h-9 items-center gap-1.5 text-start text-[12px] font-extrabold text-[var(--v2-muted)]">
                  {t("Yesterday's results")}<Check className="h-3.5 w-3.5 text-[var(--v2-accent)]" aria-hidden="true" />
                </Button>
              ) : (
                <div data-testid="yesterday-results" className="mb-3">
                  <PollCarousel title={t("Yesterday's results")} polls={yesterdayPolls} votes={votes} lang={lang} t={t} onIndexChange={onYesterdaySlide} renderSlide={(poll, next) => renderCard(poll, false, true, next)} />
                </div>
              ))}
              <div className="mb-1 flex items-center justify-between gap-3 px-3">
                <h1 id="daily-drop-heading" className="m-0 flex items-center gap-2 font-display text-[17px] font-bold tracking-[-.03em]">{settings.active && <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--v2-live)]" />}{t('Today’s Drop')}</h1>
                <span className="whitespace-nowrap rounded-full bg-[var(--v2-accent-soft)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--v2-accent)]">{t('{done} of {total} completed', { done: completedDrops, total: dropTotal })}</span>
              </div>
              <p className="mx-3 mb-1 mt-0 text-[10px] font-semibold text-[var(--v2-muted)]">{!settings.active ? t('The morning Drop is not active for this market.') : nextRelease ? t('Next Drop: {time}', { time: new Intl.DateTimeFormat(lang, { timeZone: settings.timeZone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(nextRelease) }) : t('Keep discovering')}</p>
              <div className="mx-3 mb-2 grid grid-flow-col auto-cols-fr gap-1" aria-label={t('{done} of {total} completed', { done: completedDrops, total: dropTotal })}>
                {dailyDropPolls.map((poll, index) => <span key={poll.id} className={`h-1.5 rounded-full transition-colors ${votes[poll.id] ? 'v2-accent-gradient' : index === dropIndex ? 'bg-[var(--v2-accent-soft)] ring-1 ring-[var(--v2-accent)]' : 'bg-[var(--v2-line)]'}`} />)}
              </div>

              {false && (
                <div className="mb-3 flex items-center gap-3 rounded-[20px] border border-[var(--v2-line)] bg-[var(--v2-accent-soft)] p-4">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--v2-accent)] text-[var(--v2-on-accent)]"><Check className="h-5 w-5" /></span>
                  <div className="flex-1"><h2 className="m-0 font-display text-base font-bold">{t('Daily Drop complete')}</h2><p className="mb-0 mt-1 text-[11px] text-[var(--v2-muted)]">{t('Keep discovering')}</p></div>
                </div>
              )}

              {integration.loading ? <p role="status" className="py-8 text-center text-sm">{t('Loading your questions…')}</p> : currentDrop ? renderCard(currentDrop, true) : (
                <div className="flex items-center gap-3 bg-[var(--v2-surface)] px-3 py-2 text-start">
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]"><Check className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1"><h2 className="m-0 font-display text-sm font-bold">{dropComplete ? t('Daily Drop complete') : t('More questions are on the way')}</h2>
                  <p className="mb-0 mt-0.5 text-[10px] text-[var(--v2-muted)]">{!settings.active ? t('The morning Drop is not active for this market.') : nextRelease ? t('Next Drop: {time}', { time: new Intl.DateTimeFormat(lang, { timeZone: settings.timeZone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(nextRelease) }) : t('Keep discovering')}</p></div>
                  {dropTotal > 0 && <Button type="button" onClick={() => setDropIndex(0)} className="min-h-9 flex-none rounded-xl bg-[var(--v2-accent)] px-3 text-[11px] font-extrabold text-[var(--v2-on-accent)]">{t('Review the drop')}</Button>}
                </div>
              )}
            </section>
          )}

          <section className={`v2-feed-list mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 ${activeTab === 'for-you' ? '' : ''}`} aria-label={t('Curated for your world')}>

            {integration.loading && !showDrop && <p role="status" className="m-0 py-8 text-center text-sm">{t('Loading your questions…')}</p>}
            {(integration.error || integration.categoryError) && <p role="alert" className="text-sm text-[var(--v2-muted)]">{t('Questions could not load. Please try again.')}<Button onClick={() => integration.reload()} className="ms-2 underline">{t('Retry')}</Button></p>}
            {activeTab === 'following' && feed.length === 0 && <Button onClick={() => navigate('/friends')} className="min-h-20 text-sm text-[var(--v2-muted)]">{t('Find your friends and their decisions')}</Button>}
            {drawnEntries.map((entry, index) => (
              <div key={entry.kind === 'card' ? entry.item.id : entry.kind === 'insight' ? `insight-${entry.item.id}` : `carousel-${entry.category}`} className="contents">
                {entry.kind === 'card' ? renderCard(entry.item) : entry.kind === 'insight' ? (
                  <InsightCard poll={entry.item} choice={votes[entry.item.id]} guest={!user} lang={lang} t={t} label={insightLabel} onOpen={() => setImmersive(entry.item.id)} />
                ) : (
                  <PollCarousel polls={entry.items} votes={votes} lang={lang} t={t} renderSlide={(poll, next) => renderCard(poll, false, true, next)}
                    title={t('{category} — {count} questions', { category: categoryLabel(entry.category, lang), count: new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(entry.items.length) })} />
                )}
                {index === 1 && <EditorialStrip lang={lang} t={t} includePersonal={Boolean(user)} polls={allPolls} onOpen={openSearchResult} />}
              </div>
            ))}
            {feedEntries.length < 2 && <EditorialStrip lang={lang} t={t} includePersonal={Boolean(user)} polls={allPolls} onOpen={openSearchResult} />}
            {categoryFilter && integration.categoryLoading && <p role="status" className="m-0 px-3 py-2 text-xs text-[var(--v2-muted)]">{t('Loading your questions…')}</p>}
            {categoryFilter && !integration.categoryLoading && !integration.categoryHasMore && !integration.categoryError && feed.length === 0 && <p className="m-0 px-3 py-2 text-xs text-[var(--v2-muted)]">{t('No published questions in this category yet.')}</p>}
            {moreToDraw && <div ref={drawRef} data-testid="feed-draw-more" aria-hidden="true" className="h-px" />}
            {!moreToDraw && !categoryFilter && integration.hasMore && <div ref={sentinelRef} data-testid="feed-loading-more" role="status" className="py-4 text-center text-xs text-[var(--v2-muted)]">{t('Loading your questions…')}</div>}
            {feedDone && !moreToDraw && (
              <div data-testid="feed-end" className="mx-3 rounded-[20px] border border-[var(--v2-line)] bg-[var(--v2-surface)] p-4 text-center">
                <h2 className="m-0 font-display text-base font-bold">{t("You've seen everything for now")}</h2>
                {settings.active && nextRelease && <p data-testid="feed-end-next-drop" className="mb-0 mt-1 text-[12px] text-[var(--v2-muted)]">{t('Next Drop: {time}', { time: new Intl.DateTimeFormat(lang, { timeZone: settings.timeZone, hour: 'numeric', minute: '2-digit', weekday: 'short' }).format(nextRelease) })}</p>}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button type="button" onClick={() => navigate('/ask')} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--v2-accent)] text-[13px] font-extrabold text-[var(--v2-on-accent)]"><Sparkles className="h-4 w-4" />{t('Ask Versa')}</Button>
                  <Button type="button" onClick={inviteFriend} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--v2-accent-soft)] text-[13px] font-extrabold text-[var(--v2-accent)]"><Users className="h-4 w-4" />{t('Invite a friend')}</Button>
                </div>
              </div>
            )}
          </section>

        </div>
        </PullToRefresh>
      </main>

      <nav aria-label="Main" className="v2-floating-nav v2-glass fixed left-1/2 z-40 grid -translate-x-1/2 grid-cols-5 items-center">
        <Button type="button" aria-label={t('Home')} title={t('Home')} aria-current="page" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="v2-nav-item text-[var(--v2-accent)]"><Home className="h-[23px] w-[23px]" strokeWidth={2.4} /></Button>
        <Button type="button" aria-label={t('Categories')} title={t('Categories')} onClick={openCategories} className="v2-nav-item text-[var(--v2-ink)]"><LayoutGrid className="h-[22px] w-[22px]" /></Button>
        <Button type="button" aria-label={t('Live Ask')} title={t('Live Ask')} onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/live-ask/new')} className="v2-nav-item"><span className="v2-accent-gradient grid h-10 w-10 place-items-center rounded-full text-[var(--v2-on-accent)]"><Camera className="h-[22px] w-[22px]" /></span></Button>
        <Button type="button" aria-label={t('Inbox')} title={t('Inbox')} onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/messages')} className="v2-nav-item relative text-[var(--v2-ink)]"><MessageCircle className="h-[22px] w-[22px]" />{scenario !== 'guest' && totalUnread > 0 && <span className="absolute end-[calc(50%-14px)] top-2 h-1.5 w-1.5 rounded-full bg-[var(--v2-live)]" />}</Button>
        <Button type="button" aria-label={t('Profile')} title={t('Profile')} onClick={() => scenario === 'guest' ? setSheet('join') : navigate('/profile')} className="v2-nav-item text-[var(--v2-ink)]"><User className="h-[22px] w-[22px]" /></Button>
      </nav>

      {activeStory && <StoryViewer stories={viewerStories} index={activeStoryIndex} onIndexChange={i => setStoryId(viewerStories[i].id)} onClose={() => setStoryId(null)} lang={lang} accent={accent} t={t} />}
      {immersive && <ImmersiveViewer polls={allPolls} initialPollId={immersive} pendingId={integration.pendingId} lang={lang} accent={accent} t={t} votes={votes} revealed={revealed} onVote={handleVote} onSkip={handleSkip} onReveal={handleReveal} onClose={() => setImmersive(null)} />}
      <UserStoryViewer open={Boolean(openUserGroup)} group={openUserGroup} onClose={() => setOpenUserStoryId(null)} onViewed={markViewed} onDelete={id => { deleteStory(id); }}
        onNext={() => { const next = storyGroups[storyGroups.findIndex(g => g.user_id === openUserStoryId) + 1]; if (next) { setOpenUserStoryId(next.user_id); return true; } return false; }}
        onPrevious={() => { const index = storyGroups.findIndex(g => g.user_id === openUserStoryId); const previous = index > 0 ? storyGroups[index - 1] : undefined; if (previous) { setOpenUserStoryId(previous.user_id); return true; } return false; }} />
      <EditorialStoryViewer open={Boolean(openEditorialId)} story={editorialStories?.find(s => s.id === openEditorialId) || null} onClose={() => setOpenEditorialId(null)} />

      {sheet === 'categories' && (
        <PreviewSheet title={t('Explore your world')} subtitle={t('Pick a topic and see what people are choosing.')} discovery onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          {categoryFilter && (
            <div className="cat-clear">
              <span>{t('Showing')} <strong>{categoryLabel(categoryFilter, lang)}</strong></span>
              <button type="button" className="cat-clear-btn" onClick={() => { setCategoryFilter(null); setSheet(null); window.scrollTo({ top: 0 }); }}><X className="h-3.5 w-3.5" />{t('Clear filter')}</button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            {VERSA_CATEGORIES.map(category => (
              <CategoryTile key={category} category={category} lang={lang} t={t} selected={categoryFilter === category}
                onSelect={() => { setCategoryFilter(category); setActiveTab('for-you'); setSheet(null); window.scrollTo({ top: 0 }); }} />
            ))}
          </div>
        </PreviewSheet>
      )}

      {sheet === 'search' && (
        <PreviewSheet title={t('Search content')} onClose={() => setSheet(null)} lang={lang} accent={accent} t={t}>
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-[var(--v2-line)] bg-[var(--v2-canvas)] px-3">
            <Search className="h-4 w-4 text-[var(--v2-muted)]" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Try “gold”, “Cairo”, or “phones”')} className="min-w-0 flex-1 border-0 bg-transparent text-base text-[var(--v2-ink)] outline-none" />
          </label>
          <div className="mt-3 grid gap-2">
            {searchResults.map((poll) => (
              <Button key={poll.id} type="button" onClick={() => openSearchResult(poll)} className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-[var(--v2-line)] p-2 text-start">
                <img src={poll.heroImage} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <span className="min-w-0 flex-1"><span className="block text-[9px] font-extrabold uppercase tracking-wide text-[var(--v2-accent)]">{lang === 'ar' ? poll.category.ar : poll.category.en}</span><span className="mt-1 block text-xs font-bold leading-snug">{lang === 'ar' ? poll.question.ar : poll.question.en}</span></span>
                <ChevronRight className="v2-rtl-flip h-4 w-4 text-[var(--v2-muted)]" />
              </Button>
            ))}
            {catalogOnly.map((row) => (
              <Button key={row.id} type="button" onClick={() => { setSheet(null); setQuery(''); navigate(`/poll/${row.id}`); }} className="flex min-h-[68px] items-center gap-3 rounded-2xl border border-[var(--v2-line)] p-2 text-start">
                <img src={row.image_a_url || ''} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <span className="min-w-0 flex-1"><span className="block text-[9px] font-extrabold uppercase tracking-wide text-[var(--v2-accent)]">{categoryLabel(row.category, lang === 'ar' ? 'ar' : 'en')}</span><span className="mt-1 block text-xs font-bold leading-snug">{lang === 'ar' ? row.question_ar || row.question : row.question}</span></span>
                <ChevronRight className="v2-rtl-flip h-4 w-4 text-[var(--v2-muted)]" />
              </Button>
            ))}
            {searchResults.length + catalogOnly.length === 0 && <p className="py-8 text-center text-xs text-[var(--v2-muted)]">{t('No questions match that search.')}</p>}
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
