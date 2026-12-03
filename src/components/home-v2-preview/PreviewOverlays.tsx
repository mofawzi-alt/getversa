import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, X } from 'lucide-react';
import PreviewCard, { type PreviewT } from './PreviewCard';
import { previewPolls, type LocalizedText, type PreviewLanguage, type PreviewPoll } from './previewData';

export interface PreviewStory {
  id: string;
  label: LocalizedText;
  title: LocalizedText;
  body: LocalizedText;
  image: string;
}

const text = (value: LocalizedText, lang: PreviewLanguage) => value[lang];

interface PortalBaseProps {
  children: ReactNode;
  lang: PreviewLanguage;
  accent: 'blue' | 'red';
}

function PortalBase({ children, lang, accent }: PortalBaseProps) {
  return createPortal(
    <div className="v2-portal" data-accent={accent} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {children}
    </div>,
    document.body,
  );
}

export function PreviewSheet({ title, onClose, children, lang, accent, t }: PortalBaseProps & { title: string; onClose: () => void; t: PreviewT }) {
  return createPortal(
    <div className="v2-portal flex items-end justify-center bg-[rgb(var(--v2-dark-rgb)/0.45)] p-4 backdrop-blur-sm" data-accent={accent} dir={lang === 'ar' ? 'rtl' : 'ltr'} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className="max-h-[82dvh] w-full max-w-[560px] overflow-y-auto rounded-[26px] bg-[var(--v2-surface)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-[var(--v2-ink)] shadow-2xl">
        <div className="mb-4 flex items-center gap-3">
          <h2 className="m-0 flex-1 font-display text-xl font-bold">{title}</h2>
          <button autoFocus type="button" onClick={onClose} aria-label={t('Close')} className="grid h-11 w-11 place-items-center rounded-full border border-[var(--v2-line)] bg-[var(--v2-surface)] text-[var(--v2-ink)]"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

export function StoryViewer({ story, onClose, lang, accent, t }: {
  story: PreviewStory;
  onClose: () => void;
  lang: PreviewLanguage;
  accent: 'blue' | 'red';
  t: PreviewT;
}) {
  return (
    <PortalBase lang={lang} accent={accent}>
      <div className="relative h-full overflow-hidden bg-[var(--v2-dark)]">
        <img src={story.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
        <div className="v2-story-shade absolute inset-0" />
        <div className="absolute inset-x-4 top-[calc(0.75rem+env(safe-area-inset-top))] z-10 h-1 overflow-hidden rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.25)]"><div className="h-full w-2/3 rounded-full bg-[var(--v2-on-accent)]" /></div>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="absolute end-4 top-[calc(1.75rem+env(safe-area-inset-top))] z-20 grid h-11 w-11 place-items-center rounded-full bg-[rgb(var(--v2-dark-rgb)/0.4)] text-[var(--v2-on-accent)]"><X className="h-5 w-5" /></button>
        <div className="absolute inset-x-6 bottom-[calc(2rem+env(safe-area-inset-bottom))] text-[var(--v2-on-accent)]">
          <span className="text-[10px] font-extrabold uppercase tracking-[.12em]">{text(story.label, lang)}</span>
          <h2 className="mb-2 mt-3 font-display text-4xl font-bold leading-[1.04] tracking-[-0.045em]">{text(story.title, lang)}</h2>
          <p className="max-w-md text-sm leading-relaxed opacity-80">{text(story.body, lang)}</p>
          <span className="mt-5 inline-block rounded-full bg-[rgb(var(--v2-on-accent-rgb)/0.15)] px-3 py-1.5 text-[10px] font-bold">{t('Simulated data only')}</span>
        </div>
      </div>
    </PortalBase>
  );
}

export function ImmersiveViewer({ lang, accent, t, votes, revealed, onVote, onSkip, onReveal, onClose }: {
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
  return (
    <PortalBase lang={lang} accent={accent}>
      <header className="flex min-h-[calc(60px+env(safe-area-inset-top))] items-center gap-3 border-b border-[var(--v2-line)] bg-[var(--v2-surface)] px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} className="flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--v2-accent-soft)] px-3 text-xs font-bold text-[var(--v2-accent)]"><ChevronLeft className="v2-rtl-flip h-4 w-4" />{t('Return to feed')}</button>
        <div className="min-w-0 flex-1 text-end">
          <p className="truncate text-sm font-extrabold">{t('Immersive browsing')}</p>
          <p className="truncate text-[10px] text-[var(--v2-muted)]">{t('Swipe or scroll to explore')} · {t('Preview data')}</p>
        </div>
      </header>
      <div className="v2-immersive-scroll v2-no-scrollbar overflow-y-auto overscroll-contain">
        {previewPolls.map((poll: PreviewPoll) => (
          <div key={poll.id} className="v2-immersive-slide flex p-2.5">
            <PreviewCard
              poll={poll}
              lang={lang}
              t={t}
              choice={votes[poll.id]}
              revealed={revealed.has(poll.id)}
              immersive
              onVote={onVote}
              onSkip={onSkip}
              onReveal={onReveal}
              onImmersive={() => document.getElementById(`preview-${poll.id}`)?.scrollIntoView({ behavior: 'smooth' })}
            />
          </div>
        ))}
      </div>
    </PortalBase>
  );
}
