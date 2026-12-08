import { useState, type PointerEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { canShowPercentages, demoBreakdownVisible, isEarlyResult, previewSwipeChoice } from './previewState';
import { useGenderSplitTeaser } from '@/hooks/useGenderSplitTeaser';
import { playSwipeSound } from '@/lib/sounds';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ShareButton from '@/components/poll/ShareButton';
import Button from './PreviewButton';
import { motion } from 'framer-motion';
import { BarChart3, Bookmark, Check, ChevronRight, Eye, HandHeart, Maximize2, Radio, Share2, Sparkles, Users } from 'lucide-react';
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
  onVote: (pollId: string, choice: Choice) => void;
  onSkip: (pollId: string) => void;
  onReveal: (pollId: string) => void;
  onNext?: () => void;
  onImmersive: () => void;
}

const text = (value: LocalizedText, lang: PreviewLanguage) => value[lang];
const formatVotes = (votes: number, lang: PreviewLanguage) =>
  new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US', { notation: votes > 9999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(votes);

function TopRow({ poll, lang, t, onImmersive, dark = true, hideExpand = false }: Pick<PreviewCardProps, 'poll' | 'lang' | 't' | 'onImmersive'> & { dark?: boolean; hideExpand?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="rounded-full bg-[var(--v2-accent)] px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wide text-[var(--v2-on-accent)]">
          {text(poll.category, lang)}
        </span>
      </div>
      {!hideExpand && <Button
        type="button"
        onClick={onImmersive}
        aria-label={t('Full screen')}
        className={`grid h-8 w-8 flex-none place-items-center rounded-full ${dark ? 'border border-[rgb(var(--v2-on-accent-rgb)/0.25)] bg-[rgb(var(--v2-dark-rgb)/0.45)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-accent-soft)] text-[var(--v2-accent)]'}`}
      >
        <Maximize2 className="h-4 w-4" />
      </Button>}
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

const PickBadge = ({ lang, solid = true }: { lang: PreviewLanguage; solid?: boolean }) => (
  <span className={`absolute end-2 top-2 z-20 flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${solid ? 'bg-[var(--v2-accent)] text-[var(--v2-on-accent)]' : 'bg-[var(--v2-surface)] text-[var(--v2-accent)]'}`}>
    <Check className="h-3 w-3" />{text({ en: 'Your pick', ar: 'اختيارك' }, lang)}
  </span>
);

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
  const label = text(isA ? poll.optionA : poll.optionB, lang);
  const image = isA ? poll.imageA : poll.imageB;
  const chosen = choice === side;

  if (cinematic) {
    return (
      <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen}
        className={`v2-overlay-option relative min-h-[66px] rounded-lg border p-2.5 text-start text-[13px] font-extrabold leading-snug text-[var(--v2-on-accent)] disabled:cursor-default ${chosen ? 'border-[var(--v2-on-accent)] bg-[var(--v2-accent)]' : 'border-[rgb(var(--v2-on-accent-rgb)/0.3)] bg-[rgb(var(--v2-dark-rgb)/0.5)]'}`}>
        {chosen && <PickBadge lang={lang} solid={false} />}
        {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <span className="mb-1 block text-2xl tabular-nums">{percent}%</span>}
        {label}
      </Button>
    );
  }

  return (
    <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen} aria-label={label}
      className={`relative block h-36 w-full min-w-0 overflow-hidden rounded-xl border-2 text-start disabled:cursor-default ${chosen ? 'border-[var(--v2-on-accent)] ring-2 ring-[var(--v2-accent)]' : 'border-[rgb(var(--v2-on-accent-rgb)/0.7)]'}`}>
      <img src={image} alt={label} className="absolute inset-0 h-full w-full object-cover" />
      <div className="v2-option-shade absolute inset-0" />
      <div className="absolute inset-x-2.5 bottom-3 z-10 text-[var(--v2-on-accent)]">
        {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <span className="mb-0.5 block text-xl font-extrabold tabular-nums">{percent}%</span>}
        <span className="block text-[12px] font-extrabold leading-tight">{label}</span>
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
  const label = text(isA ? poll.optionA : poll.optionB, lang);
  const chosen = choice === side;
  const dimmed = !!choice && !chosen;
  return (
    <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen} aria-label={label}
      className="relative block h-full w-full min-w-0 overflow-hidden text-start disabled:cursor-default">
      <img src={isA ? poll.imageA : poll.imageB} alt={label} className={`absolute inset-0 h-full w-full object-cover transition-[filter] ${dimmed ? 'saturate-[.75] brightness-[.88]' : ''}`} />
      <div className="v2-option-shade absolute inset-0" />
      {chosen && <div className="absolute inset-0 z-10 border-[3px] border-[var(--v2-accent)]" />}
      {chosen && <PickBadge lang={lang} />}
      {/* Extra padding on the inner edge keeps text clear of the centred VS badge. */}
      <div className={`absolute bottom-4 z-10 text-start text-[var(--v2-on-accent)] ${isA ? 'start-3 end-6' : 'start-6 end-3'}`}>
        {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <span className="mb-1 block font-display text-[26px] font-bold leading-none tabular-nums">{percent}%</span>}
        <span className="block text-[17px] font-extrabold leading-tight">{label}</span>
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
  const chosen = choice === side;
  return (
    <Button type="button" onClick={onVote} disabled={revealed} data-chosen={chosen}
      className={`v2-text-option relative min-h-[64px] rounded-lg border p-2.5 text-start text-[13px] font-bold leading-snug disabled:cursor-default ${chosen ? 'border-[var(--v2-accent)] bg-[var(--v2-accent-soft)] text-[var(--v2-accent)] ring-1 ring-[var(--v2-accent)]' : 'border-[var(--v2-line)] bg-[var(--v2-accent-softer)] text-[var(--v2-ink)]'}`}>
      {revealed && canShowPercentages(poll.votes, poll.evidenceKind) && <span className="mb-1 block text-2xl font-extrabold tabular-nums text-[var(--v2-accent)]">{percent}%</span>}
      {chosen && <PickBadge lang={lang} />}
      {text(isA ? poll.optionA : poll.optionB, lang)}
    </Button>
  );
}

