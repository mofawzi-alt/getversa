import { useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import Button from './PreviewButton';
import type { PreviewLanguage, PreviewPoll } from './previewData';

type T = (key: string, vars?: Record<string, string | number>) => string;
const num = (n: number, lang: PreviewLanguage) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(n);

/**
 * Swipeable group of existing questions from one category. Sideways movement is the
 * browser's own scrolling, so vertical feed scrolling stays native and RTL mirrors itself.
 * Voting and results belong to the cards it is given.
 */
export default function PollCarousel({ title, polls, votes, lang, t, renderSlide, onIndexChange }: {
  title: string; polls: PreviewPoll[]; votes: Record<string, 'A' | 'B'>; lang: PreviewLanguage; t: T;
  renderSlide: (poll: PreviewPoll) => ReactNode;
  /** Slide now in view; `polls.length` is the closing summary. */
  onIndexChange?: (index: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLSpanElement>(null);
  const [index, setIndex] = useState(0);
  const count = polls.length;
  const answered = polls.filter(poll => votes[poll.id]).length;
  const onScroll = () => {
    const el = track.current;
    if (!el?.clientWidth) return;
    const next = Math.max(0, Math.min(count, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
    if (next !== index) onIndexChange?.(next);
    setIndex(next);
  };
  const go = (target: number) => {
    const el = track.current;
    if (!el) return;
    const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollTo({ left: sign * target * el.clientWidth, behavior: 'smooth' });
  };
  return (
    <>
      <section data-testid="poll-carousel" aria-roledescription="carousel" aria-label={title} className="v2-carousel border-t border-[var(--v2-line)] bg-[var(--v2-surface)]">
        <header className="flex items-center gap-2 px-3 pb-2 pt-3">
          <h3 className="m-0 min-w-0 flex-1 truncate font-display text-[16px] font-bold text-[var(--v2-ink)]">{title}</h3>
          <span data-testid="carousel-counter" dir="ltr" className="flex-none rounded-full bg-[var(--v2-accent-soft)] px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-[var(--v2-accent)]">{num(Math.min(index + 1, count), lang)}/{num(count, lang)}</span>
        </header>
        <div ref={track} onScroll={onScroll} data-testid="carousel-track" className="v2-carousel-track flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
          {polls.map((poll, i) => (
            <div key={poll.id} data-testid="carousel-slide" className="w-full flex-none snap-start">
              {renderSlide(poll)}
              {votes[poll.id] && (
                <Button type="button" onClick={() => go(i + 1)} data-testid="carousel-next" className="ms-auto flex min-h-10 items-center gap-1 px-3 text-[12px] font-extrabold text-[var(--v2-accent)]">
                  {t('Next')}<ChevronRight className="v2-rtl-flip h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
          <div data-testid="carousel-summary" className="flex w-full flex-none snap-start flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <p className="m-0 font-display text-[22px] font-bold text-[var(--v2-ink)]">{t('You answered {answered} of {count}', { answered: num(answered, lang), count: num(count, lang) })}</p>
            <Button type="button" onClick={() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="flex min-h-11 items-center gap-1 rounded-xl bg-[var(--v2-accent)] px-4 text-[12px] font-extrabold text-[var(--v2-on-accent)]">{t('Back to the feed')}</Button>
          </div>
        </div>
        <div data-testid="carousel-dots" className="flex items-center justify-center gap-1.5 pb-3 pt-2" aria-hidden="true">
          {Array.from({ length: count + 1 }, (_, i) => (
            <span key={i} data-active={i === index} className={`h-1.5 rounded-full transition-all ${i === index ? 'w-4 bg-[var(--v2-accent)]' : 'w-1.5 bg-[var(--v2-line)]'}`} />
          ))}
        </div>
      </section>
      <span ref={end} className="v2-carousel-end" />
    </>
  );
}
