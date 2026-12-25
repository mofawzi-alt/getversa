import { useCallback, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { cardSound } from '@/lib/videoSound';
import { useVisiblePickResult } from '@/hooks/useVisiblePickResult';
import { useImagePinch } from '@/hooks/useImagePinch';
import { useVoteGesture } from '@/hooks/useVoteGesture';
import VoteHint from '@/components/poll/VoteHint';
import { useNavigate } from 'react-router-dom';
import { chooseLabel, lowVoteLabel } from '@/lib/resultGate';
import { STANDING_TEXT, pickCountLabel, earlyTallyText } from '@/lib/pickResult';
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
import { BarChart3, Check, ChevronRight, Eye, HandHeart, Maximize2, Share2, SkipForward, Sparkles, Users, Volume2, VolumeX } from 'lucide-react';
import { mapToVersaCategory } from '@/lib/categoryMeta';
import { headerNote } from '@/lib/timeAgo';
import versaMark from '@/assets/versa-silver-icon.jpg.asset.json';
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

/** Small post header on every question card: Versa · category, then how long ago (first seven days) or today's picks. */
function CardHeader({ poll, lang, t, onImmersive, hideExpand = false, sound = false }: Pick<PreviewCardProps, 'poll' | 'lang' | 't' | 'onImmersive'> & { hideExpand?: boolean; sound?: boolean }) {
  const note = headerNote(poll.releasedAt, poll.picksToday, Date.now(), lang);
  return (
    <div className="v2-card-head flex h-11 flex-none items-center gap-2 px-3">
      <img src={versaMark.url} alt="" className="h-6 w-6 flex-none rounded-full object-cover" />
      <p className="m-0 min-w-0 flex-1 truncate text-[12px] text-[var(--v2-muted)]">
        <strong className="font-extrabold text-[var(--v2-ink)]">{poll.sourceKind === 'live' || poll.format === 'live' ? t('Live Ask') : 'Versa'}</strong>
        {poll.sourceKind !== 'live' && poll.format !== 'live' && <><span aria-hidden="true"> · </span><span className="v2-cat-name font-bold">{text(poll.category, lang)}</span></>}
        {note?.kind === 'ago' && note.text && <><span aria-hidden="true"> · </span><time dateTime={poll.releasedAt}>{note.text}</time></>}
        {note?.kind === 'today' && <><span aria-hidden="true"> · </span><span data-testid="card-today">{t(note.count === 1 ? '{count} pick today' : '{count} picks today', { count: formatVotes(note.count, lang) })}</span></>}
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
  if (!rows.length && !gender) return <p className="mb-0 mt-2 text-[10px] leading-snug text-[var(--v2-subtle)]">{t('Breakdown by age and gender unlocks at 20 votes')}</p>;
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
      <span className="v2-answer-label v2-option-label" data-long={text(isA ? poll.optionA : poll.optionB, lang).length > 24}>{text(isA ? poll.optionA : poll.optionB, lang)}</span>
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
  const visibleResult = useVisiblePickResult(poll.sourceKind === 'poll' ? poll.id : undefined, poll.votesA, poll.votesB, choice, !user);
  const result = choice && poll.evidenceKind === 'recorded' ? visibleResult : null;
  // What the options display: a guest's own pick is included on their screen only; poll.votes stays the genuine total that gates percentages.
  const shown: PreviewPoll = result ? { ...poll, votes: result.total, votesA: result.votesA, votesB: result.votesB, percentA: result.mode === 'full' ? result.percentA : poll.percentA } : poll;
  const recordedCount = t(poll.votes === 1 ? '{count} recorded vote' : '{count} recorded votes', { count: formatVotes(poll.votes, lang) });
  const context = poll.context ? text(poll.context, lang) : null;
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
  // Skip lives on the card's one meta line as two small icons, never as a row of its own.
  const skipIcons = !revealed && (
    <div className="flex flex-none items-center" data-testid="card-skip">
      <Button type="button" onClick={() => onSkip(poll.id)} aria-label={t('Skip')} title={t('Skip')} className="v2-meta-icon"><SkipForward className="v2-rtl-flip h-[17px] w-[17px]" /></Button>
      <Button type="button" onClick={() => onReveal(poll.id)} aria-label={t('Skip & view results')} title={t('Skip & view results')} className="v2-meta-icon"><Eye className="h-[17px] w-[17px]" /></Button>
    </div>
  );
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

  // Breakdowns need a profile, so the icon shows for members only.
  const breakdownToggle = user && <Button type="button" onClick={() => setShowBreakdown(value => !value)} aria-expanded={showBreakdown} aria-label={showBreakdown ? t('Hide breakdown') : t('Explore the breakdown')} title={t('Explore the breakdown')} className={`v2-meta-icon ${showBreakdown ? 'text-[var(--v2-accent)]' : ''}`}><BarChart3 className="h-[17px] w-[17px]" /></Button>;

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
      {!revealed && !props.inCarousel && <VoteHint compact label={t('Swipe or tap to choose')} />}
      {isLive && (
        <>
        {header()}
        <div className={`p-3.5 ${immersive ? 'flex flex-1 flex-col' : ''}`}>
          <p className="m-0 flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--v2-live)]"><HandHeart className="h-3.5 w-3.5" />{t('Help someone decide')}</p>
          {/* Matches production Live Ask: one uploaded photo plus two text options. */}
          <div data-hint-anchor className={`relative mt-3 overflow-hidden rounded-[10px] bg-[var(--v2-dark)] ${immersive ? 'flex-1' : ''}`} style={immersive ? { minHeight: 0 } : { width: '100%', aspectRatio: '1 / 1', maxHeight: '62dvh' }}>
            <img data-pinch-image src={poll.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
          </div>
          <h2 className="mb-0 mt-3 font-display text-[22px] font-bold leading-[1.12] tracking-[-0.03em]">“{question}”</h2>
          <div className="mt-2.5">{answers}</div>
        </div>
        </>
      )}

      {format === 'compare' && <>
        {header(Boolean(shown.videoA || shown.videoB))}
        {heading}
        <div className="v2-compare mt-2 grid min-h-0 flex-1 grid-cols-2 gap-1.5">
          {(['A', 'B'] as Choice[]).map(side => (
            <Button key={side} {...answerProps(side)} className="v2-col flex min-h-0 min-w-0 flex-col text-start disabled:cursor-default">
              <span data-hint-anchor className="v2-stage relative block min-h-0 w-full flex-1 overflow-hidden"><CardMedia poll={shown} side={side} alt={label(side)} /></span>
              <Answer poll={shown} side={side} lang={lang} choice={choice} revealed={revealed} />
            </Button>
          ))}
        </div>
      </>}

      {(format === 'editorial' || format === 'video') && <>
        {header()}
        <div data-hint-anchor className={`v2-stage relative min-h-0 flex-1 overflow-hidden ${format === 'video' ? 'v2-stage-video' : ''}`}>
          <CardMedia poll={poll} alt="" />
          {poll.video && <div className="absolute end-3 top-3 z-20"><SoundButton t={t} /></div>}
        </div>
        <div className="pt-2">{heading}</div>
        <div className="px-3 pt-2">{answers}</div>
      </>}

      {format === 'type' && <>
        {header()}
        <div className="v2-type-panel flex min-h-0 flex-1 flex-col px-4 pb-4 pt-5">
          <h2 className="v2-type-q font-display" data-long={question.length > 60}>{question}</h2>
          {context && <p className="v2-ctx v2-type-ctx">{context}</p>}
          <span data-hint-anchor className="min-h-5 flex-1" />
          {answers}
        </div>
      </>}


      {/* One small meta line: votes (or the person's standing after their pick), then skip, like and share. */}
      <div className="v2-card-footer flex-none bg-[var(--v2-surface)] px-3">
        <div className="v2-meta flex items-center gap-0.5 text-[12px] text-[var(--v2-muted)]">
          {!result && <Users className="me-1 h-3.5 w-3.5 flex-none" />}
          <p data-testid="card-count" className="m-0 min-w-0 flex-1">
            {result
              ? result.mode === 'early' ? earlyTallyText(result, label('A'), label('B'), t, lang) : <><strong data-testid="pick-standing" data-standing={result.standing} className="font-extrabold text-[var(--v2-accent)]">{t(STANDING_TEXT[result.standing])}</strong>{user && ` · ${pickCountLabel(result, lang)}`}</>
              : <>{poll.evidenceKind === 'unavailable' ? t('More evidence is needed for a reliable finding.') : isEarlyResult(poll.votes, poll.evidenceKind) ? (choice ? lowVoteLabel(poll.votes, lang) : chooseLabel(poll.votes, lang)) : poll.votes === 0 ? t('No recorded votes yet') : recordedCount}{!choice && revealed ? ` · ${t('Result revealed without voting')}` : ''}</>}
            {poll.evidenceKind === 'example' ? ` · ${t('Example data')}` : ''}
            {result && !user && <> · <Button type="button" onClick={() => navigate('/auth')} data-testid="pick-sign-in" className="inline font-bold text-[var(--v2-accent)] underline">{t('Sign in to count it')}</Button></>}
          </p>
          {skipIcons}
          {revealed && breakdownToggle}
          {!isLive && <LikeButton pollId={poll.id} t={t} lang={lang} />}
          {!isLive && <Button type="button" onClick={() => setShowShare(value => !value)} aria-expanded={showShare} aria-label={t('Share')} title={t('Share')} className={`v2-share-toggle grid h-9 w-9 flex-none place-items-center rounded-full ${showShare ? 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]' : 'text-[var(--v2-ink)]'}`}><Share2 className="h-[19px] w-[19px]" /></Button>}
          {props.inCarousel && choice && props.onCarouselNext && <Button type="button" onClick={props.onCarouselNext} data-testid="carousel-next" className="-me-1.5 flex min-h-9 flex-none items-center gap-0.5 px-1.5 text-[12px] font-extrabold text-[var(--v2-accent)]">{t('Next')}<ChevronRight className="v2-rtl-flip h-4 w-4" /></Button>}
          {isDrop && revealed && onNext && <Button type="button" onClick={onNext} className="ms-1 flex min-h-8 flex-none items-center gap-0.5 rounded-xl bg-[var(--v2-accent)] px-2.5 text-[11px] font-extrabold text-[var(--v2-on-accent)]">{t('Next question')}<ChevronRight className="v2-rtl-flip h-3.5 w-3.5" /></Button>}
        </div>
        {choice && user && format === 'type' && <Button onClick={() => navigate('/taste-profile')} className="v2-taste-link mt-1 flex min-h-11 w-full items-center gap-2 border-t border-[var(--v2-line)] text-start text-[11px] font-semibold text-[var(--v2-accent)]"><Sparkles className="h-4 w-4" />{t('Explore your Taste Profile & Decision Identity')}<ChevronRight className="v2-rtl-flip ms-auto h-4 w-4" /></Button>}
        {revealed && showBreakdown && <ResultBreakdown poll={poll} lang={lang} t={t} />}
        {showShare && !isLive && <PreviewShare poll={poll} lang={lang} t={t} choice={choice} resultsVisible={revealed && canShowPercentages(poll.votes, poll.evidenceKind)} />}
      </div>
    </article>
  );
}