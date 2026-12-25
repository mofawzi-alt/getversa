import VoteGestureArea from '@/components/poll/VoteGestureArea';
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import AppLayout from '@/components/layout/AppLayout';
import { ArrowLeft, Sparkles, Loader2, Share2 } from 'lucide-react';
import PollOptionImage from '@/components/poll/PollOptionImage';
import { toast } from 'sonner';
import EditorialCollection from '@/components/collection/EditorialCollection';
import PackResult from '@/components/campaign/PackResult';
import { useT } from '@/hooks/useT';
import { pollText } from '@/lib/pollText';
import { pickResult } from '@/lib/pickResult';
import { fetchGenuineCounts } from '@/lib/genuineCounts';
import { nextPackStep, orderPack, packSummaryTitle } from '@/lib/campaignPack';
import { guestChoices, guestPickStep, guestVoteCount, recordGuestPick } from '@/lib/guestVoteMigration';
import { shareOrigin } from '@/lib/sharePreview';

export default function BrandCampaign() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [voting, setVoting] = useState(false);
  const { t, lang } = useT();
  // A guest's picks live on this device only; they are shown to them and never counted.
  const [guestPicks, setGuestPicks] = useState<Record<string, 'A' | 'B'>>(() => guestChoices());
  // Which question is on screen; null until loaded, polls.length is the summary.
  const [step, setStep] = useState<number | null>(null);

  // Fetch campaign + polls + user votes
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['brand-campaign', id, user?.id],
    queryFn: async () => {
      if (!id) return null;
      const { data: campaign } = await supabase
        .from('poll_campaigns')
        .select('id, name, brand_name, brand_logo_url, description, release_at, expires_at, is_active, is_editorial, name_ar, description_ar, target_countries')
        .eq('id', id)
        .maybeSingle();
      if (!campaign) return null;

      const { data: links } = await supabase
        .from('campaign_polls')
        .select('poll_id')
        .eq('campaign_id', id);
      const pollIds = (links || []).map((l) => l.poll_id);

      const { data: polls } = await supabase
        .from('polls')
        .select('*')
        .in('id', pollIds);

      let votedMap: Record<string, string> = {};
      if (user && pollIds.length > 0) {
        const { data: votes } = await supabase
          .from('votes')
          .select('poll_id, choice')
          .eq('user_id', user.id)
          .in('poll_id', pollIds);
        votedMap = Object.fromEntries((votes || []).map((v) => [v.poll_id, v.choice]));
      }

      // The pack keeps the owner's question order, so question 1 always opens it.
      const ordered = orderPack(polls || []);

      return { campaign, polls: ordered, votedMap };
    },
    enabled: !!id,
  });

  const pollIds = (data?.polls || []).map(p => p.id);
  const idsKey = pollIds.join(',');
  // Genuine totals from the server aggregate; an unreadable source hides results, not the pack.
  const countsQuery = useQuery({
    queryKey: ['brand-campaign-counts', idsKey],
    enabled: pollIds.length > 0,
    queryFn: async () => { try { return await fetchGenuineCounts(pollIds); } catch { return null; } },
  });
  const answers: Record<string, 'A' | 'B'> = user ? ((data?.votedMap || {}) as Record<string, 'A' | 'B'>) : guestPicks;

  useEffect(() => { setStep(null); }, [id, user?.id]);
  useEffect(() => {
    if (step === null && data) setStep(nextPackStep(pollIds, answers, -1));
  }, [step, data, idsKey]);

  const total = pollIds.length;
  const completed = pollIds.filter(pollId => answers[pollId]).length;
  const resultFor = (pollId: string) => {
    if (!countsQuery.data) return null;
    const row = countsQuery.data.find(c => c.poll_id === pollId);
    return pickResult(row?.real_votes_a ?? 0, row?.real_votes_b ?? 0, answers[pollId], { uncountedPick: !user });
  };

  const handleVote = async (choice: 'A' | 'B') => {
    if (!data || step === null || step >= data.polls.length || voting) return;
    const poll = data.polls[step];
    if (answers[poll.id]) return;
    if (!user) {
      // Same guest allowance as Home: display-only picks, then the invitation to join.
      const guestStep = guestPickStep(guestVoteCount());
      if (guestStep !== 'join') recordGuestPick({ pollId: poll.id, choice, category: poll.category || null });
      if (guestStep !== 'show') {
        try { sessionStorage.setItem('versa_vote_intent', poll.id); } catch { /* storage unavailable */ }
        navigate('/auth?mode=signup&reason=vote');
        return;
      }
      setGuestPicks(prev => ({ ...prev, [poll.id]: choice }));
      return;
    }
    setVoting(true);
    try {
      // Snapshot user demographics onto vote (denormalized for analytics)
      const { data: profile } = await supabase
        .from('users')
        .select('gender, age_range, city, country')
        .eq('id', user.id)
        .maybeSingle();

      const { error } = await supabase.from('votes').insert({
        user_id: user.id,
        poll_id: poll.id,
        choice,
        category: poll.category,
        voter_gender: profile?.gender ?? null,
        voter_age_range: profile?.age_range ?? null,
        voter_city: profile?.city ?? null,
        voter_country: profile?.country ?? null,
      });
      if (error) throw error;
      await Promise.all([refetch(), countsQuery.refetch()]);
      queryClient.invalidateQueries({ queryKey: ['active-brand-campaign'] });
      queryClient.invalidateQueries({ queryKey: ['active-brand-campaigns'] });
    } catch (e: any) {
      toast.error(e.message || 'Vote failed');
    } finally {
      setVoting(false);
    }
  };

  const sharePack = async () => {
    const url = `${shareOrigin()}/campaign/${id}`;
    try {
      if (navigator.share) { await navigator.share({ title: data?.campaign.brand_name || data?.campaign.name || 'Versa', text: t('See how my picks compare on Versa'), url }); return; }
      await navigator.clipboard.writeText(url);
      toast.success(t('Link copied!'));
    } catch { /* the person closed the share sheet */ }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  if (!data) {
    return (
      <AppLayout>
        <div className="p-6 text-center">
          <p className="text-muted-foreground">Campaign not found.</p>
          <button onClick={() => navigate('/home')} className="mt-4 text-sm text-primary underline">
            Back to home
          </button>
        </div>
      </AppLayout>
    );
  }

  const { campaign } = data;
  // VERSA-owned editorial collections use the Home question cards and neutral wording.
  if (campaign.is_editorial) return <EditorialCollection campaign={campaign} />;
  const brand = campaign.brand_name || campaign.name;
  const onSummary = step !== null && step >= total;
  const currentPoll = step !== null && step < total ? data.polls[step] : null;
  const currentChoice = currentPoll ? answers[currentPoll.id] : undefined;
  const currentText = currentPoll ? pollText(currentPoll, lang) : null;
  const progressPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const sides = currentPoll && currentText ? [
    { side: 'A' as const, image: currentPoll.image_a_url, label: currentText.optionA, option: currentPoll.option_a },
    { side: 'B' as const, image: currentPoll.image_b_url, label: currentText.optionB, option: currentPoll.option_b },
  ] : [];

  return (
    <AppLayout>
      <div className="px-4 pt-3 pb-6 max-w-md mx-auto">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => navigate('/home')} className="p-2 -ml-2 rounded-full hover:bg-accent">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-primary font-semibold">{t('Brand Pack')}</div>
            <div className="text-base font-bold truncate">{brand}</div>
          </div>
          {campaign.brand_logo_url && (
            <img
              src={campaign.brand_logo_url}
              alt={brand}
              className="w-10 h-10 rounded-full object-cover border border-border"
            />
          )}
        </div>

        {/* Progress */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
            <span>{t('{done} of {total}', { done: completed, total })}</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {onSummary ? (
          <div data-testid="pack-summary">
            <h2 className="text-xl font-bold mb-4">{t(packSummaryTitle(campaign.target_countries))}</h2>
            <ol className="space-y-3">
              {data.polls.map((poll, index) => {
                const text = pollText(poll, lang);
                const choice = answers[poll.id];
                return (
                  <li key={poll.id} data-testid="pack-summary-item" className="rounded-2xl border border-border p-3">
                    <p className="text-sm font-bold leading-snug">{index + 1}. {text.question}</p>
                    {choice ? (
                      <>
                        <p data-testid="pack-summary-pick" className="mt-1 mb-2 text-xs text-muted-foreground">
                          {t('Your pick: {option}', { option: choice === 'A' ? text.optionA : text.optionB })}
                        </p>
                        {!countsQuery.isLoading && <PackResult pollId={poll.id} result={resultFor(poll.id)} optionA={text.optionA} optionB={text.optionB} choice={choice} testId="pack-summary-result" />}
                      </>
                    ) : null}
                  </li>
                );
              })}
            </ol>
            {!user && (
              <button type="button" onClick={() => navigate('/auth')} data-testid="pack-sign-in" className="mt-3 text-sm font-semibold text-primary underline">
                {t('Sign in so your pick counts')}
              </button>
            )}
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={sharePack}
                data-testid="pack-share"
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold"
              >
                <Share2 className="w-4 h-4" />
                {t('Share')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/home')}
                className="px-6 py-2.5 rounded-full border border-border text-sm font-semibold"
              >
                {t('Back to home')}
              </button>
            </div>
          </div>
        ) : currentPoll && currentText ? (
          <div>
            <h2 className="text-lg font-bold mb-1 leading-snug">{currentText.question}</h2>
            {currentText.subtitle && (
              <p className="text-xs text-muted-foreground mb-3">{currentText.subtitle}</p>
            )}
            <VoteGestureArea onVote={handleVote} enabled={!voting && !currentChoice} className="grid grid-cols-2 gap-2 mt-3">
              {sides.map(({ side, image, label, option }) => (
                <button
                  key={side}
                  data-vote-side={side}
                  data-testid={`pack-option-${side}`}
                  onClick={() => handleVote(side)}
                  disabled={voting || !!currentChoice}
                  aria-pressed={currentChoice === side}
                  className={`w-full aspect-[3/4] rounded-2xl overflow-hidden bg-muted relative active:scale-[0.98] transition-transform ${
                    currentChoice ? (currentChoice === side ? 'ring-2 ring-primary ring-offset-2' : 'opacity-60') : 'disabled:opacity-50'
                  }`}
                >
                  <PollOptionImage
                    imageUrl={image}
                    option={option}
                    question={currentPoll.question}
                    side={side}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/75 to-transparent">
                    <div className="text-white text-sm font-semibold text-center line-clamp-2">{label}</div>
                  </div>
                </button>
              ))}
            </VoteGestureArea>
            {currentChoice && (
              <div className="mt-4 rounded-2xl border border-border p-3">
                {!countsQuery.isLoading && <PackResult pollId={currentPoll.id} result={resultFor(currentPoll.id)} optionA={currentText.optionA} optionB={currentText.optionB} choice={currentChoice} />}
                {!user && (
                  <button type="button" onClick={() => navigate('/auth')} data-testid="pack-sign-in" className="mt-2 text-sm font-semibold text-primary underline">
                    {t('Sign in so your pick counts')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStep(nextPackStep(pollIds, answers, step ?? -1))}
                  data-testid="pack-next"
                  className="mt-3 w-full px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold"
                >
                  {t('Next →')}
                </button>
              </div>
            )}
            <div className="mt-4 text-center">
              <p className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" />
                {t('Question {n} of {total}', { n: (step ?? 0) + 1, total })}
              </p>
            </div>
          </div>
        ) : null}
      </div>
    </AppLayout>
  );
}
