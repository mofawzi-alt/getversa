import { useCallback, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { cardSound } from '@/lib/videoSound';
import { useImagePinch } from '@/hooks/useImagePinch';
import { useVoteGesture } from '@/hooks/useVoteGesture';
import VoteHint from '@/components/poll/VoteHint';
import { useNavigate } from 'react-router-dom';
import { chooseLabel, lowVoteLabel } from '@/lib/resultGate';
import { STANDING_TEXT, pickCountLabel, pickResult } from '@/lib/pickResult';
import { canShowPercentages, demoBreakdownVisible, isEarlyResult, previewSwipeChoice } from './previewState';
import { useGenderSplitTeaser } from '@/hooks/useGenderSplitTeaser';
import { playSwipeSound } from '@/lib/sounds';
import { hapticVote } from '@/lib/haptics';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import Button from './PreviewButton';
import PreviewShare from './PreviewShare';
import LikeButton from '@/components/poll/LikeButton';
import PollOptionImage from '@/components/poll/PollOptionImage';
import { motion } from 'framer-motion';
import { BarChart3, Check, ChevronRight, Eye, HandHeart, Maximize2, Radio, Share2, Sparkles, Users, Volume2, VolumeX } from 'lucide-react';
import { mapToVersaCategory } from '@/lib/categoryMeta';
import { timeAgo } from '@/lib/timeAgo';
import versaMark from '@/assets/versa-logo-icon.png';
import { type LocalizedText, type PreviewFormat, type PreviewLanguage, type PreviewPoll } from './previewData';

export type PreviewT = (key: string, vars?: Record<string, string | number>) => string;
type Choice = 'A' | 'B';

interface PreviewCardProps {
  poll: PreviewPoll;
  lang: PreviewLanguage;
  t: PreviewT;
  choice?: Choice;
  revealed: boolean;
  pending?: boolean;
  isDrop?: boolean;
  immersive?: boolean;
  /** Layout chosen by the feed's mixing; defaults to the question's own. */
  format?: PreviewFormat;
  /** Inside a swipeable collection: sideways movement belongs to the collection, so answering is by tap only. */
  inCarousel?: boolean;
  /** Inside a collection: moves to the following slide; shown beside the result line once answered. */
  onCarouselNext?: () => void;
  onVote: (pollId: string, choice: Choice) => void;
  onSkip: (pollId: string) => void;
  onReveal: (pollId: string) => void;
  onNext?: () => void;
  onImmersive: () => void;
}

const text = (value: LocalizedText, lang: PreviewLanguage) => value[lang];
const formatVotes = (votes: number, lang: PreviewLanguage) =>
  new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US', { notation: votes > 9999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(votes);

/** The number on an option once revealed: a percentage from ten genuine votes, the raw count after the person's own pick below that. */
function optionFigure(poll: PreviewPoll, side: Choice, choice: Choice | undefined, revealed: boolean, lang: PreviewLanguage): string | null {
  if (!revealed) return null;
  if (canShowPercentages(poll.votes, poll.evidenceKind)) return `${side === 'A' ? poll.percentA : 100 - poll.percentA}%`;
  const a = poll.votesA, b = poll.votesB;
  if (!choice || poll.evidenceKind !== 'recorded' || !Number.isInteger(a) || !Number.isInteger(b) || a! + b! === 0) return null;
  return formatVotes(side === 'A' ? a! : b!, lang);
}

/** One sound switch for the whole feed: off to start, stays on across video questions until turned off. */
function SoundButton({ t, light = false }: { t: PreviewT; light?: boolean }) {
  const on = useSyncExternalStore(cardSound.subscribe, cardSound.isOn);
  return (
    <Button
      type="button"
      data-testid="card-sound"
      aria-pressed={on}
      aria-label={on ? t('Mute video') : t('Unmute video')}
      onClick={(event) => { event.stopPropagation(); cardSound.set(!on); }}
      className={`grid h-8 w-8 flex-none place-items-center rounded-full ${light ? 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]' : 'border border-[rgb(var(--v2-on-accent-rgb)/0.25)] bg-[rgb(var(--v2-dark-rgb)/0.45)] text-[var(--v2-on-accent)]'}`}
    >
      {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
    </Button>
  );
}

/** Small post header on every question card: Versa · category · how long ago. */
function CardHeader({ poll, lang, t, onImmersive, hideExpand = false, sound = false }: Pick<PreviewCardProps, 'poll' | 'lang' | 't' | 'onImmersive'> & { hideExpand?: boolean; sound?: boolean }) {
  const ago = timeAgo(poll.releasedAt, Date.now(), lang);
  return (
    <div className="v2-card-head flex h-11 flex-none items-center gap-2 px-3">
      <img src={versaMark} alt="" className="h-6 w-6 flex-none rounded-full object-cover" />
      <p className="m-0 min-w-0 flex-1 truncate text-[12px] text-[var(--v2-muted)]">
        <strong className="font-extrabold text-[var(--v2-ink)]">Versa</strong>
        <span aria-hidden="true"> · </span><span className="v2-cat-name font-bold">{text(poll.category, lang)}</span>
        {ago && <><span aria-hidden="true"> · </span><time dateTime={poll.releasedAt}>{ago}</time></>}
      </p>
      {sound && <SoundButton t={t} light />}
      {!hideExpand && <Button type="button" onClick={onImmersive} aria-label={t('Full screen')} className="grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--v2-muted)]"><Maximize2 className="h-4 w-4" /></Button>}
    </div>
  );
}

function ResultBreakdown({ poll, lang, t }: Pick<PreviewCardProps, 'poll' | 'lang' | 't'>) {
  // Existing per-user alignment (own age group / city) and gender teaser; full cross-tabs stay admin/brand-only.
  const { profile } = useAuth();
  const age = profile?.age_range || null;
  const city = profile?.city || null;
  const enabled = poll.sourceKind === 'poll';
  const { data: demo } = useQuery({ queryKey: ['home-v2-demo', poll.id, age, city], enabled: enabled && !!(age || city), staleTime: 5 * 60_000, queryFn: async () => {
    const run = async (a: string | null, c: string | null) => {
      const { data } = await supabase.rpc('get_demographic_poll_result', { p_poll_id: poll.id, p_age_range: a, p_city: c } as any);
      const row = (data as any)?.[0];
      return row && demoBreakdownVisible(Number(row.demo_total)) ? { a: Number(row.demo_percent_a), total: Number(row.demo_total) } : null;
    };
    const [byAge, byCity] = await Promise.all([age ? run(age, null) : null, city ? run(null, city) : null]);
    return { byAge, byCity };
  }});
  const optA = text(poll.optionA, lang); const optB = text(poll.optionB, lang);
  const { data: gender } = useGenderSplitTeaser(enabled ? poll.id : '', optA, optB, poll.percentA, 100 - poll.percentA);
  const rows = [
    demo?.byAge && { label: t('People aged {age}', { age: age! }), ...demo.byAge },
    demo?.byCity && { label: t('People in {city}', { city: city! }), ...demo.byCity },
  ].filter(Boolean) as { label: string; a: number; total: number }[];
  if (!rows.length && !gender) return <p className="mb-0 mt-2 text-[10px] leading-snug text-[var(--v2-subtle)]">{t('Breakdowns appear once enough people vote.')}</p>;
  return (
    <div className="mt-2 space-y-1.5">
      {rows.map(r => (
        <div key={r.label} className="text-[10px]">
          <div className="flex justify-between font-bold"><span>{r.label}</span><span className="tabular-nums" dir="ltr">{r.a}% {optA} · {100 - r.a}% {optB}</span></div>
          <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[var(--v2-accent-soft)]"><div className="h-full bg-[var(--v2-accent)]" style={{ width: `${r.a}%` }} /></div>
        </div>
      ))}
      {gender && <p className="m-0 text-[10px] font-semibold text-[var(--v2-muted)]">{gender.text}</p>}
    </div>
  );
}

/** A card picture, or the question's video over it: muted, looping, playing only while on screen. Photos keep their own colours, with nothing laid over them. */
function CardMedia({ poll, side, alt }: { poll: PreviewPoll; side?: Choice; alt: string }) {
  const video = side ? (side === 'A' ? poll.videoA : poll.videoB) : poll.video;
  const still = side ? (side === 'A' ? poll.imageA : poll.imageB) : poll.heroImage;
  if (!video) return <img data-pinch-image src={still} alt={alt} className="absolute inset-0 h-full w-full object-cover" />;
  return (
    <div data-testid={`card-video-${side ?? 'full'}`} className="absolute inset-0">
      <PollOptionImage imageUrl={still || null} videoUrl={video} option={alt} question={poll.question.en} side={side ?? 'A'} soundToggle={false} followSound playGroup={poll.id} />
    </div>
  );
}

/** The answer box under the media: the option's name, then its result once revealed. */
function Answer({ poll, side, lang, choice, revealed }: { poll: PreviewPoll; side: Choice; lang: PreviewLanguage; choice?: Choice; revealed: boolean }) {
  const isA = side === 'A';
  const percent = isA ? poll.percentA : 100 - poll.percentA;
  const figure = optionFigure(poll, side, choice, revealed, lang);
  const chosen = choice === side;
  return (
    <span className="v2-answer" data-revealed={revealed}>
      {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <motion.span className="v2-answer-fill" initial={{ width: 0 }} animate={{ width: `${percent}%` }} />}
      <span className="v2-answer-label v2-option-label">{text(isA ? poll.optionA : poll.optionB, lang)}</span>
      {chosen && <Check className="h-4 w-4 flex-none" aria-label={text({ en: 'Your pick', ar: 'اختيارك' }, lang)} />}
      {figure && <span data-testid={`option-figure-${side}`} className="v2-answer-figure font-display">{figure}</span>}
    </span>
  );
}


/** Movement before a touch stops being a tap and its direction is locked. */
const SWIPE_LOCK_DISTANCE = 10;
const MOUSE_GESTURE = -1;

export default function PreviewCard(props: PreviewCardProps) {
  const { poll, lang, t, choice, revealed, isDrop, immersive, onVote, onSkip, onReveal, onNext, onImmersive } = props;
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const question = text(poll.question, lang);
  // Instant result after the person's own pick, from genuine votes only.
  const result = choice && poll.evidenceKind === 'recorded' ? pickResult(poll.votesA, poll.votesB, choice, { uncountedPick: !user }) : null;
  // What the options display: a guest's own pick is included on their screen only; poll.votes stays the genuine total that gates percentages.
  const shown: PreviewPoll = result ? { ...poll, votesA: result.votesA, votesB: result.votesB, percentA: result.mode === 'full' ? result.percentA : poll.percentA } : poll;
  const recordedCount = t(poll.votes === 1 ? '{count} recorded vote' : '{count} recorded votes', { count: formatVotes(poll.votes, lang) });
  const context = poll.context ? text(poll.context, lang) : null;
  const [authorName, authorPlace] = poll.author ? text(poll.author, lang).split(' · ') : ['', ''];
  const author = { name: authorName, place: authorPlace };
  // The feed may swap in the question's alternative layout so one layout never shows three times running.
  const format = props.format ?? poll.format;
  const isLive = format === 'live';
  const catKey = mapToVersaCategory(poll.category.en).toLowerCase().replace(/\s+/g, '-');
  // Full-screen and collection slides share one layout: the photo area takes the height left over.
  const fill = immersive || Boolean(props.inCarousel);
  const gesture = useRef<{ id: number; x: number; y: number; axis: 'x' | 'y' | null } | null>(null);
  const suppressClick = useRef(false);
  const voteChoice = (side: Choice) => {
    if (revealed || props.pending) return;
    void hapticVote();
    onVote(poll.id, side);
  };

  const label = (side: Choice) => text(side === 'A' ? poll.optionA : poll.optionB, lang);
  const answerProps = (side: Choice) => ({ type: 'button' as const, onClick: () => voteChoice(side), disabled: revealed, 'data-chosen': choice === side, 'data-vote-side': side, 'aria-label': label(side) });
  const answers = (
    <div className="v2-answers grid grid-cols-2 gap-2">
      {(['A', 'B'] as Choice[]).map(side => (
        <Button key={side} {...answerProps(side)} className="block min-w-0 text-start disabled:cursor-default">
          <Answer poll={shown} side={side} lang={lang} choice={choice} revealed={revealed} />
        </Button>
      ))}
    </div>
  );
  // Short questions read bigger; long ones step down so the headline stays within two lines.
  const size = question.length > 72 ? 'v2-q-xs' : question.length > 52 ? 'v2-q-sm' : question.length > 34 ? 'v2-q-md' : 'v2-q-lg';
  const heading = (
    <div className="px-3">
      <h2 className={`v2-q font-display ${size}`}>{question}</h2>
      {context && <p className="v2-ctx">{context}</p>}
    </div>
  );
  const header = (sound = false) => <CardHeader poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} sound={sound} />;

  const breakdownToggle = <Button type="button" onClick={() => setShowBreakdown(value => !value)} className="flex min-h-11 items-center gap-1 text-[10px] font-bold text-[var(--v2-accent)]"><BarChart3 className="h-3.5 w-3.5" />{showBreakdown ? t('Hide breakdown') : t('Explore the breakdown')}</Button>;

  // Mouse drag (desktop preview); fingers are handled by useVoteGesture below.
  const begin = (id: number, x: number, y: number) => {
    suppressClick.current = id !== MOUSE_GESTURE;
    gesture.current = revealed || props.pending ? null : { id, x, y, axis: null };
  };
  const track = (x: number, y: number) => {
    const start = gesture.current;
    if (!start) return;
    const dx = x - start.x; const dy = y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) <= SWIPE_LOCK_DISTANCE) return;
    suppressClick.current = true;
    // Direction lock: the first clear movement decides between an answer swipe and page scrolling.
    if (!start.axis) start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  };
  const finish = (x: number, y: number) => {
    const start = gesture.current;
    if (!start) return;
    track(x, y);
    gesture.current = null;
    const side = start.axis === 'x' ? previewSwipeChoice(x - start.x, y - start.y) : null;
    if (side && !revealed && !props.pending) { playSwipeSound(); voteChoice(side); }
  };
  const abandon = () => { if (gesture.current) { gesture.current = null; suppressClick.current = true; } };
  // Fingers: tap an option or swipe (shared rule, decided when the finger lifts).
  const gestureRef = useVoteGesture((side, how) => { if (how === 'swipe') playSwipeSound(); voteChoice(side); }, !revealed && !props.pending, true);
  const pinchRef = useImagePinch();
  const cardRef = useCallback((node: HTMLElement | null) => {
    pinchRef(node);
    if (!props.inCarousel) gestureRef(node);
  }, [pinchRef, gestureRef, props.inCarousel]);
  const swipe = isLive || props.inCarousel ? {} : {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' && event.button === 0) begin(MOUSE_GESTURE, event.clientX, event.clientY);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' && gesture.current?.id === MOUSE_GESTURE) track(event.clientX, event.clientY);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' && gesture.current?.id === MOUSE_GESTURE) finish(event.clientX, event.clientY);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === 'mouse' && gesture.current?.id === MOUSE_GESTURE) abandon();
    },
    onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
      if (suppressClick.current && (event.target as Element).closest('[data-chosen]') && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
    },
    onDragStart: (event: React.DragEvent<HTMLElement>) => event.preventDefault(),
  };

  return (
    <article ref={cardRef} data-testid={`vote-card-${poll.id}`} id={`preview-${poll.id}`} {...swipe} aria-busy={props.pending || false} style={{ touchAction: 'pan-y' }} data-layout={format} data-cat={catKey} className={`${props.pending ? 'pointer-events-none' : ''} relative touch-pan-y v2-card-shadow v2-feed-card overflow-hidden bg-[var(--v2-surface)] ${fill ? 'min-h-full w-full' : ''}`}>
      {!revealed && !props.inCarousel && <VoteHint label={t('Swipe or tap to choose')} />}
      {isLive && (
        <div className={`p-3.5 ${immersive ? 'flex flex-1 flex-col' : ''}`}>
          <p className="m-0 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--v2-live)]"><HandHeart className="h-3.5 w-3.5" />{t('Help someone decide')}<span className="ms-auto text-[var(--v2-muted)]">{t('Live Ask')}</span></p>
          <div className="mt-2.5 flex items-center gap-2.5">
            <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[var(--v2-accent-soft)] font-display text-base font-bold text-[var(--v2-accent)]">{author.name.charAt(0) || <Users className="h-5 w-5" />}</span>
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[13px] font-bold">{t('{name} is asking the community', { name: author.name })}</p>
              <p className="mb-0 mt-0.5 flex items-center gap-1 text-[10px] font-bold text-[var(--v2-muted)]"><Radio className="h-3 w-3 text-[var(--v2-live)]" />{[author.place, poll.timeLeft && text(poll.timeLeft, lang)].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {/* Matches production Live Ask: one uploaded photo plus two text options. */}
          <div className={`relative mt-3 overflow-hidden rounded-[10px] bg-[var(--v2-dark)] ${immersive ? 'flex-1' : ''}`} style={immersive ? { minHeight: 0 } : { width: '100%', aspectRatio: '1 / 1', maxHeight: '62dvh' }}>
            <img data-pinch-image src={poll.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
          </div>
          <h2 className="mb-0 mt-3 font-display text-[22px] font-bold leading-[1.12] tracking-[-0.03em]">“{question}”</h2>
          <div className="mt-2.5">{answers}</div>
        </div>
      )}

      {format === 'compare' && <>
        {header(Boolean(shown.videoA || shown.videoB))}
        {heading}
        <div className="v2-compare mt-2.5 grid min-h-0 flex-1 grid-cols-2 gap-1.5 px-3">
          {(['A', 'B'] as Choice[]).map(side => (
            <Button key={side} {...answerProps(side)} className="v2-col flex min-h-0 min-w-0 flex-col text-start disabled:cursor-default">
              <span className="v2-stage relative block min-h-0 w-full flex-1 overflow-hidden rounded-[14px]"><CardMedia poll={shown} side={side} alt={label(side)} /></span>
              <Answer poll={shown} side={side} lang={lang} choice={choice} revealed={revealed} />
            </Button>
          ))}
        </div>
      </>}

      {(format === 'editorial' || format === 'video') && <>
        {header()}
        <div className={`v2-stage relative min-h-0 flex-1 overflow-hidden ${format === 'video' ? 'v2-stage-video' : ''}`}>
          <CardMedia poll={poll} alt="" />
          {poll.video && <div className="absolute end-3 top-3 z-20"><SoundButton t={t} /></div>}
        </div>
        <div className="pt-2.5">{heading}</div>
        <div className="px-3 pt-2.5">{answers}</div>
      </>}

      {format === 'type' && <>
        {header()}
        <div className="v2-type-panel flex min-h-0 flex-1 flex-col px-4 pb-4 pt-5">
          <h2 className="v2-type-q font-display" data-long={question.length > 60}>{question}</h2>
          {context && <p className="v2-ctx v2-type-ctx">{context}</p>}
          <span className="min-h-5 flex-1" />
          {answers}
        </div>
      </>}


      <div className="v2-card-footer flex-none bg-[var(--v2-surface)] px-3 py-1">
        <div className="flex items-center gap-1.5 text-[12px] text-[var(--v2-muted)]">
          <Users className="h-3.5 w-3.5" />
          <span data-testid="card-count"><>{poll.evidenceKind === 'unavailable' ? t('More evidence is needed for a reliable finding.') : result ? pickCountLabel(result, lang) : isEarlyResult(poll.votes, poll.evidenceKind) ? (choice ? lowVoteLabel(poll.votes, lang) : chooseLabel(poll.votes, lang)) : poll.votes === 0 ? t('No recorded votes yet') : recordedCount}{poll.evidenceKind === 'example' ? ` · ${t('Example data')}` : ''}</></span>
          <span className="flex-1" />
          {revealed && !props.inCarousel && breakdownToggle}
          {!choice && revealed && <span>{t('Result revealed without voting')}</span>}
          {!isLive && <LikeButton pollId={poll.id} t={t} lang={lang} />}
          {!isLive && <Button type="button" onClick={() => setShowShare(value => !value)} aria-expanded={showShare} aria-label={t('Share')} title={t('Share')} className={`v2-share-toggle grid h-9 w-9 flex-none place-items-center rounded-full ${showShare ? 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]' : 'text-[var(--v2-ink)]'}`}><Share2 className="h-[19px] w-[19px]" /></Button>}
        </div>
        {/* Collections: result line, breakdown and Next share one fixed row, so every slide lines up. */}
        {props.inCarousel ? revealed && (
          <div className="flex min-h-9 items-center gap-2">
            {result && <p data-testid="pick-standing" data-standing={result.standing} className="m-0 min-w-0 truncate text-[12px] font-extrabold text-[var(--v2-accent)]">{t(STANDING_TEXT[result.standing])}</p>}
            <span className="flex-1" />
            {breakdownToggle}
            {choice && props.onCarouselNext && <Button type="button" onClick={props.onCarouselNext} data-testid="carousel-next" className="-me-1.5 flex min-h-9 flex-none items-center gap-1 px-1.5 text-[12px] font-extrabold text-[var(--v2-accent)]">{t('Next')}<ChevronRight className="v2-rtl-flip h-4 w-4" /></Button>}
          </div>
        ) : result && <p data-testid="pick-standing" data-standing={result.standing} className="m-0 pb-1 text-[12px] font-extrabold text-[var(--v2-accent)]">{t(STANDING_TEXT[result.standing])}</p>}
        {result && !user && <Button type="button" onClick={() => navigate('/auth')} data-testid="pick-sign-in" className="flex min-h-9 items-center text-[12px] font-bold text-[var(--v2-accent)] underline">{t('Sign in so your pick counts')}</Button>}
        {(!revealed || (isDrop && onNext)) && <div className="flex min-h-9 items-center gap-1">
          {!revealed ? (
            <>
              <Button type="button" onClick={() => onSkip(poll.id)} className="min-h-9 rounded-lg px-1.5 text-[11px] font-bold text-[var(--v2-muted)]">{t('Skip')}</Button>
              <Button type="button" onClick={() => onReveal(poll.id)} className="flex min-h-9 items-center gap-1 rounded-lg px-1.5 text-[11px] font-bold text-[var(--v2-muted)]"><Eye className="h-3.5 w-3.5" />{t('Skip & view results')}</Button>
            </>
          ) : null}
          <span className="flex-1" />
          {isDrop && revealed && onNext && (
            <Button type="button" onClick={onNext} className="flex min-h-10 items-center gap-1 rounded-xl bg-[var(--v2-accent)] px-3 text-[10px] font-extrabold text-[var(--v2-on-accent)]">{t('Next question')}<ChevronRight className="v2-rtl-flip h-3.5 w-3.5" /></Button>
          )}
        </div>}
        {choice && user && format === 'type' && <Button onClick={() => navigate('/taste-profile')} className="v2-taste-link mt-1 flex min-h-11 w-full items-center gap-2 border-t border-[var(--v2-line)] text-start text-[11px] font-semibold text-[var(--v2-accent)]"><Sparkles className="h-4 w-4" />{t('Explore your Taste Profile & Decision Identity')}<ChevronRight className="v2-rtl-flip ms-auto h-4 w-4" /></Button>}
        {revealed && showBreakdown && <ResultBreakdown poll={poll} lang={lang} t={t} />}
        {showShare && !isLive && <PreviewShare poll={poll} lang={lang} t={t} choice={choice} resultsVisible={revealed && canShowPercentages(poll.votes, poll.evidenceKind)} />}
      </div>
    </article>
  );
}