import VersaLogo from '@/components/VersaLogo';
import VoteGestureArea from '@/components/poll/VoteGestureArea';
import VoteHint from '@/components/poll/VoteHint';
import { resultsReady } from '@/lib/resultGate';
import { STANDING_TEXT, earlyTallyText } from '@/lib/pickResult';
import { useVisiblePickResult } from '@/hooks/useVisiblePickResult';
import LowVotes from '@/components/poll/LowVotes';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { fetchGenuineResults } from '@/lib/genuineCounts';
import { useAuth } from '@/contexts/AuthContext';
import { getPollDisplayImageSrc } from '@/lib/pollImages';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowRight, Check } from 'lucide-react';
import { toast } from 'sonner';
import { lovable } from '@/integrations/lovable/index';
import { useLanguage } from '@/contexts/LanguageContext';
import { pollText } from '@/lib/pollText';
import { useT } from '@/hooks/useT';
import SharePreviewHead from '@/components/poll/SharePreviewHead';
import { guestChoices, recordGuestVote } from '@/lib/guestVoteMigration';
import { trackSignupStep } from '@/lib/visitTracking';
import { Link } from 'react-router-dom';


interface Poll {
  id: string;
  question: string;
  option_a: string;
  option_b: string;
  question_ar?: string | null;
  option_a_ar?: string | null;
  option_b_ar?: string | null;
  image_a_url: string | null;
  image_b_url: string | null;
  category: string | null;
}

type Phase = 'vote' | 'results' | 'friend-reveal' | 'signup' | 'continue';

export default function SharedPoll() {
  const { id } = useParams<{ id: string }>();
  return (
    <>
      <SharePreviewHead pollId={id} />
      <SharedPollPage />
    </>
  );
}

