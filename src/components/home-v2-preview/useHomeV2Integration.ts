import { fetchGenuineCounts, fetchGenuineWindowCounts } from '@/lib/genuineCounts';
import { isRecent } from '@/lib/timeAgo';
import { questionEligibleFor } from '@/lib/audienceMatch';
import { isHomeVideoTest } from '@/lib/homeVideoTest';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useAskCredits } from '@/hooks/useAskCredits';
import { homeLayout } from '@/lib/cardTemplates';
import { homeSplitCrop } from '@/lib/homeSplitCrops';
import { isDecorativeSubtitle } from '@/lib/decorativeSubtitle';
import { POLL_SELECT, useLiveDebateFeed } from '@/hooks/useLiveDebateFeed';
import { questionMedia } from '@/lib/pollVideo';
import { savedDropIds, yesterdaySlides } from '@/lib/yesterdayResults';
import { useFriendsOnPolls } from '@/hooks/useFriendsOnPolls';
import { useT } from '@/hooks/useT';
import { useNavigate } from 'react-router-dom';
import { isPackOnly } from '@/lib/campaignPack';
import { useFeedPersonalization } from '@/hooks/useFeedPersonalization';
import { useFeedFreshness } from '@/hooks/useFeedFreshness';
import { guestPickStep, guestVoteCount, migrateGuestVotesToUser, recordGuestPick, type GuestVoteRecord } from '@/lib/guestVoteMigration';
import { categoryLabel } from '@/lib/pollText';
import { defaultDropSettings, dropSnapshot, dropStartAt, dropStorageKey, editorialDay, shiftDay, marketCode, restoreDrop, validDropSize, validEvidence, type DropSettings } from './previewState';
import type { PreviewPoll } from './previewData';

type Choice = 'A' | 'B';
const SETTINGS_KEY = 'versa:home-v2:preview-settings:v1';
interface SourcePoll {
  id: string; question: string; question_ar?: string | null; subtitle?: string | null; subtitle_ar?: string | null;
  option_a: string; option_b: string; option_a_ar?: string | null; option_b_ar?: string | null;
  option_a_tag?: string | null; option_b_tag?: string | null;
  image_a_url?: string | null; image_b_url?: string | null; category?: string | null;
  video_url?: string | null; video_poster_url?: string | null; video_a_url?: string | null; video_b_url?: string | null;
  presentation_style?: string | null;
  target_country?: string | null; target_countries?: string[] | null; target_gender?: string | null; target_age_range?: string | null;
  tags?: string[] | null;
  created_at?: string | null; starts_at?: string | null; ends_at?: string | null; is_hot_take?: boolean | null;
}
export interface HomeUnlockVoteProgress {
  previousVotes: number;
  votes: number;
  previousStreak: number;
  streak: number;
  traitTag?: string | null;
  traitCount?: number;
  includeIdentity?: boolean;
}

