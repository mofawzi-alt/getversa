import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Button from './PreviewButton';
import { createPortal } from 'react-dom';
import { ChevronLeft, X } from 'lucide-react';
import PreviewCard, { type PreviewT } from './PreviewCard';
import { type LocalizedText, type PreviewLanguage, type PreviewPoll } from './previewData';
import { shortOption, type GuessOutcome } from './previewStories';
import { STANDING_TEXT, pickCountLabel, earlyTallyText, type PickResult } from '@/lib/pickResult';
import { useVisiblePickResult } from '@/hooks/useVisiblePickResult';
import { useAuth } from '@/contexts/AuthContext';
import { useImagePinch } from '@/hooks/useImagePinch';
import { openPlaybackScope, VideoPlaybackScopeContext } from '@/lib/videoPlayback';

export interface PreviewStory {
  id: string;
  label: LocalizedText;
  title: LocalizedText;
  body: LocalizedText;
  image: string;
  /** Second option's photo; Daily Pulse and Closing Soon stack the pair. */
  imageB?: string;
  optionA?: LocalizedText;
  optionB?: LocalizedText;
  /** Circle this slide belongs to; the progress bars show that circle's slides. */
  group?: string;
  action?: { label: string; onSelect: () => void };
  /** Guess the Result: a prediction kept apart from votes; the outcome carries only what the result rules allow. */
  guess?: { predicted?: 'A' | 'B'; outcome: GuessOutcome; result?: PickResult | null; onPredict: (choice: 'A' | 'B') => void };
  /** Instant result after the person's own pick (genuine votes; a guest's pick shown on their screen only). */
  result?: { outcome: PickResult; pollId?: string; choice?: 'A' | 'B'; onSignIn?: () => void };
}

const text = (value: LocalizedText, lang: PreviewLanguage) => value[lang];

interface PortalBaseProps {
  children: ReactNode;
  lang: PreviewLanguage;
  accent: 'blue' | 'red';
  className?: string;
}

/** Instant result inside a story: raw counts under ten genuine votes, a percentage bar from ten, then the majority/minority/tie line. */
function StoryResult({ result, a, b, lang, t, onSignIn, guessFeedback = false, pollId, choice }: { result: PickResult; a: string; b: string; lang: PreviewLanguage; t: PreviewT; onSignIn?: () => void; guessFeedback?: boolean; pollId?: string; choice?: 'A' | 'B' }) {
  const { user } = useAuth();
  const live = useVisiblePickResult(pollId, result.votesA - (result.uncountedPick && choice === 'A' ? 1 : 0), result.votesB - (result.uncountedPick && choice === 'B' ? 1 : 0), choice, !user);
  if (pollId && live) result = live;
  const full = result.mode === 'full';
  const num = (value: number) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(value);
  return (
    <div className="mt-3 max-w-md" data-testid="story-result" data-mode={result.mode}>
      {full && (
        <div className="flex h-2.5 overflow-hidden rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.3)]" role="img" aria-label={`${a} ${result.percentA}% · ${b} ${result.percentB}%`}>
          <div className="h-full bg-[var(--v2-accent)]" style={{ width: `${result.percentA}%` }} />
        </div>
      )}
      <div className="mt-1.5 flex justify-between gap-3 text-[13px] font-bold">
        <span className="min-w-0 truncate">{a} {full ? `${result.percentA}%` : num(result.votesA)}</span>
        <span className="min-w-0 truncate">{b} {full ? `${result.percentB}%` : num(result.votesB)}</span>
      </div>
      <p className="mb-0 mt-1 text-[12px] leading-snug"><span className="opacity-80" data-testid="story-result-count">{full ? pickCountLabel(result, lang) : earlyTallyText(result, a, b, t, lang)}</span>{full && <> — <strong data-testid="story-result-standing">{t(guessFeedback ? ({ majority: 'You guessed right!', first: 'You guessed right!', minority: 'Not this time', tie: 'Too close to call' } as const)[result.standing] : STANDING_TEXT[result.standing])}</strong></>}</p>
      {onSignIn && <Button type="button" onClick={onSignIn} data-testid="story-sign-in" className="pointer-events-auto mt-0.5 flex min-h-6 items-center text-[12px] font-bold underline">{t('Sign in so your pick counts')}</Button>}
    </div>
  );
}

function PortalBase({ children, lang, accent, className = '' }: PortalBaseProps) {
  return createPortal(
    <div className={`v2-portal ${className}`} data-accent={accent} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {children}
    </div>,
    document.body,
  );
}