function SharedPollPage() {
  const { t } = useT();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang } = useLanguage();

  const sharerChoice = searchParams.get('c') as 'A' | 'B' | null;
  const sharerName = searchParams.get('by') || t('Your friend');

  const [poll, setPoll] = useState<Poll | null>(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<Phase>('vote');
  const [myChoice, setMyChoice] = useState<'A' | 'B' | null>(null);
  const [percentA, setPercentA] = useState(50);
  const [percentB, setPercentB] = useState(50);
  const [totalVotes, setTotalVotes] = useState(0);
  const [counts, setCounts] = useState({ a: 0, b: 0 });
  const instant = useVisiblePickResult(id, counts.a, counts.b, phase === 'results' ? myChoice : null, !user);
  const [isVoting, setIsVoting] = useState(false);
  const [showFriendChoice, setShowFriendChoice] = useState(false);

  // Guest continuation state
  const [extraPolls, setExtraPolls] = useState<Poll[]>([]);
  const [extraIndex, setExtraIndex] = useState(0);
  const [guestVoteCount, setGuestVoteCount] = useState(0);
  const [showNudge, setShowNudge] = useState(false);

  // Fetch the shared poll
  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data } = await supabase
        .from('polls')
        .select('id, question, option_a, option_b, image_a_url, image_b_url, category')
        .eq('id', id)
        .maybeSingle();
      setPoll(data);
      setLoading(false);
    })();
  }, [id]);

  // If user is logged in and already voted, show results with their previous choice
  useEffect(() => {
    if (!user || !id) return;
    (async () => {
      const { data: existing } = await supabase
        .from('votes')
        .select('choice')
        .eq('user_id', user.id)
        .eq('poll_id', id)
        .maybeSingle();
      // Back from Sign Up: the pick made here as a guest is being added to the account, so show it straight away.
      const choice = (existing?.choice as 'A' | 'B' | undefined) || guestChoices()[id];
      if (!choice) return;
      setMyChoice(choice);
      const results = await fetchGenuineResults([id]).catch(() => []);
      if (results?.[0]) {
        setPercentA(results[0].percent_a);
        setPercentB(results[0].percent_b);
        setTotalVotes(results[0].total_votes); setCounts({ a: results[0].votes_a, b: results[0].votes_b });
      }
      setPhase('results');
    })();
  }, [user, id]);

  // Admin analytics, step 1 of 3: this page's own sign-up prompt counts as the sign-up screen being shown.
  useEffect(() => { if (!user && (phase === 'signup' || showNudge)) void trackSignupStep('shown'); }, [user, phase, showNudge]);

  const handleVote = useCallback(async (choice: 'A' | 'B') => {
    if (!poll || isVoting) return;
    setIsVoting(true);
    setMyChoice(choice);

    // Insert vote if logged in
    if (user) {
      await supabase.from('votes').insert({
        poll_id: poll.id,
        user_id: user.id,
        choice,
        ...(poll.category ? { category: poll.category } : {}),
      });
    } else {
      // Kept on this device only, so it can become a real vote if the person signs up. Not counted until then.
      recordGuestVote({ pollId: poll.id, choice, category: poll.category || null });
    }

    // Fetch results
    const results = await fetchGenuineResults([poll.id]).catch(() => []);
    if (results?.[0]) {
      setPercentA(results[0].percent_a);
      setPercentB(results[0].percent_b);
      setTotalVotes(results[0].total_votes); setCounts({ a: results[0].votes_a, b: results[0].votes_b });
    }

    setPhase('results');
    setIsVoting(false);
  }, [poll, isVoting, user]);

  const handleNextFromResults = useCallback(() => {
    if (sharerChoice) {
      setPhase('friend-reveal');
    } else if (!user) {
      setPhase('signup');
    } else {
      navigate('/home', { replace: true });
    }
  }, [sharerChoice, user, navigate]);

  const handleAfterFriendReveal = useCallback(() => {
    if (!user) {
      setPhase('signup');
    } else {
      navigate('/home', { replace: true });
    }
  }, [user, navigate]);

  const handleSocialLogin = useCallback(async (provider: 'google' | 'apple') => {
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error(t('Sign in failed'));
      return;
    }
    if (result.redirected) return;
    navigate('/home', { replace: true });
  }, [navigate]);

  const handleSkipSignup = useCallback(async () => {
    // Load 5 more polls for guest continuation
    const { data } = await supabase
      .from('polls')
      .select('id, question, option_a, option_b, image_a_url, image_b_url, category')
      .eq('is_active', true)
      .neq('id', id!)
      .limit(5);
    setExtraPolls(data || []);
    setExtraIndex(0);
    setGuestVoteCount(0);
    setPhase('continue');
  }, [id]);

  // Guest continuation voting
  const handleGuestVote = useCallback(async (choice: 'A' | 'B') => {
    const currentPoll = extraPolls[extraIndex];
    if (!currentPoll || isVoting) return;
    setIsVoting(true);

    // Track guest vote count
    const newCount = guestVoteCount + 1;
    setGuestVoteCount(newCount);

    // Show nudge every 5 votes
    if (newCount % 5 === 0) {
      setShowNudge(true);
      setIsVoting(false);
      return;
    }

    // Move to next poll
    if (extraIndex + 1 < extraPolls.length) {
      setExtraIndex(extraIndex + 1);
    } else {
      // Ran out of extra polls, show signup
      setPhase('signup');
    }
    setIsVoting(false);
  }, [extraPolls, extraIndex, isVoting, guestVoteCount]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!poll) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6 gap-4">
        <p className="text-lg font-semibold text-foreground">{t('Poll not found')}</p>
        <Button onClick={() => navigate('/')}>{t('Go to Versa')}</Button>
      </div>
    );
  }

  // ── VOTE PHASE ──
  if (phase === 'vote') {
    const pt = pollText(poll, lang);
    const imgA = getPollDisplayImageSrc({ imageUrl: poll.image_a_url, option: poll.option_a, question: poll.question, side: 'A' });
    const imgB = getPollDisplayImageSrc({ imageUrl: poll.image_b_url, option: poll.option_b, question: poll.question, side: 'B' });

    return (
      <div className="min-h-screen flex flex-col bg-[#0F172A]">
        {/* Header */}
        <div className="pt-safe px-4 pt-6 pb-2 text-center">
          <VersaLogo size="sm" className="mb-3 [&_img]:!h-3" />
          <p className="text-sm text-white/60 italic">
            {t('{n} voted on this — what would you choose?', { n: sharerName })}
          </p>
        </div>

        {/* Question */}
        <div className="px-6 py-4 text-center">
          <h1 className="text-xl font-bold text-white leading-tight" dir="auto">{pt.question}</h1>
        </div>

        {/* Options */}
        <VoteGestureArea onVote={handleVote} enabled={!isVoting} className="relative flex-1 flex flex-col justify-center px-4 gap-4 pb-8">
          <VoteHint label={t('Swipe or tap to choose')} />
          {/* Option A */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => handleVote('A')}
            disabled={isVoting}
            data-vote-side="A"
            className="relative rounded-2xl overflow-hidden aspect-[16/10] w-full"
          >
            <img src={imgA} alt={pt.optionA} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4">
              <p className="text-white font-bold text-lg text-left" dir="auto">{pt.optionA}</p>
            </div>
          </motion.button>

          <div className="text-center text-white/30 text-xs font-bold tracking-widest">{t('OR')}</div>

          {/* Option B */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => handleVote('B')}
            disabled={isVoting}
            data-vote-side="B"
            className="relative rounded-2xl overflow-hidden aspect-[16/10] w-full"
          >
            <img src={imgB} alt={pt.optionB} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4">
              <p className="text-white font-bold text-lg text-left" dir="auto">{pt.optionB}</p>
            </div>
          </motion.button>
        </VoteGestureArea>

        {isVoting && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 z-50">
            <Loader2 className="h-8 w-8 animate-spin text-white" />
          </div>
        )}
      </div>
    );
  }

  // ── RESULTS PHASE (share-style card) ──
  if (phase === 'results' && myChoice) {
    const pt = pollText(poll, lang);
    const userPercent = myChoice === 'A' ? percentA : percentB;
    const imgA = getPollDisplayImageSrc({ imageUrl: poll.image_a_url, option: poll.option_a, question: poll.question, side: 'A' });
    const imgB = getPollDisplayImageSrc({ imageUrl: poll.image_b_url, option: poll.option_b, question: poll.question, side: 'B' });
    const winnerIsA = percentA >= percentB;
    // A guest's pick is shown on their own screen only; it is never saved or counted.
    const shownA = instant?.mode === 'full' ? instant.percentA : percentA;
    const shownB = instant?.mode === 'full' ? instant.percentB : percentB;

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F172A] px-5 py-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm"
        >
          <div className="rounded-3xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <VersaLogo size="sm" className="[&_img]:!h-[10px]" />
              <span className="text-[10px] font-semibold tracking-wider uppercase text-gray-400">{t('Result')}</span>
            </div>

            <div className="px-5 pb-4">
              <h2 className="text-base font-bold text-gray-900 leading-snug" dir="auto">{pt.question}</h2>
            </div>

            <div className="grid grid-cols-2 gap-1 px-1">
              {(['A', 'B'] as const).map((side) => {
                const isMine = myChoice === side;
                const isWinner = side === 'A' ? winnerIsA : !winnerIsA;
                const pct = side === 'A' ? shownA : shownB;
                const label = side === 'A' ? pt.optionA : pt.optionB;
                const img = side === 'A' ? imgA : imgB;
                return (
                  <div key={side} className="relative aspect-[4/5] rounded-2xl overflow-hidden">
                    <img src={img} alt={label} className="w-full h-full object-cover" />
                    {isMine && <div className="absolute inset-0 ring-4 ring-inset ring-[#2563EB] rounded-2xl pointer-events-none" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    {isMine && (
                      <div className="absolute top-2 left-2 flex items-center gap-1 bg-[#2563EB] text-white text-[10px] font-bold px-2 py-1 rounded-full">
                        <Check className="h-3 w-3" /> {t('YOUR PICK')}
                      </div>
                    )}
                    <div className="absolute bottom-0 left-0 right-0 p-3">
                      <p className="text-white text-[11px] font-semibold leading-tight line-clamp-2 mb-1">{label}</p>
                      {(instant ? instant.mode === 'full' : resultsReady(totalVotes)) && <span className={`text-2xl font-black ${isWinner ? 'text-white' : 'text-white/70'}`}>{pct}%</span>}
                      {(instant ? instant.mode === 'full' : resultsReady(totalVotes)) && <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/30"><span className="block h-full bg-white" style={{ width: `${pct}%` }} /></span>}
                      {!(instant ? instant.mode === 'full' : resultsReady(totalVotes)) && instant && <span data-testid={`shared-count-${side}`} className="text-2xl font-black text-white">{side === 'A' ? instant.votesA : instant.votesB}</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-5 text-center">
              {(instant ? instant.mode === 'full' : resultsReady(totalVotes)) ? <>
              <p className="text-xs uppercase tracking-wider text-gray-400 font-semibold mb-1">{t("You're with")}</p>
              <p className="text-4xl font-black text-gray-900 leading-none">
                {myChoice === 'A' ? shownA : shownB}<span className="text-2xl">%</span>
              </p>
              <p className="text-xs text-gray-500 mt-1">{t('of {n} voters', { n: (instant?.total ?? totalVotes).toLocaleString() })}</p>
              </> : <p className="text-sm font-semibold text-gray-700">{instant ? earlyTallyText(instant, pt.optionA, pt.optionB, t, lang) : <LowVotes total={totalVotes} />}</p>}
              {instant?.mode === 'full' && <p data-testid="shared-standing" className="mt-2 text-sm font-bold text-[#2563EB]">{t(STANDING_TEXT[instant.standing])}</p>}
              {instant && !user && <button type="button" onClick={() => navigate('/auth')} data-testid="shared-sign-in" className="mt-2 text-sm font-semibold text-[#2563EB] underline">{t('Sign in so your pick counts')}</button>}
            </div>

            <div className="px-5 pb-5">
              <Button
                onClick={handleNextFromResults}
                className="w-full h-12 rounded-2xl font-bold gap-2 bg-[#2563EB] hover:bg-[#1d4ed8] text-white"
              >
                {t('Next')} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <p className="text-center text-[10px] tracking-widest uppercase text-white/30 mt-4 font-semibold">
            getversa.app
          </p>
        </motion.div>
      </div>
    );
  }

  // ── FRIEND REVEAL PHASE ──
  if (phase === 'friend-reveal' && myChoice && sharerChoice) {
    const sameChoice = myChoice === sharerChoice;
    const friendOption = sharerChoice === 'A' ? pollText(poll, lang).optionA : pollText(poll, lang).optionB;

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F172A] px-6">
        <AnimatePresence>
          {!showFriendChoice ? (
            <motion.div
              key="reveal-btn"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="text-center"
            >
              <p className="text-white/60 text-sm mb-6">{t('Curious what they picked?')}</p>
              <Button
                onClick={() => setShowFriendChoice(true)}
                className="h-14 px-8 rounded-2xl font-bold text-base gap-2"
                style={{ backgroundColor: '#2563EB' }}
              >
                {t('See how {n} voted', { n: sharerName })} <ArrowRight className="h-5 w-5" />
              </Button>
            </motion.div>
          ) : (
            <motion.div
              key="reveal-result"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center space-y-4"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', damping: 15 }}
                className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center ${
                  sameChoice ? 'bg-green-500/20' : 'bg-amber-500/20'
                }`}
              >
                <span className="text-4xl">{sameChoice ? '🤝' : '⚡'}</span>
              </motion.div>

              <h2 className="text-2xl font-bold text-white">
                {sameChoice ? t('You both chose the same!') : t('You chose differently!')}
              </h2>
              <p className="text-white/60 text-sm">
                {t('{n} chose', { n: sharerName })} <span className="text-white font-semibold">{friendOption}</span>
              </p>

              <Button
                onClick={handleAfterFriendReveal}
                className="mt-8 h-12 px-8 rounded-2xl font-bold gap-2"
                style={{ backgroundColor: '#2563EB' }}
              >
                {t('Continue')} <ArrowRight className="h-5 w-5" />
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // ── SIGNUP PHASE ──
  if (phase === 'signup') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F172A] px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-6 max-w-sm w-full"
        >
          <VersaLogo size="sm" className="[&_img]:!h-3" />
          <h2 className="text-xl font-bold text-white leading-tight">
            {t('Create a free account to save your votes and see your taste profile.')}
          </h2>

          <div className="space-y-3 pt-4">
            <Button
              onClick={() => handleSocialLogin('google')}
              className="w-full h-14 rounded-2xl font-bold text-base gap-3 bg-white text-gray-900 hover:bg-gray-100"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
              {t('Continue with Google')}
            </Button>
            <Button
              onClick={() => handleSocialLogin('apple')}
              className="w-full h-14 rounded-2xl font-bold text-base gap-3 bg-white text-gray-900 hover:bg-gray-100"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
              {t('Continue with Apple')}
            </Button>
          </div>

          <p className="text-xs leading-snug text-white/50" data-testid="shared-signup-legal">
            {t("By continuing you confirm you're 18+ and agree to the")}{' '}
            <Link to="/terms" className="underline">{t('Terms')}</Link> {t('and')}{' '}
            <Link to="/privacy" className="underline">{t('Privacy Policy')}</Link>.
          </p>
          <button
            onClick={() => navigate('/auth?mode=signup')}
            className="text-white/70 text-sm font-semibold underline underline-offset-4 hover:text-white transition-colors"
          >
            {t('Sign up with email')}
          </button>

          <button
            onClick={handleSkipSignup}
            className="block mx-auto text-white/40 text-sm font-medium pt-2 hover:text-white/60 transition-colors"
          >
            {t('Skip for now')}
          </button>
        </motion.div>
      </div>
    );
  }

  // ── CONTINUE PHASE (Guest extra polls) ──
  if (phase === 'continue') {
    const currentPoll = extraPolls[extraIndex];

    // Nudge overlay
    if (showNudge) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F172A] px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center space-y-5 max-w-sm"
          >
            <p className="text-3xl">🔥</p>
            <h2 className="text-lg font-bold text-white">{t("You've voted on {n} polls!", { n: guestVoteCount })}</h2>
            <p className="text-white/50 text-sm">
              {t('Create a free account to save your votes and discover your taste profile.')}
            </p>
            <div className="space-y-3 pt-2">
              <Button
                onClick={() => handleSocialLogin('google')}
                className="w-full h-12 rounded-2xl font-bold gap-3 bg-white text-gray-900 hover:bg-gray-100"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                {t('Continue with Google')}
              </Button>
              <Button
                onClick={() => handleSocialLogin('apple')}
                className="w-full h-12 rounded-2xl font-bold gap-3 bg-white text-gray-900 hover:bg-gray-100"
              >
                {t('Continue with Apple')}
              </Button>
            </div>
            <p className="text-xs leading-snug text-white/50" >
              {t("By continuing you confirm you're 18+ and agree to the")}{' '}
              <Link to="/terms" className="underline">{t('Terms')}</Link> {t('and')}{' '}
              <Link to="/privacy" className="underline">{t('Privacy Policy')}</Link>.
            </p>
            <button
              onClick={() => navigate('/auth?mode=signup')}
              className="block mx-auto text-white/70 text-sm font-semibold underline underline-offset-4 hover:text-white transition-colors"
            >
              {t('Sign up with email')}
            </button>
            <button
              onClick={() => setShowNudge(false)}
              className="block mx-auto text-white/40 text-sm hover:text-white/60"
            >
              {t('Keep voting')}
            </button>
          </motion.div>
        </div>
      );
    }

    if (!currentPoll) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-[#0F172A] px-6 gap-4">
          <p className="text-white text-lg font-bold">{t("You're all caught up! 🎉")}</p>
          <Button onClick={() => setPhase('signup')} className="rounded-2xl">
            {t('Create account to continue')}
          </Button>
        </div>
      );
    }

    const gPt = pollText(currentPoll, lang);
    const gImgA = getPollDisplayImageSrc({ imageUrl: currentPoll.image_a_url, option: currentPoll.option_a, question: currentPoll.question, side: 'A' });
    const gImgB = getPollDisplayImageSrc({ imageUrl: currentPoll.image_b_url, option: currentPoll.option_b, question: currentPoll.question, side: 'B' });

    return (
      <div className="min-h-screen flex flex-col bg-[#0F172A]">
        <div className="pt-safe px-4 pt-6 pb-2 text-center">
          <VersaLogo size="sm" className="[&_img]:!h-3" />
        </div>
        <div className="px-6 py-4 text-center">
          <h1 className="text-xl font-bold text-white leading-tight" dir="auto">{gPt.question}</h1>
        </div>
        <VoteGestureArea onVote={handleGuestVote} enabled={!isVoting} className="flex-1 flex flex-col justify-center px-4 gap-4 pb-8">
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => handleGuestVote('A')}
            disabled={isVoting}
            data-vote-side="A"
            className="relative rounded-2xl overflow-hidden aspect-[16/10] w-full"
          >
            <img src={gImgA} alt={gPt.optionA} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute bottom-4 left-4"><p className="text-white font-bold text-lg" dir="auto">{gPt.optionA}</p></div>
          </motion.button>
          <div className="text-center text-white/30 text-xs font-bold tracking-widest">{t('OR')}</div>
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={() => handleGuestVote('B')}
            disabled={isVoting}
            data-vote-side="B"
            className="relative rounded-2xl overflow-hidden aspect-[16/10] w-full"
          >
            <img src={gImgB} alt={gPt.optionB} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
            <div className="absolute bottom-4 left-4"><p className="text-white font-bold text-lg" dir="auto">{gPt.optionB}</p></div>
          </motion.button>
        </VoteGestureArea>
      </div>
    );
  }

  return null;
}