export function useHomeV2Integration(categoryFilter: string | null = null, collectionId: string | null = null, enableUnlockProgress = false) {
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const { t } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  // Members with 20+ choices get a personal arrangement; everyone else the normal order.
  const personal = useFeedPersonalization();
  // Freshness: what this person has seen and answered, read once per load or refresh; unseen questions lead.
  const timeZoneRef = useRef<string | undefined>(undefined);
  const marketTimeZone = useCallback(() => timeZoneRef.current, []);
  const fresh = useFeedFreshness(marketTimeZone);
  const feedQuery = useLiveDebateFeed(!authLoading && (!user || Boolean(profile)) && personal.settled && fresh.settled, true, undefined, undefined, ids => personal.arrange(ids, id => id), fresh.regroup);
  const categoryQuery = useLiveDebateFeed(!!categoryFilter && !authLoading && (!user || Boolean(profile)), false, categoryFilter || undefined);
  // Editorial collection page: a separately keyed instance of the same feed, limited to the collection's linked questions.
  const collectionQuery = useLiveDebateFeed(!!collectionId && !authLoading && (!user || Boolean(profile)), false, undefined, collectionId || undefined);
  const creditsQuery = useAskCredits();
  const unlockProgressQuery = useQuery({ queryKey: ['home-v2-unlock-progress', user?.id], enabled: enableUnlockProgress && !!user && !!profile, queryFn: async () => {
    if (!user) return null;
    const [voteResult, userResult] = await Promise.all([
      supabase.from('votes').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('users').select('current_streak').eq('id', user.id).maybeSingle(),
    ]);
    if (voteResult.error) throw voteResult.error;
    if (userResult.error) throw userResult.error;
    return { votes: voteResult.count ?? 0, streak: userResult.data?.current_streak ?? 0 };
  }});
  const [now, setNow] = useState(() => new Date());
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const [award, setAward] = useState(0);
  const market = marketCode(profile?.country);
  const { data: publishing } = useQuery({ queryKey: ['home-v2-publishing-setting'], enabled: !!user, queryFn: async () => {
    const { data, error } = await supabase.from('daily_poll_settings').select('release_hour_cairo').limit(1).maybeSingle();
    if (error) throw error;
    return data;
  }});
  const settings = useMemo(() => {
    const defaults = defaultDropSettings(market, publishing?.release_hour_cairo ?? 7);
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')[market] as Partial<DropSettings> | undefined;
      return { ...defaults, size: validDropSize(saved?.size), active: saved?.active ?? defaults.active };
    } catch { return defaults; }
  }, [market, publishing, settingsVersion]);
  const configureDrop = (patch: Partial<Pick<DropSettings, 'size' | 'active'>>) => {
    if (!isAdmin) return;
    let all: Record<string, unknown> = {};
    try { all = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { /* recover invalid UI state */ }
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...all, [market]: { size: validDropSize(patch.size ?? settings.size), active: patch.active ?? settings.active } }));
    setSettingsVersion(v => v + 1);
  };
  timeZoneRef.current = settings.timeZone;
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 30_000); return () => window.clearInterval(timer); }, []);
  const day = editorialDay(now, settings);

  const raw = useMemo(() => {
    const seen = new Set<string>();
    return [...(feedQuery.data?.pages.flatMap(p => p.polls) || []), ...(categoryFilter ? categoryQuery.data?.pages.flatMap(p => p.polls) || [] : []), ...(collectionId ? collectionQuery.data?.pages.flatMap(p => p.polls) || [] : [])].filter(p => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    }) as SourcePoll[];
  }, [feedQuery.data, categoryQuery.data, categoryFilter, collectionQuery.data, collectionId]);
  // A pack-only question is answered inside its brand pack, never as a separate Home card.
  const eligible = useMemo(() => raw.filter(p => !isPackOnly(p) && questionEligibleFor(
    !collectionId && !categoryFilter && isHomeVideoTest(p.id, now.getTime()) ? { ...p, target_country: null, target_countries: [], target_gender: null, target_age_range: null } : p,
    { signedIn: !!user, market, gender: profile?.gender, ageRange: profile?.age_range }, marketCode,
  )), [raw, user, profile, market, collectionId, categoryFilter, now]);
  const ids = useMemo(() => eligible.map(p => p.id), [eligible]);
  const baseIds = useMemo(() => new Set(feedQuery.data?.pages.flatMap(page => page.polls.map(p => p.id)) || []), [feedQuery.data]);
  const dropCandidates = useMemo(() => ids.filter(id => baseIds.has(id)), [ids, baseIds]);
  const idsKey = ids.join(',');
  const friendsQuery = useFriendsOnPolls(ids);
  const savedDrop = useMemo(() => {
    if (!user || !day) return null;
    try { return localStorage.getItem(dropStorageKey(user.id, market, day)); } catch { return null; }
  }, [user?.id, market, day, settings.size, idsKey]);
  // Yesterday's results: the Drop this person was given yesterday on this device; when they did not
  // open the app yesterday, the questions released during yesterday's Drop day. Members only, like the Drop.
  const yesterday = day ? shiftDay(day, -1) : null;
  const yesterdaySaved = useMemo(() => {
    if (!user || !yesterday) return [];
    try { return savedDropIds(localStorage.getItem(dropStorageKey(user.id, market, yesterday))); } catch { return []; }
  }, [user?.id, market, yesterday]);
  const yesterdayQuery = useQuery({ queryKey: ['home-v2-yesterday', user?.id, market, yesterday, settings.hour, yesterdaySaved.join(',')], enabled: !!user && !!profile && !!yesterday && !!day, staleTime: 60_000, queryFn: async () => {
    let rows: SourcePoll[] = [];
    if (yesterdaySaved.length) {
      const { data, error } = await supabase.from('polls').select(POLL_SELECT).in('id', yesterdaySaved);
      if (error) throw error;
      rows = yesterdaySaved.map(id => (data as unknown as SourcePoll[] || []).find(p => p.id === id)).filter((p): p is SourcePoll => !!p);
    } else {
      const from = dropStartAt(yesterday!, settings)?.toISOString(), to = dropStartAt(day!, settings)?.toISOString();
      if (!from || !to) return { rows, counts: [] };
      const { data, error } = await supabase.from('polls').select(POLL_SELECT).eq('is_active', true).is('campaign_id', null)
        .or(`and(starts_at.gte.${from},starts_at.lt.${to}),and(starts_at.is.null,created_at.gte.${from},created_at.lt.${to})`)
        .order('created_at').order('id').limit(40);
      if (error) throw error;
      rows = (data as unknown as SourcePoll[]) || [];
    }
    // Same genuine-only aggregate as the feed; unreadable counts hide results, never the questions.
    let counts: Awaited<ReturnType<typeof fetchGenuineCounts>> = [];
    try { counts = rows.length ? await fetchGenuineCounts(rows.map(p => p.id)) : []; } catch { counts = []; }
    return { rows, counts };
  }});
  const yesterdaySources = useMemo(() => (yesterdayQuery.data?.rows || []).filter(p => !isPackOnly(p) && questionEligibleFor(p, { signedIn: !!user, market, gender: profile?.gender, ageRange: profile?.age_range }, marketCode)), [yesterdayQuery.data, user, profile, market]);
  const yesterdayKey = yesterdaySources.map(p => p.id).join(',');
  const voteIds = useMemo(() => [...new Set([...ids, ...restoreDrop(savedDrop, [], settings.size), ...yesterdaySources.map(p => p.id)])], [idsKey, savedDrop, settings.size, yesterdayKey]);
  // Counts and the person's answers stay on screen while a new batch loads, so cards do not flicker or move.
  const evidenceQuery = useQuery({ queryKey: ['home-v2-source-counts', idsKey], enabled: ids.length > 0, placeholderData: keepPreviousData, queryFn: async () => {
    // Server aggregate of genuine votes: the same totals for guests, members and admins, without exposing vote rows.
    // A missing/unreadable genuine-only source suppresses evidence, not the voting experience.
    try { return await fetchGenuineCounts(ids); } catch { return []; }
  }});
  // Card header for questions older than seven days: genuine picks made today (device's day), from the same server aggregate.
  const dayStart = useMemo(() => { const start = new Date(now); start.setHours(0, 0, 0, 0); return start.toISOString(); }, [now.toDateString()]);
  const olderIds = useMemo(() => eligible.filter(p => !isRecent(p.starts_at || p.created_at, now.getTime())).map(p => p.id), [eligible, dayStart]);
  const todayQuery = useQuery({ queryKey: ['home-v2-today-picks', dayStart, olderIds.join(',')], enabled: olderIds.length > 0, placeholderData: keepPreviousData, staleTime: 5 * 60_000, queryFn: async () => {
    // Unreadable activity just leaves the header as "Versa · category".
    try { return await fetchGenuineWindowCounts(dayStart, { pollIds: olderIds }); } catch { return []; }
  }});
  const todayPicks = useMemo(() => new Map((todayQuery.data || []).map(row => [row.poll_id, row.real_votes_a + row.real_votes_b])), [todayQuery.data]);
  const votesQuery = useQuery({ queryKey: ['home-v2-votes', user?.id, voteIds.join(',')], enabled: !authLoading && (!user || voteIds.length > 0), placeholderData: keepPreviousData, queryFn: async () => {
    if (!user) {
      try {
        const records: GuestVoteRecord[] = JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]');
        return Object.fromEntries(records.filter(v => v.choice === 'A' || v.choice === 'B').map(v => [v.pollId, v.choice])) as Record<string, Choice>;
      } catch { return {}; }
    }
    const { data, error } = await supabase.from('votes').select('poll_id,choice').eq('user_id', user.id).in('poll_id', voteIds);
    if (error) throw error;
    return Object.fromEntries((data || []).filter(v => v.choice === 'A' || v.choice === 'B').map(v => [v.poll_id, v.choice])) as Record<string, Choice>;
  }});
  const votes = votesQuery.data || {};
  useEffect(() => {
    if (authLoading || !user || !profile) return;
    let cancelled = false;
    void migrateGuestVotesToUser(user.id, profile).then(inserted => {
      if (cancelled || !inserted) return;
      for (const key of ['home-v2-votes', 'home-v2-source-counts', 'ask-credits', 'user-voted-ids', 'user-vote-count', 'daily-queue-voted']) {
        qc.invalidateQueries({ queryKey: [key] });
      }
    });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, profile, qc]);
  const toPreview = (p: SourcePoll, counts: { real_votes_a?: number; real_votes_b?: number } | undefined): PreviewPoll => {
    // Invented draft examples never become claims about real people.
    const evidence = validEvidence(counts?.real_votes_a, counts?.real_votes_b, p.tags?.includes('home-v2-example') ? 'example' : 'recorded');
    const media = questionMedia(p);
    // Layout from the question's media or Admin's choice; the feed mixes it so one layout never shows three times running.
    const { layout: format, alt: altFormat } = homeLayout(p);
    const crop = homeSplitCrop(p.id);
    return { id: p.id, format, altFormat, sourceKind: 'poll', category: { en: categoryLabel(p.category, 'en'), ar: categoryLabel(p.category, 'ar') },
      question: { en: p.question, ar: p.question_ar || p.question }, optionA: { en: p.option_a, ar: p.option_a_ar || p.option_a }, optionB: { en: p.option_b, ar: p.option_b_ar || p.option_b },
      context: p.subtitle && !isDecorativeSubtitle(p.subtitle) ? { en: p.subtitle, ar: p.subtitle_ar || p.subtitle } : undefined,
      heroImage: media.kind === 'full-video' ? media.poster : media.stillA, imageA: media.stillA, imageB: media.stillB, imageAPosition: crop?.a, imageBPosition: crop?.b,
      ...(media.video ? { video: media.video } : {}), ...(media.videoA ? { videoA: media.videoA } : {}), ...(media.videoB ? { videoB: media.videoB } : {}), aiHost: media.video && p.tags?.includes('ai-host') ? true : undefined, votes: evidence.total, votesA: evidence.kind === 'unavailable' ? undefined : counts?.real_votes_a, votesB: evidence.kind === 'unavailable' ? undefined : counts?.real_votes_b, percentA: evidence.percentA, evidenceKind: evidence.kind,
      releasedAt: p.starts_at || p.created_at || undefined, picksToday: todayPicks.get(p.id), endsAt: p.ends_at || undefined, hotTake: Boolean(p.is_hot_take),
      tabs: ['for-you', 'trending', 'local'], insight: { en: t('More evidence is needed for a reliable finding.'), ar: 'لسه محتاجين أدلة أكتر عشان نعرض نتيجة موثوقة.' } };
  };
  const polls: PreviewPoll[] = useMemo(() => eligible.map(p => toPreview(p, evidenceQuery.data?.find(r => r.poll_id === p.id))), [eligible, evidenceQuery.data, todayPicks, t]);

  const dropIds = useMemo(() => {
    if (!user || !day || !ids.length || votesQuery.isLoading) return [];
    const key = dropStorageKey(user.id, market, day);
    let saved: string | null = null;
    try { saved = localStorage.getItem(key); } catch { /* storage unavailable */ }
    // Stable editorial selection persists independently of publishing capacity and vote progress.
    const next = dropSnapshot(saved, dropCandidates, settings.size, votes);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* votes remain authoritative */ }
    return next.slice(0, settings.size);
  }, [user?.id, market, day, idsKey, settings.size, votesQuery.isLoading, votes, dropCandidates]);
  const dropPolls = dropIds.map(id => polls.find(p => p.id === id)).filter((p): p is PreviewPoll => !!p);
  // Shown only once today's Drop is known, so a question never sits in both.
  const dropReady = !!user && !!day && ids.length > 0 && !votesQuery.isLoading;
  const yesterdayPolls: PreviewPoll[] = useMemo(() => {
    if (!dropReady) return [];
    const slides = yesterdaySlides(yesterdaySources, dropIds, settings.size);
    return slides.map(p => toPreview(p, yesterdayQuery.data?.counts.find(r => r.poll_id === p.id)));
  }, [dropReady, yesterdaySources, dropIds.join(','), settings.size, yesterdayQuery.data, t]);
  // Release order from the collection query (newest first); eligibility and targeting already applied above.
  const collectionPolls = useMemo(() => (collectionId ? collectionQuery.data?.pages.flatMap(p => p.polls) || [] : [])
    .map(source => polls.find(p => p.id === source.id)).filter((p): p is PreviewPoll => !!p), [collectionId, collectionQuery.data, polls]);

  const liveQuery = useQuery({ queryKey: ['home-v2-live-asks', user?.id, market], enabled: !!user && !!profile, queryFn: async () => {
    const { data, error } = await supabase.from('live_asks').select('*').eq('status', 'active').gt('reveal_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    return (data || []).filter(a => a.asker_id !== user?.id && (!a.target_gender || a.target_gender === profile?.gender)
      && (!a.target_age_ranges?.length || a.target_age_ranges.includes(profile?.age_range || ''))
      && (!a.target_cities?.length || [profile?.city, profile?.city_of_residence].some(c => typeof c === 'string' && a.target_cities?.includes(c)))
      && (!a.target_countries?.length || a.target_countries.some(c => marketCode(c) === market)));
  }});
  const livePolls: PreviewPoll[] = (liveQuery.data || []).map(a => ({ id: a.id, sourceKind: 'live', format: 'live',
    category: { en: 'Community Live Ask', ar: 'سؤال مباشر من المجتمع' }, question: { en: a.question, ar: a.question }, optionA: { en: a.option_a, ar: a.option_a }, optionB: { en: a.option_b, ar: a.option_b },
    heroImage: a.photo_url, imageA: a.photo_url, imageB: a.photo_url, votes: 0, percentA: 0, evidenceKind: 'unavailable', tabs: ['for-you', 'local'], releasedAt: a.created_at }));

  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`home-v2-source-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'polls' }, () => { qc.invalidateQueries({ queryKey: ['live-debate-feed-infinite'] }); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_asks' }, () => { qc.invalidateQueries({ queryKey: ['home-v2-live-asks'] }); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, qc]);

  const vote = useCallback(async (pollId: string, choice: Choice): Promise<HomeUnlockVoteProgress | null> => {
    if (livePolls.some(p => p.id === pollId)) { navigate(`/live-ask/${pollId}`); return; }
    if (pendingRef.current || votes[pollId]) return;
    const poll = eligible.find(p => p.id === pollId) || yesterdaySources.find(p => p.id === pollId);
    if (!poll) throw new Error(t('This question is not available for your account.'));
    const traitTag = enableUnlockProgress ? (choice === 'A' ? poll.option_a_tag : poll.option_b_tag) : null;
    if (!user) {
      // Five display-only guest picks; the sixth is saved as well and opens Sign Up. No database write or credit award.
      const previousVotes = guestVoteCount();
      const step = guestPickStep(previousVotes);
      if (step !== 'join') recordGuestPick({ pollId, choice, category: poll.category || null, ...(traitTag ? { traitTag } : {}) });
      if (step !== 'show') {
        try { sessionStorage.setItem('versa_vote_intent', pollId); } catch { /* storage unavailable */ }
        navigate('/auth?mode=signup&reason=vote');
        return null;
      }
      await votesQuery.refetch();
      qc.invalidateQueries({ queryKey: ['user-vote-count'] });
      if (!enableUnlockProgress) return null;
      let traitCount: number | undefined;
      if (traitTag) {
        try {
          const records = JSON.parse(localStorage.getItem('versa_guest_votes_data') || '[]') as { traitTag?: string }[];
          traitCount = records.filter(record => record.traitTag === traitTag).length;
        } catch { /* trait toast is skipped when device history cannot be read */ }
      }
      return { previousVotes, votes: guestVoteCount(), previousStreak: 0, streak: 0, traitTag, traitCount, includeIdentity: true };
    }
    if (!profile) throw new Error(t('This question is not available for your account.'));
    pendingRef.current = true;
    setPendingId(pollId);
    try {
      const previousProgress = enableUnlockProgress
        ? unlockProgressQuery.data ?? (await unlockProgressQuery.refetch()).data ?? null
        : null;
      const before = await creditsQuery.refetch();
      // Same production vote API and vote-time demographic snapshot. Server triggers own all awards.
      const { error } = await supabase.from('votes').insert({ poll_id: pollId, user_id: user.id, choice, category: poll.category || null,
        voter_country: profile.country, voter_age_range: profile.age_range, voter_gender: profile.gender, voter_city: profile.city });
      if (error?.code === '23505') {
        await Promise.all([votesQuery.refetch(), unlockProgressQuery.refetch()]);
        return null;
      }
      if (error) throw error;
      const traitRequest = enableUnlockProgress && traitTag
        ? Promise.resolve(supabase.rpc('get_user_voting_traits', { p_user_id: user.id })).catch(() => ({ data: [], error: null }))
        : Promise.resolve({ data: [], error: null });
      const [, , , , afterProgressResult, traitResult] = await Promise.all([
        votesQuery.refetch(),
        evidenceQuery.refetch(),
        olderIds.includes(pollId) ? todayQuery.refetch() : null,
        yesterdaySources.some(p => p.id === pollId) ? yesterdayQuery.refetch() : null,
        enableUnlockProgress ? unlockProgressQuery.refetch() : Promise.resolve({ data: null }),
        traitRequest,
      ]);
      const after = await creditsQuery.refetch();
      setAward(!error ? Math.max(0, (after.data ?? 0) - (before.data ?? 0)) : 0);
      for (const key of ['user-voted-ids', 'user-vote-choices', 'user-vote-count', 'daily-queue-voted']) qc.invalidateQueries({ queryKey: [key] });
      const afterProgress = afterProgressResult.data;
      if (!enableUnlockProgress || !previousProgress || !afterProgress) return null;
      const traitCount = traitTag
        ? Number((traitResult.data || []).find((row: { tag: string; vote_count: number | string }) => row.tag === traitTag)?.vote_count || 0)
        : undefined;
      return {
        previousVotes: previousProgress.votes,
        votes: afterProgress.votes,
        previousStreak: previousProgress.streak,
        streak: afterProgress.streak,
        traitTag,
        traitCount,
        includeIdentity: true,
      };
    } finally { pendingRef.current = false; setPendingId(null); }
  }, [user, profile, eligible, yesterdaySources, yesterdayQuery, votes, voteIds, pendingId, livePolls, navigate, t, creditsQuery, votesQuery, evidenceQuery, unlockProgressQuery, enableUnlockProgress, qc]);
  return { polls, livePolls, votes, dropPolls, dropIds, yesterdayPolls, yesterday, day, market, settings, configureDrop, now, credits: creditsQuery.data ?? 0, award, clearAward: () => setAward(0), vote, pendingId, friendsByPoll: friendsQuery.data || {}, interests: profile?.category_interests || [], personal, fresh, pagesLoaded: feedQuery.data?.pages.length ?? 0,
    loading: authLoading || feedQuery.isLoading || votesQuery.isLoading, error: feedQuery.error || votesQuery.error,
    // True once the loaded questions have their own counts and answers, not a previous batch's.
    settled: !(authLoading || feedQuery.isLoading || votesQuery.isLoading) && !feedQuery.isFetchingNextPage && !votesQuery.isPlaceholderData && !evidenceQuery.isPlaceholderData && !evidenceQuery.isLoading && !(yesterdayQuery.isLoading && yesterdayQuery.fetchStatus !== 'idle'),
    hasMore: feedQuery.hasNextPage, loadMore: feedQuery.fetchNextPage, loadingMore: feedQuery.isFetchingNextPage, categoryLoading: !!categoryFilter && (categoryQuery.isLoading || categoryQuery.isFetchingNextPage), categoryHasMore: !!categoryFilter && categoryQuery.hasNextPage, categoryLoadMore: categoryQuery.fetchNextPage, categoryError: categoryFilter ? categoryQuery.error : null, reload: categoryFilter ? categoryQuery.refetch : feedQuery.refetch,
    collectionPolls, collectionLoading: !!collectionId && (authLoading || collectionQuery.isLoading || collectionQuery.isFetchingNextPage || votesQuery.isLoading), collectionHasMore: !!collectionId && collectionQuery.hasNextPage, collectionLoadMore: collectionQuery.fetchNextPage, collectionError: collectionId ? collectionQuery.error : null, collectionReload: collectionQuery.refetch };
}