export function PreviewSheet({ title, subtitle, discovery = false, onClose, children, lang, accent, t }: PortalBaseProps & { title: string; subtitle?: string; discovery?: boolean; onClose: () => void; t: PreviewT }) {
  return createPortal(
    <div className={`v2-portal flex items-end justify-center ${discovery ? 'v2-sheet-dim backdrop-blur-sm' : 'bg-[rgb(var(--v2-dark-rgb)/0.45)] p-4 backdrop-blur-sm'}`} data-accent={accent} dir={lang === 'ar' ? 'rtl' : 'ltr'} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className={discovery ? 'v2-discovery-sheet max-h-[86dvh] w-full max-w-[560px] overflow-y-auto bg-[var(--v2-surface)] text-[var(--v2-ink)]' : 'max-h-[82dvh] w-full max-w-[560px] overflow-y-auto rounded-[26px] bg-[var(--v2-surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[var(--v2-ink)] shadow-2xl'}>
        {discovery && <div className="v2-discovery-grab" aria-hidden="true" />}
        <div className={`${discovery ? 'mb-3' : 'mb-4'} flex items-center gap-3`}>
          <div className="min-w-0 flex-1">
            <h2 className="m-0 font-display text-xl font-bold">{title}</h2>
            {subtitle && <p className="m-0 mt-0.5 text-[12.5px] leading-snug text-[var(--v2-muted)]">{subtitle}</p>}
          </div>
          <Button autoFocus type="button" onClick={onClose} aria-label={t('Close')} className="grid h-11 w-11 place-items-center rounded-full border border-[var(--v2-line)] bg-[var(--v2-surface)] text-[var(--v2-ink)]"><X className="h-5 w-5" /></Button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

const STORY_MS = 6000;

export function StoryViewer({ stories, index, onIndexChange, onClose, lang, accent, t }: {
  stories: PreviewStory[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  lang: PreviewLanguage;
  accent: 'blue' | 'red';
  t: PreviewT;
}) {
  const story = stories[index];
  const groupSlides = stories.filter(s => s.group === story?.group);
  const groupIndex = groupSlides.indexOf(story);
  const [progress, setProgress] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const pinching = useRef(false);
  const pinchRef = useImagePinch(active => { pinching.current = active; touch.current = null; });
  const rtl = lang === 'ar';
  const go = (dir: 1 | -1) => {
    const next = index + dir;
    if (next < 0) { setProgress(0); return; }
    if (next >= stories.length) { onClose(); return; }
    onIndexChange(next);
  };
  const guess = story?.guess;
  // A guess slide waits for the person's guess, then gives time to read the outcome.
  const waitingForGuess = Boolean(guess && !guess.predicted);
  useEffect(() => {
    setProgress(0);
    if (waitingForGuess) return;
    let elapsed = 0;
    let last = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      if (!pinching.current) elapsed += now - last;
      last = now;
      const p = elapsed / STORY_MS;
      if (p >= 1) { window.clearInterval(id); go(1); } else setProgress(p);
    }, 50);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, waitingForGuess]);
  const stackedPair = Boolean(story && story.imageB && story.imageB !== story.image && (story.group === 'pulse' || story.group === 'closing'));
  const textRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Stacked stories: shrink the question until it fits in three lines inside its own area.
  useLayoutEffect(() => {
    const title = titleRef.current; const box = textRef.current; const inner = innerRef.current;
    if (!title || !box || !inner) return;
    title.style.fontSize = '';
    if (!stackedPair) return;
    const fit = () => {
      for (let size = 28; size >= 14; size -= 1) {
        title.style.fontSize = `${size}px`;
        const lines = title.scrollHeight / parseFloat(getComputedStyle(title).lineHeight);
        const style = getComputedStyle(box);
        const room = box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        if (lines <= 3.2 && inner.offsetHeight <= room) break;
      }
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [stackedPair, story?.id, lang]);
  if (!story) return null;
  return (
    <PortalBase lang={lang} accent={accent}>
      <div
        ref={pinchRef}
        className={`relative h-full overflow-hidden bg-[var(--v2-dark)] ${stackedPair ? 'flex flex-col' : ''}`}
        onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={e => {
          const s = touch.current; touch.current = null;
          if (!s) return;
          const dx = e.changedTouches[0].clientX - s.x; const dy = e.changedTouches[0].clientY - s.y;
          if (dy > 80 && Math.abs(dy) > Math.abs(dx)) { onClose(); return; }
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go((dx < 0) !== rtl ? 1 : -1);
        }}
      >
        {stackedPair
          ? <div key={story.id} className="relative h-[60%] w-full shrink-0" data-testid="story-stacked-pair">
              {([['A', story.image, story.optionA], ['B', story.imageB, story.optionB]] as const).map(([side, image, label]) => {
                const name = label ? shortOption(text(label, lang)) : '';
                return (
                  <div key={side} className="relative h-1/2 w-full overflow-hidden" data-testid={`story-photo-${side}`}>
                    <img data-pinch-image src={image} alt={name} className="block h-full w-full object-cover object-[center_30%]" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[rgb(var(--v2-dark-rgb)/0.85)] to-transparent" />
                    {name && <span data-testid={`story-option-${side}`} className={`absolute start-4 z-10 max-w-[calc(100%-2rem)] truncate text-base font-bold text-[var(--v2-on-accent)] ${side === 'A' ? 'bottom-6' : 'bottom-3'}`}>{name}</span>}
                  </div>
                );
              })}
              <span className="pointer-events-none absolute left-1/2 top-1/2 z-10 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--v2-on-accent)] text-[10px] font-extrabold text-[var(--v2-dark)]">{t('VS')}</span>
            </div>
          : story.imageB && story.imageB !== story.image
          ? <div key={story.id} className="absolute inset-0 flex opacity-80" dir="ltr"><img data-pinch-image src={story.image} alt="" className="h-full w-1/2 object-cover" /><img data-pinch-image src={story.imageB} alt="" className="h-full w-1/2 object-cover" /></div>
          : <img data-pinch-image key={story.id} src={story.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
        {stackedPair
          ? <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[rgb(var(--v2-dark-rgb)/0.65)] to-transparent" />
          : <div className="v2-story-shade absolute inset-0" />}
        <div className="absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 flex gap-1">
          {groupSlides.map((s, i) => (
            <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.25)]">
              <div className="h-full rounded-full bg-[var(--v2-on-accent)]" style={{ width: `${i < groupIndex ? 100 : i === groupIndex ? progress * 100 : 0}%` }} />
            </div>
          ))}
        </div>
        <button type="button" aria-label={t('Previous')} onClick={() => go(rtl ? 1 : -1)} className="absolute inset-y-0 left-0 z-10 w-1/3" />
        <button type="button" aria-label={t('Next')} onClick={() => go(rtl ? -1 : 1)} className="absolute inset-y-0 right-0 z-10 w-2/3" />
        <Button type="button" onClick={onClose} aria-label={t('Close')} className="absolute end-4 top-[calc(1.75rem+env(safe-area-inset-top))] z-20 grid h-11 w-11 place-items-center rounded-full bg-[rgb(var(--v2-dark-rgb)/0.4)] text-[var(--v2-on-accent)]"><X className="h-5 w-5" /></Button>
        <div className={`pointer-events-none z-20 text-[var(--v2-on-accent)] ${stackedPair ? 'relative flex min-h-0 flex-1 flex-col justify-center overflow-hidden px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3' : 'absolute inset-x-6 bottom-[calc(2rem+env(safe-area-inset-bottom))]'}`} data-testid="story-text" ref={textRef}>
          <div ref={innerRef}>
          <span className={`text-[10px] font-extrabold uppercase tracking-[.12em] ${story.result && stackedPair ? 'v2-hide-short' : ''}`}>{text(story.label, lang)}</span>
          <h2 ref={titleRef} data-testid="story-title" className={`mb-2 mt-3 font-display font-bold tracking-[-0.045em] ${stackedPair ? 'line-clamp-3 leading-[1.12]' : 'leading-[1.04]'} ${guess || stackedPair ? 'text-[28px]' : 'text-4xl'}`}>{text(story.title, lang)}</h2>
          {!(story.result && stackedPair) && <p data-testid="story-body" className={`max-w-md leading-relaxed ${guess ? 'text-base font-semibold' : 'text-sm opacity-80'}`}>{text(story.body, lang)}</p>}
          {guess && story.optionA && story.optionB && (() => {
            const names = { A: text(story.optionA, lang), B: text(story.optionB, lang) };
            const { outcome, predicted } = guess;
            if (!predicted) return (
              <div className="pointer-events-auto mt-4 max-w-md" data-testid="story-guess-choices">
                <div className="grid grid-cols-2 gap-2">
                  {(['A', 'B'] as const).map(side => (
                    <Button key={side} type="button" onClick={() => guess.onPredict(side)} className="min-h-12 rounded-2xl border border-[rgb(var(--v2-on-accent-rgb)/0.45)] bg-[rgb(var(--v2-on-accent-rgb)/0.16)] px-3 py-2 text-sm font-bold leading-tight text-[var(--v2-on-accent)] backdrop-blur-sm">{names[side]}</Button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] opacity-70">{t('Your guess is not a vote.')}</p>
              </div>
            );
            return (
              <div className="mt-4 max-w-md" data-testid="story-guess-outcome" data-state={outcome.state}>
                <p className="text-sm font-semibold">
                  {t('You guessed {option}.', { option: names[predicted] })}
                </p>
                {guess.result ? <StoryResult result={guess.result} a={names.A} b={names.B} lang={lang} t={t} guessFeedback /> : outcome.state === 'locked' ? (
                  <>
                    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.3)]" role="progressbar" aria-valuemin={0} aria-valuemax={10} aria-valuenow={outcome.votes}>
                      <div className="h-full rounded-full bg-[var(--v2-on-accent)]" style={{ width: `${outcome.progress * 100}%` }} />
                    </div>
                    <p className="mt-1.5 text-[12px] font-bold">
                      {t('{votes} of 10 votes', { votes: outcome.votes })} · {outcome.needed === 1 ? t('1 more vote unlocks the results') : t('{count} more votes unlock the results', { count: outcome.needed })}
                    </p>
                  </>
                ) : null}
                <p className="mt-2 text-[11px] opacity-70">{t('Your guess is not a vote.')}</p>
              </div>
            );
          })()}
          {story.result && story.optionA && story.optionB && <StoryResult pollId={story.result.pollId} choice={story.result.choice} result={story.result.outcome} a={shortOption(text(story.optionA, lang))} b={shortOption(text(story.optionB, lang))} lang={lang} t={t} onSignIn={story.result.onSignIn} />}
          {story.action && <Button type="button" onClick={story.action.onSelect} data-testid="story-action" className={`pointer-events-auto inline-flex min-h-11 ${stackedPair ? (story.result ? 'mt-2' : 'mt-4') : 'mt-5'} items-center rounded-full bg-[var(--v2-on-accent)] px-5 text-[12px] font-extrabold text-[var(--v2-dark)]`}>{story.action.label}</Button>}
          </div>
        </div>
      </div>
    </PortalBase>
  );
}

export function ImmersiveViewer({ polls, initialPollId, pendingId, lang, accent, t, votes, revealed, onVote, onSkip, onReveal, onClose }: {
  polls: PreviewPoll[];
  initialPollId: string;
  pendingId: string | null;
  lang: PreviewLanguage;
  accent: 'blue' | 'red';
  t: PreviewT;
  votes: Record<string, 'A' | 'B'>;
  revealed: Set<string>;
  onVote: (pollId: string, choice: 'A' | 'B') => void;
  onSkip: (pollId: string) => void;
  onReveal: (pollId: string) => void;
  onClose: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const playbackScope = useId();
  useLayoutEffect(() => openPlaybackScope(playbackScope), [playbackScope]);
  useEffect(() => {
    const slide = scrollRef.current?.querySelector(`[data-poll-id="${initialPollId}"]`);
    if (slide instanceof HTMLElement) slide.scrollIntoView({ block: 'start' });
  }, [initialPollId]);
  return (
    <PortalBase lang={lang} accent={accent} className="v2-immersive">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-3 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <Button type="button" onClick={onClose} aria-label={t('Return to feed')} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--v2-dark-rgb)/0.7)] text-[var(--v2-on-accent)]"><ChevronLeft className="v2-rtl-flip h-5 w-5" /></Button>
        <span className="rounded-full bg-[rgb(var(--v2-dark-rgb)/0.7)] px-2.5 py-1 text-[9px] font-bold text-[var(--v2-on-accent)]">{t('Immersive browsing')}</span>
      </div>
      <VideoPlaybackScopeContext.Provider value={playbackScope}>
      <div ref={scrollRef} className="v2-immersive-scroll v2-no-scrollbar overflow-y-auto overscroll-contain">
        {polls.map((poll: PreviewPoll) => (
          <div key={poll.id} data-poll-id={poll.id} className="v2-immersive-slide flex px-1.5 pb-1.5 pt-[calc(3.25rem+env(safe-area-inset-top))]">
            <PreviewCard
              poll={poll}
              lang={lang}
              t={t}
              choice={votes[poll.id]}
              revealed={Boolean(votes[poll.id]) || revealed.has(poll.id)}
              pending={pendingId === poll.id}
              immersive
              onVote={onVote}
              onSkip={onSkip}
              onReveal={onReveal}
              onImmersive={() => document.getElementById(`preview-${poll.id}`)?.scrollIntoView({ behavior: 'smooth' })}
            />
          </div>
        ))}
      </div>
      </VideoPlaybackScopeContext.Provider>
    </PortalBase>
  );
}
