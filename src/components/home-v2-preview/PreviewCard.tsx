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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ShareButton from '@/components/poll/ShareButton';
import Button from './PreviewButton';
import PreviewShare from './PreviewShare';
import LikeButton from '@/components/poll/LikeButton';
import PollOptionImage from '@/components/poll/PollOptionImage';
import { motion } from 'framer-motion';
import { BarChart3, Bookmark, Check, ChevronRight, Eye, HandHeart, Maximize2, Radio, Share2, Sparkles, Users, Volume2, VolumeX } from 'lucide-react';
import { AGE_BANDS, AGE_SHARES, type LocalizedText, type PreviewLanguage, type PreviewPoll } from './previewData';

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
const OptionBar = ({ percent }: { percent: number }) => (
  <span className="absolute inset-x-3 bottom-1.5 block h-1 overflow-hidden rounded-full"><span className="absolute inset-0 bg-current opacity-20" /><span className="relative block h-full bg-current" style={{ width: `${percent}%` }} /></span>
);

/** One sound switch for the whole feed: off to start, stays on across video questions until turned off. */
function SoundButton({ t }: { t: PreviewT }) {
  const on = useSyncExternalStore(cardSound.subscribe, cardSound.isOn);
  return (
    <Button
      type="button"
      data-testid="card-sound"
      aria-pressed={on}
      aria-label={on ? t('Mute video') : t('Unmute video')}
      onClick={(event) => { event.stopPropagation(); cardSound.set(!on); }}
      className="grid h-8 w-8 flex-none place-items-center rounded-full border border-[rgb(var(--v2-on-accent-rgb)/0.25)] bg-[rgb(var(--v2-dark-rgb)/0.45)] text-[var(--v2-on-accent)]"
    >
      {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
    </Button>
  );
}

function TopRow({ poll, lang, t, onImmersive, dark = true, hideExpand = false, sound = false }: Pick<PreviewCardProps, 'poll' | 'lang' | 't' | 'onImmersive'> & { dark?: boolean; hideExpand?: boolean; sound?: boolean }) {
  const expand = !hideExpand && (
    <Button
      type="button"
      onClick={onImmersive}
      aria-label={t('Full screen')}
      className={`grid h-8 w-8 flex-none place-items-center rounded-full ${dark ? 'border border-[rgb(var(--v2-on-accent-rgb)/0.25)] bg-[rgb(var(--v2-dark-rgb)/0.45)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]'}`}
    >
      <Maximize2 className="h-4 w-4" />
    </Button>
  );
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="rounded-full bg-[var(--v2-accent)] px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--v2-on-accent)]">
          {text(poll.category, lang)}
        </span>
      </div>
      {sound ? <div className="flex flex-none items-center gap-2"><SoundButton t={t} />{expand}</div> : expand}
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

const PickBadge = ({ lang, solid = true, inline = false }: { lang: PreviewLanguage; solid?: boolean; inline?: boolean }) => (
  <span className={`${inline ? 'mb-2 inline-flex' : 'absolute end-2 top-2 z-20 flex'} items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${solid ? 'bg-[var(--v2-accent)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-surface)] text-[var(--v2-accent)]'}`}>
    <Check className="h-3 w-3" />{text({ en: 'Your pick', ar: 'اختيارك' }, lang)}
  </span>
);

/** A card picture, or the question's video over it: muted, looping, playing only while on screen. Photos render exactly as before. */
function CardMedia({ poll, side, alt, className = '' }: { poll: PreviewPoll; side?: Choice; alt: string; className?: string }) {
  const video = side ? (side === 'A' ? poll.videoA : poll.videoB) : poll.video;
  const still = side ? (side === 'A' ? poll.imageA : poll.imageB) : poll.heroImage;
  if (!video) return <img data-pinch-image src={still} alt={alt} className={`absolute inset-0 h-full w-full object-cover ${className}`.trim()} />;
  return (
    <div data-testid={`card-video-${side ?? 'full'}`} className={`absolute inset-0 ${className}`.trim()}>
      <PollOptionImage imageUrl={still || null} videoUrl={video} option={alt} question={poll.question.en} side={side ?? 'A'} soundToggle={false} followSound playGroup={poll.id} />
    </div>
  );
}

function ImageOption({ poll, side, lang, choice, revealed, cinematic, onVote }: {
  poll: PreviewPoll;
        side: Choice;
  lang: PreviewLanguage;
  choice?: Choice;
  revealed: boolean;
  cinematic?: boolean;
  onVote: () => void;
}) {
  const isA = side === 'A';
  const percent = isA ? poll.percentA : 100 - poll.percentA;
  const figure = optionFigure(poll, side, choice, revealed, lang);
  const label = text(isA ? poll.optionA : poll.optionB, lang);
  const image = isA ? poll.imageA : poll.imageB;
  const chosen = choice === side;

  if (cinematic) {
    return (
      <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen} data-vote-side={side}
        className={`v2-overlay-option relative min-h-[78px] rounded-xl border p-3 text-start text-[15px] font-extrabold leading-snug text-[var(--v2-on-accent)] disabled:cursor-default ${chosen ? 'border-transparent bg-[rgb(var(--v2-dark-rgb)/0.48)]' : 'border-[rgb(var(--v2-on-accent-rgb)/0.3)] bg-[rgb(var(--v2-dark-rgb)/0.5)]'}`}>
        {chosen && <PickBadge lang={lang} solid={false} />}
        {figure && <span data-testid={`option-figure-${side}`} className="mb-1 block font-display text-[30px] leading-none tabular-nums">{figure}</span>}
        <span className="v2-option-label">{label}</span>
        {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <OptionBar percent={percent} />}
      </Button>
    );
  }

  return (
    <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen} data-vote-side={side} aria-label={label}
      className={`relative block h-36 w-full min-w-0 overflow-hidden rounded-xl border text-start disabled:cursor-default ${chosen ? 'border-transparent' : 'border-[rgb(var(--v2-on-accent-rgb)/0.25)]'}`}>
      <img data-pinch-image src={image} alt={label} className="absolute inset-0 h-full w-full object-cover" />
      <div className="v2-option-shade absolute inset-0" />
      <div className="absolute inset-x-2.5 bottom-3 z-10 text-[var(--v2-on-accent)]">
        {figure && <span data-testid={`option-figure-${side}`} className="mb-0.5 block text-xl font-extrabold tabular-nums">{figure}</span>}
        <span className="v2-option-label block text-[12px] font-extrabold leading-tight">{label}</span>
      </div>
      {chosen && <PickBadge lang={lang} />}
      {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <div className="absolute inset-x-2.5 bottom-1.5 z-10 h-0.5 rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.3)]"><motion.div initial={{ width: 0 }} animate={{ width: `${percent}%` }} className="h-full bg-[var(--v2-on-accent)]" /></div>}
    </Button>
  );
}