export default function PreviewCard(props: PreviewCardProps) {
  const { poll, lang, t, choice, revealed, isDrop, immersive, onVote, onSkip, onReveal, onNext, onImmersive } = props;
  const [showBreakdown, setShowBreakdown] = useState(false);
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
  const context = poll.context ? text(poll.context, lang) : null;
  const [authorName, authorPlace] = poll.author ? text(poll.author, lang).split(' · ') : ['', ''];
  const author = { name: authorName, place: authorPlace };
  const isImageLayout = poll.format === 'cinematic';
  const isSplit = poll.format === 'split';
  const isLive = poll.format === 'live';

  const options = (cinematic = false) => (
    <div className="grid grid-cols-2 gap-2">
      <ImageOption poll={poll} side="A" lang={lang} choice={choice} revealed={revealed} cinematic={cinematic} onVote={() => onVote(poll.id, 'A')} />
      <ImageOption poll={poll} side="B" lang={lang} choice={choice} revealed={revealed} cinematic={cinematic} onVote={() => onVote(poll.id, 'B')} />
    </div>
  );

  const textOptions = (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <TextOption poll={poll} side="A" lang={lang} choice={choice} revealed={revealed} onVote={() => onVote(poll.id, 'A')} />
      <TextOption poll={poll} side="B" lang={lang} choice={choice} revealed={revealed} onVote={() => onVote(poll.id, 'B')} />
    </div>
  );

  // Swipe-to-vote on every poll template (left = A, right = B), alongside tap.
  const swipe = isLive ? {} : {
    onPointerDown: (event: PointerEvent<HTMLElement>) => { if (!revealed && !props.pending) { event.currentTarget.dataset.swipeX = String(event.clientX); event.currentTarget.dataset.swipeY = String(event.clientY); } },
    onPointerUp: (event: PointerEvent<HTMLElement>) => { const el = event.currentTarget; const x = el.dataset.swipeX; const y = el.dataset.swipeY; delete el.dataset.swipeX; delete el.dataset.swipeY; if (revealed || props.pending || x === undefined || y === undefined) return; const side = previewSwipeChoice(event.clientX - Number(x), event.clientY - Number(y)); if (side) { playSwipeSound(); onVote(poll.id, side); } },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => { delete event.currentTarget.dataset.swipeX; delete event.currentTarget.dataset.swipeY; },
  };

  return (
    <article id={`preview-${poll.id}`} {...swipe} aria-busy={props.pending || false} className={`${props.pending ? 'pointer-events-none' : ''} touch-pan-y v2-card-shadow v2-feed-card overflow-hidden bg-[var(--v2-surface)] ${immersive ? 'flex min-h-full w-full flex-col' : ''}`}>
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
          <div className={`relative mt-3 overflow-hidden rounded-[10px] bg-[var(--v2-dark)] ${immersive ? 'flex-1' : ''}`} style={{ height: immersive ? undefined : 190, minHeight: immersive ? 0 : 190 }}>
            <img src={poll.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
          </div>
          <h2 className="mb-0 mt-3 font-display text-[20px] font-bold leading-[1.12] tracking-[-0.03em]">“{question}”</h2>
          <div className="-mt-1.5">{textOptions}</div>
        </div>
      )}

      {isSplit && (
        <div className={`v2-split-layout pb-0 pt-2 ${immersive ? 'flex flex-1 flex-col' : ''}`}>
          <div className="px-3"><TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} dark={false} /></div>
          <h2 className="mb-0 mt-1 px-3 font-display text-[21px] font-bold leading-[1.12] tracking-[-0.03em]">{question}</h2>
          {context && <p className="v2-hide-short mb-0 mt-1 truncate px-3 text-[11px] text-[var(--v2-muted)]">{context}</p>}
          <div className={`relative mt-2 grid grid-cols-2 gap-px overflow-hidden bg-[var(--v2-surface)] touch-pan-y ${immersive ? 'min-h-0 flex-1' : 'v2-split-stage'}`}
            >
            <SplitHalf poll={poll} side="A" lang={lang} choice={choice} revealed={revealed} onVote={() => onVote(poll.id, 'A')} />
            <SplitHalf poll={poll} side="B" lang={lang} choice={choice} revealed={revealed} onVote={() => onVote(poll.id, 'B')} />
            <span className="pointer-events-none absolute left-1/2 top-[38%] z-20 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[var(--v2-surface)] bg-[var(--v2-dark)] text-[10px] font-extrabold text-[var(--v2-on-accent)]">VS</span>
          </div>
        </div>
      )}

      {isImageLayout && (
        <div className={`relative isolate overflow-hidden bg-[var(--v2-dark)] ${immersive ? 'flex-1' : ''}`} style={{ height: immersive ? undefined : 318, minHeight: immersive ? 0 : 318 }}>
          <img src={poll.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="v2-cinematic-shade absolute inset-0" />
          <div className="absolute inset-x-3 top-3 z-20"><TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} /></div>
          <div className="absolute inset-x-3 top-14 z-10 text-[var(--v2-on-accent)]">
            <h2 className="m-0 font-display text-[24px] font-bold leading-[1.16] tracking-[-0.035em]">{question}</h2>
            {context && <p className="mt-2 text-[11px] leading-relaxed opacity-80">{context}</p>}
          </div>
          <div className="absolute inset-x-3 bottom-3 z-10">{options(poll.format === 'cinematic')}</div>
        </div>
      )}

      {poll.format === 'bold' && (
        <div className={`v2-bold-layout ${immersive ? 'flex flex-1 flex-col justify-center' : ''}`}>
          <TopRow poll={poll} lang={lang} t={t} onImmersive={onImmersive} hideExpand={immersive} dark={false} />
          <img src={poll.heroImage} alt="" className="v2-bold-image h-48 w-full object-cover" />
          <h2 className="m-0 font-display text-[24px] font-bold leading-[1.16] tracking-[-0.04em]">{question}</h2>
          {context && <p className="mt-2 text-[11px] leading-relaxed text-[var(--v2-muted)]">{context}</p>}
          {textOptions}
        </div>
      )}

      {poll.format === 'color' && (
        <div className={immersive ? 'flex flex-1 flex-col' : ''}>
          <div className="v2-color-stage grid min-h-[250px] flex-1 grid-cols-[1.15fr_.85fr]">
            <div className="flex flex-col bg-[var(--v2-accent)] p-3 text-[var(--v2-on-accent)]">
              <div className="flex items-start justify-between gap-2">
                <span className="rounded-full bg-[rgb(var(--v2-dark-rgb)/0.4)] px-2 py-1 text-[9px] font-bold">{poll.evidenceKind === 'example' ? t('Example data') : t('Fresh decision')}</span>
                <Button type="button" onClick={onImmersive} aria-label={t('Full screen')} className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--v2-dark-rgb)/0.25)]"><Maximize2 className="h-4 w-4" /></Button>
              </div>
              <span className="mt-3 text-[10px] font-extrabold uppercase tracking-[.12em] opacity-80">{text(poll.category, lang)}</span>
              <h2 className="mb-0 mt-2 font-display text-[21px] font-bold leading-[1.2] tracking-[-0.04em]">{question}</h2>
              {context && <p className="mt-3 text-[11px] leading-relaxed opacity-80">{context}</p>}
            </div>
            <div className="relative min-w-0 overflow-hidden"><img src={poll.heroImage} alt="" className="absolute inset-0 h-full w-full object-cover" /></div>
          </div>
          <div className="px-3 pb-2">{textOptions}</div>
        </div>
      )}

      {poll.format === 'insight' && (
        <div className={`v2-intelligence ${immersive ? 'flex flex-1 flex-col' : ''}`}>
          <div className="relative h-36 overflow-hidden">
            <img src={poll.heroImage} alt="" className="h-full w-full object-cover" />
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
                <p className="mb-0 mt-3 text-[10px] opacity-70">{poll.evidenceKind === 'example' ? t('Example data · isolated preview') : isEarlyResult(poll.votes, poll.evidenceKind) ? `${t('Early results')} · ${t('{count} recorded votes', { count: formatVotes(poll.votes, lang) })}` : t('Recorded votes')}</p>
              </> : <p className="m-0 text-sm font-semibold">{poll.votes > 0 ? t('{count} recorded votes', { count: formatVotes(poll.votes, lang) }) : t('No recorded votes yet')}</p>}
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

      <div className="v2-card-footer bg-[var(--v2-surface)] px-3 pb-1 pt-1.5">
        <div className="flex items-center gap-1.5 text-[10px] text-[var(--v2-muted)]">
          <Users className="h-3.5 w-3.5" />
          <span>{poll.format === 'insight' && poll.votes === 0 ? (poll.evidenceKind === 'example' ? t('Example data · isolated preview') : t('Early-stage evidence')) : <>{poll.evidenceKind === 'unavailable' ? t('More evidence is needed for a reliable finding.') : poll.votes === 0 ? t('No recorded votes yet') : <>{isEarlyResult(poll.votes, poll.evidenceKind) ? `${t('Early results')} · ` : ''}{t('{count} recorded votes', { count: formatVotes(poll.votes, lang) })}</>}{poll.evidenceKind === 'example' ? ` · ${t('Example data')}` : ''}</>}</span>
          <span className="flex-1" />
          {!choice && revealed && <span>{t('Result revealed without voting')}</span>}
        </div>
        <div className="mt-0.5 flex min-h-9 items-center gap-1">
          {!revealed ? (
            <>
              <Button type="button" onClick={() => onSkip(poll.id)} className="min-h-9 rounded-lg px-1.5 text-[11px] font-bold text-[var(--v2-muted)]">{t('Skip')}</Button>
              <Button type="button" onClick={() => onReveal(poll.id)} className="flex min-h-9 items-center gap-1 rounded-lg px-1.5 text-[11px] font-bold text-[var(--v2-muted)]"><Eye className="h-3.5 w-3.5" />{t('Skip & view results')}</Button>
            </>
          ) : poll.format !== 'insight' ? (
            <Button type="button" onClick={() => setShowBreakdown((value) => !value)} className="flex min-h-9 items-center gap-1.5 rounded-lg px-1.5 text-[11px] font-bold text-[var(--v2-accent)]">
              <BarChart3 className="h-3.5 w-3.5" />{showBreakdown ? t('Hide breakdown') : t('Explore the breakdown')}
            </Button>
          ) : null}
          <span className="flex-1" />
          {isDrop && revealed && onNext && (
            <Button type="button" onClick={onNext} className="flex min-h-10 items-center gap-1 rounded-xl bg-[var(--v2-accent)] px-3 text-[10px] font-extrabold text-[var(--v2-on-accent)]">{t('Next question')}<ChevronRight className="v2-rtl-flip h-3.5 w-3.5" /></Button>
          )}
        </div>
        {choice && user && ['bold', 'insight'].includes(poll.format) && <Button onClick={() => navigate('/taste-profile')} className="mt-1 flex min-h-11 w-full items-center gap-2 border-t border-[var(--v2-line)] text-start text-[11px] font-semibold text-[var(--v2-accent)]"><Sparkles className="h-4 w-4" />{t('Explore your Taste Profile & Decision Identity')}<ChevronRight className="v2-rtl-flip ms-auto h-4 w-4" /></Button>}
        {revealed && showBreakdown && poll.format !== 'insight' && <ResultBreakdown poll={poll} lang={lang} t={t} />}
      </div>
    </article>
  );
}