function SplitHalf({ poll, side, lang, choice, revealed, onVote }: {
  poll: PreviewPoll;
  side: Choice;
  lang: PreviewLanguage;
  choice?: Choice;
  revealed: boolean;
  onVote: () => void;
}) {
  const isA = side === 'A';
  const percent = isA ? poll.percentA : 100 - poll.percentA;
  const figure = optionFigure(poll, side, choice, revealed, lang);
  const label = text(isA ? poll.optionA : poll.optionB, lang);
  const chosen = choice === side;
  const dimmed = !!choice && !chosen;
  return (
    <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen} data-vote-side={side} aria-label={label}
      className="relative block h-full w-full min-w-0 overflow-hidden text-start disabled:cursor-default">
      <CardMedia poll={poll} side={side} alt={label} className={`transition-[filter] ${dimmed ? 'saturate-[.75] brightness-[.88]' : ''}`} />
      <div className="v2-option-shade absolute inset-0" />

      {/* The pick marker sits with the label so it never collides with the overlaid question. */}
      <div className={`absolute bottom-5 z-10 text-start text-[var(--v2-on-accent)] ${isA ? 'start-3 end-4' : 'start-4 end-3'}`}>
        {chosen && <PickBadge lang={lang} inline />}
        {figure && <span data-testid={`option-figure-${side}`} className="mb-1 block font-display text-[38px] font-bold leading-none tabular-nums">{figure}</span>}
        <span className="v2-option-label block text-[20px] font-extrabold leading-tight">{label}</span>
      </div>
      {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <div className="absolute inset-x-3 bottom-1.5 z-10 h-1 overflow-hidden rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.3)]"><motion.div initial={{ width: 0 }} animate={{ width: `${percent}%` }} className="h-full bg-[var(--v2-on-accent)]" /></div>}
    </Button>
  );
}

function TextOption({ poll, side, lang, choice, revealed, onVote }: {
  poll: PreviewPoll;
  side: Choice;
  lang: PreviewLanguage;
  choice?: Choice;
  revealed: boolean;
  onVote: () => void;
}) {
  const isA = side === 'A';
  const percent = isA ? poll.percentA : 100 - poll.percentA;
  const figure = optionFigure(poll, side, choice, revealed, lang);
  const chosen = choice === side;
  return (
    <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen} data-vote-side={side}
      className={`v2-text-option relative min-h-[72px] rounded-xl border p-3 text-start text-[15px] font-bold leading-snug disabled:cursor-default ${chosen ? 'border-[var(--v2-accent)] bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]' : 'border-[var(--v2-line)] bg-[var(--v2-accent-softer)] text-[var(--v2-ink)]'}`}>
      {figure && <span data-testid={`option-figure-${side}`} className="v2-option-percent mb-1 block font-display text-[28px] font-extrabold leading-none tabular-nums text-[var(--v2-accent)]">{figure}</span>}
      {chosen && <PickBadge lang={lang} />}
      <span className="v2-option-label">{text(isA ? poll.optionA : poll.optionB, lang)}</span>
      {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <OptionBar percent={percent} />}
    </Button>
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
  const qc = useQueryClient();
  const { data: saved = false } = useQuery({ queryKey: ['home-v2-saved', user?.id, poll.id], enabled: !!user && poll.sourceKind !== 'live', queryFn: async () => {
    if (!user) return false;
    const { data, error } = await supabase.from('favorite_polls').select('id').eq('user_id', user.id).eq('poll_id', poll.id).maybeSingle();
    if (error) return false;
    return !!data;
  }});
  const toggleSaved = async () => {
    if (!user) return;
    const response = saved ? await supabase.from('favorite_polls').delete().eq('user_id', user.id).eq('poll_id', poll.id) : await supabase.from('favorite_polls').insert({ user_id: user.id, poll_id: poll.id });
    if (response.error) { toast.error(t('Could not save this question.')); return; }
    qc.invalidateQueries({ queryKey: ['home-v2-saved', user.id, poll.id] });
  };
  const question = text(poll.question, lang);
  // Instant result after the person's own pick, from genuine votes only.
  const result = choice && poll.evidenceKind === 'recorded' ? pickResult(poll.votesA, poll.votesB, choice, { uncountedPick: !user }) : null;
  // What the options display: a guest's own pick is included on their screen only; poll.votes stays the genuine total that gates percentages.
  const shown: PreviewPoll = result ? { ...poll, votesA: result.votesA, votesB: result.votesB, percentA: result.mode === 'full' ? result.percentA : poll.percentA } : poll;
  const recordedCount = t(poll.votes === 1 ? '{count} recorded vote' : '{count} recorded votes', { count: formatVotes(poll.votes, lang) });
  const context = poll.context ? text(poll.context, lang) : null;
  const [authorName, authorPlace] = poll.author ? text(poll.author, lang).split(' · ') : ['', ''];
  const author = { name: authorName, place: authorPlace };
  const isImageLayout = poll.format === 'cinematic';
  const isSplit = poll.format === 'split';
  const isLive = poll.format === 'live';
  // Full-screen and collection slides share one layout: the photo area takes the height left over.
  const fill = immersive || Boolean(props.inCarousel);
  const gesture = useRef<{ id: number; x: number; y: number; axis: 'x' | 'y' | null } | null>(null);
  const suppressClick = useRef(false);
  const voteChoice = (side: Choice) => {
    if (revealed || props.pending) return;
    void hapticVote();
    onVote(poll.id, side);
  };

  const options = (cinematic = false) => (
    <div className="grid grid-cols-2 gap-2">
      <ImageOption poll={shown} side="A" lang={lang} choice={choice} revealed={revealed} cinematic={cinematic} onVote={() => voteChoice('A')} />
      <ImageOption poll={shown} side="B" lang={lang} choice={choice} revealed={revealed} cinematic={cinematic} onVote={() => voteChoice('B')} />
    </div>
  );

  const breakdownToggle = <Button type="button" onClick={() => setShowBreakdown(value => !value)} className="flex min-h-11 items-center gap-1 text-[10px] font-bold text-[var(--v2-accent)]"><BarChart3 className="h-3.5 w-3.5" />{showBreakdown ? t('Hide breakdown') : t('Explore the breakdown')}</Button>;

  const textOptions = (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <TextOption poll={shown} side="A" lang={lang} choice={choice} revealed={revealed} onVote={() => voteChoice('A')} />
      <TextOption poll={shown} side="B" lang={lang} choice={choice} revealed={revealed} onVote={() => voteChoice('B')} />
    </div>
  );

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
    <article ref={cardRef} data-testid={`vote-card-${poll.id}`} id={`preview-${poll.id}`} {...swipe} aria-busy={props.pending || false} style={{ touchAction: 'pan-y' }} className={`${props.pending ? 'pointer-events-none' : ''} relative touch-pan-y v2-card-shadow v2-feed-card overflow-hidden bg-[var(--v2-surface)] ${fill ? 'flex min-h-full w-full flex-col' : ''}`}>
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
          <div className="-mt-1.5">{textOptions}</div>
        </div>
      )}

      {isSplit && (
        <div className={`v2-split-layout ${fill ? 'flex flex-1 flex-col' : ''}`}>
          <div className={`relative grid grid-cols-2 gap-px overflow-hidden bg-[var(--v2-surface)] touch-pan-y ${fill ? 'v2-fill-stage min-h-0 flex-1' : 'v2-split-stage'}`}
            >
            <SplitHalf poll={shown} side="A" lang={lang} choice={choice} revealed={revealed} onVote={() => voteChoice('A')} />
            <SplitHalf poll={shown} side="B" lang={lang} choice={choice} revealed={revealed} onVote={() => voteChoice('B')} />
            {/* Question sits on the imagery; taps and swipes pass through to the two sides. */}
            <div className="v2-split-head pointer-events-none absolute inset-x-0 top-0 z-20 px-3 pb-12 pt-3 text-[var(--v2-on-accent)]">
              <div className="pointer-events-auto"><TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} sound={Boolean(shown.videoA || shown.videoB)} /></div>
              <h2 className="mb-0 mt-2.5 font-display text-[26px] font-bold leading-[1.12] tracking-[-0.03em]">{question}</h2>
              {context && <p className="v2-hide-short mb-0 mt-1 truncate text-[12px] opacity-85">{context}</p>}
            </div>
            <span className="pointer-events-none absolute left-1/2 top-[56%] z-20 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[var(--v2-surface)] bg-[var(--v2-dark)] text-[10px] font-extrabold text-[var(--v2-on-accent)]">VS</span>
          </div>
        </div>
      )}

      {isImageLayout && (
        <div className={`relative isolate overflow-hidden bg-[var(--v2-dark)] ${fill ? 'v2-fill-stage v2-fill-tall flex-1' : 'v2-cinematic-stage'}`} style={immersive ? { minHeight: 0 } : undefined}>
          <CardMedia poll={poll} alt="" />
          <div className="v2-cinematic-shade absolute inset-0" />
          <div className="absolute inset-x-3 top-3 z-20"><TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} sound={Boolean(poll.video)} /></div>
          <div className="absolute inset-x-3 top-14 z-10 text-[var(--v2-on-accent)]">
            <h2 className="m-0 font-display text-[30px] font-bold leading-[1.1] tracking-[-0.035em]">{question}</h2>
            {context && <p className="mt-2 text-[13px] leading-snug opacity-85">{context}</p>}
          </div>
          <div className="absolute inset-x-3 bottom-3 z-10">{options(poll.format === 'cinematic')}</div>
        </div>
      )}

      {poll.format === 'bold' && (
        <div className={`v2-bold-layout ${fill ? 'flex flex-1 flex-col justify-center' : ''}`}>
          <TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} dark={false} />
          <div className={`relative overflow-hidden bg-[var(--v2-dark)] ${fill ? 'v2-fill-stage min-h-0 flex-1' : 'v2-bold-stage'}`}>
            <img data-pinch-image src={poll.heroImage} alt="" className="v2-bold-image absolute inset-0 h-full w-full object-cover" />
            <div className="v2-option-shade absolute inset-0" />
            <div className="absolute inset-x-3 bottom-4 z-10 text-[var(--v2-on-accent)]">
              <h2 className="m-0 font-display text-[32px] font-extrabold leading-[1.06] tracking-[-0.04em]">{question}</h2>
              {context && <p className="mb-0 mt-2 text-[13px] leading-snug opacity-85">{context}</p>}
            </div>
          </div>
          {textOptions}
        </div>
      )}

      {poll.format === 'color' && (
        <div className={fill ? 'flex flex-1 flex-col' : ''}>
          <div className={`v2-color-stage flex flex-col ${fill ? 'min-h-0 flex-1' : ''}`}>
            <div className={`relative min-w-0 overflow-hidden bg-[var(--v2-dark)] ${fill ? 'v2-fill-image min-h-0 flex-1' : 'v2-color-image'}`}>
              <img data-pinch-image src={poll.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-x-3 top-3 z-10 flex items-start justify-between gap-2 text-[var(--v2-on-accent)]">
                <span className="rounded-full bg-[rgb(var(--v2-dark-rgb)/0.5)] px-2.5 py-1.5 text-[9px] font-bold">{poll.evidenceKind === 'example' ? t('Example data') : t('Fresh decision')}</span>
                {!immersive && <Button type="button" onClick={onImmersive} aria-label={t('Full screen')} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[rgb(var(--v2-dark-rgb)/0.45)]"><Maximize2 className="h-4 w-4" /></Button>}
              </div>
            </div>
            <div className="v2-color-panel bg-[var(--v2-accent)] px-3 pb-3 pt-3 text-[var(--v2-on-accent)]">
              <span className="text-[10px] font-extrabold uppercase tracking-[.12em] opacity-80">{text(poll.category, lang)}</span>
              <h2 className="mb-0 mt-1 font-display text-[26px] font-bold leading-[1.12] tracking-[-0.04em]">{question}</h2>
              {context && <p className="mb-0 mt-1.5 text-[13px] leading-snug opacity-85">{context}</p>}
              {textOptions}
            </div>
          </div>
        </div>
      )}

      {poll.format === 'insight' && (
        <div className={`v2-intelligence ${immersive ? 'flex flex-1 flex-col' : ''}`}>
          <div className="relative h-36 overflow-hidden">
            <img data-pinch-image src={poll.heroImage} alt="" className="h-full w-full object-cover" />
            <div className="v2-image-shade absolute inset-0" />
            <div className="absolute inset-x-3 top-3"><TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} /></div>
            <div className="absolute inset-x-4 bottom-3 flex items-center gap-1.5 text-[var(--v2-on-accent)]"><Sparkles className="h-4 w-4" /><span className="text-[10px] font-extrabold uppercase tracking-wider">{t('Versa finding')}</span></div>
          </div>
          <div className="p-4">
            <h2 className="m-0 font-display text-[23px] font-bold leading-[1.1] tracking-[-0.035em]">{poll.finding ? text(poll.finding, lang) : question}</h2>
            {poll.sampleContext && <p className="mb-0 mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-[var(--v2-muted)]"><Users className="h-3.5 w-3.5" />{text(poll.sampleContext, lang)}</p>}
            {poll.finding && <p className="mb-0 mt-1 text-[11px] text-[var(--v2-muted)]">{t('Asked')}: {question}</p>}
            <div className="mt-3 border-t border-[var(--v2-line)] bg-[var(--v2-dark)] p-3.5 text-[var(--v2-on-accent)]">
              {canShowPercentages(poll.votes, poll.evidenceKind) ? <>
                <div className="flex items-end justify-between gap-3"><div><p className="m-0 font-display text-[34px] font-bold leading-none tabular-nums">{poll.percentA}%</p><p className="mb-0 mt-1 text-[10px] opacity-70">{text(poll.optionA, lang)}</p></div><div className="text-end"><p className="m-0 font-display text-[22px] font-bold leading-none tabular-nums opacity-70">{100 - poll.percentA}%</p><p className="mb-0 mt-1 text-[10px] opacity-60">{text(poll.optionB, lang)}</p></div></div>
                <p className="mb-0 mt-3 text-[10px] opacity-70">{poll.evidenceKind === 'example' ? t('Example data · isolated preview') : t('Recorded votes')}</p>
              </> : <p className="m-0 text-sm font-semibold">{result ? pickCountLabel(result, lang) : isEarlyResult(poll.votes, poll.evidenceKind) ? (choice ? lowVoteLabel(poll.votes, lang) : chooseLabel(poll.votes, lang)) : poll.votes > 0 ? recordedCount : t('No recorded votes yet')}</p>}
              <p className="mb-0 mt-3 text-[11px] leading-relaxed">{t('More evidence is needed for a reliable finding.')}</p>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              <Button type="button" onClick={() => setShowBreakdown((v) => !v)} className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--v2-accent)] px-3 text-[11px] font-extrabold text-[var(--v2-on-accent)]"><BarChart3 className="h-4 w-4" />{showBreakdown ? t('Hide breakdown') : t('Explore the breakdown')}</Button>
              <ShareButton pollId={poll.id} pollQuestion={question} optionA={text(poll.optionA, lang)} optionB={text(poll.optionB, lang)} />
              <Button type="button" onClick={toggleSaved} aria-pressed={saved} aria-label={t('Save')} className={`grid min-h-10 w-10 place-items-center rounded-xl ${saved ? 'bg-[var(--v2-accent)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]'}`}><Bookmark className="h-4 w-4" /></Button>
            </div>
            {showBreakdown && <ResultBreakdown poll={poll} lang={lang} t={t} />}
            <p className="mb-0 mt-4 text-[10px] font-extrabold uppercase tracking-wider text-[var(--v2-subtle)]">{choice ? t('Your vote is recorded') : t('Add your vote')}</p>
            <div className="-mt-2">{textOptions}</div>
          </div>
        </div>
      )}

      <div className="v2-card-footer bg-[var(--v2-surface)] px-3 py-1">
        <div className="flex items-center gap-1.5 text-[12px] text-[var(--v2-muted)]">
          <Users className="h-3.5 w-3.5" />
          <span data-testid="card-count">{poll.format === 'insight' && poll.votes === 0 ? (poll.evidenceKind === 'example' ? t('Example data · isolated preview') : t('Early-stage evidence')) : <>{poll.evidenceKind === 'unavailable' ? t('More evidence is needed for a reliable finding.') : result ? pickCountLabel(result, lang) : isEarlyResult(poll.votes, poll.evidenceKind) ? (choice ? lowVoteLabel(poll.votes, lang) : chooseLabel(poll.votes, lang)) : poll.votes === 0 ? t('No recorded votes yet') : recordedCount}{poll.evidenceKind === 'example' ? ` · ${t('Example data')}` : ''}</>}</span>
          <span className="flex-1" />
          {revealed && poll.format !== 'insight' && !props.inCarousel && breakdownToggle}
          {!choice && revealed && <span>{t('Result revealed without voting')}</span>}
          {!isLive && <LikeButton pollId={poll.id} t={t} lang={lang} />}
          {!isLive && <Button type="button" onClick={() => setShowShare(value => !value)} aria-expanded={showShare} aria-label={t('Share')} title={t('Share')} className={`v2-share-toggle grid h-9 w-9 flex-none place-items-center rounded-full ${showShare ? 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]' : 'text-[var(--v2-ink)]'}`}><Share2 className="h-[19px] w-[19px]" /></Button>}
        </div>
        {/* Collections: result line, breakdown and Next share one fixed row, so every slide lines up. */}
        {props.inCarousel ? revealed && (
          <div className="flex min-h-9 items-center gap-2">
            {result && <p data-testid="pick-standing" data-standing={result.standing} className="m-0 min-w-0 truncate text-[12px] font-extrabold text-[var(--v2-accent)]">{t(STANDING_TEXT[result.standing])}</p>}
            <span className="flex-1" />
            {poll.format !== 'insight' && breakdownToggle}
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
        {choice && user && ['bold', 'insight'].includes(poll.format) && <Button onClick={() => navigate('/taste-profile')} className="v2-taste-link mt-1 flex min-h-11 w-full items-center gap-2 border-t border-[var(--v2-line)] text-start text-[11px] font-semibold text-[var(--v2-accent)]"><Sparkles className="h-4 w-4" />{t('Explore your Taste Profile & Decision Identity')}<ChevronRight className="v2-rtl-flip ms-auto h-4 w-4" /></Button>}
        {revealed && showBreakdown && poll.format !== 'insight' && <ResultBreakdown poll={poll} lang={lang} t={t} />}
        {showShare && !isLive && <PreviewShare poll={poll} lang={lang} t={t} choice={choice} resultsVisible={revealed && canShowPercentages(poll.votes, poll.evidenceKind)} />}
      </div>
    </article>
  );
}
