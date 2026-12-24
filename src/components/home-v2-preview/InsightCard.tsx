import { BarChart3, Maximize2 } from 'lucide-react';
import Button from './PreviewButton';
import type { PreviewT } from './PreviewCard';
import { canShowPercentages } from './previewState';
import type { PreviewLanguage, PreviewPoll } from './previewData';
import { pickResult } from '@/lib/pickResult';

/** A results card may show only a question the person already answered, with real results (ten or more genuine votes). */
export const insightReady = (poll: PreviewPoll, choice?: 'A' | 'B') =>
  Boolean(choice) && poll.sourceKind === 'poll' && poll.evidenceKind === 'recorded' && canShowPercentages(poll.votes, poll.evidenceKind);

/**
 * "Egypt said": the real result of a question the person already answered, as one compact card: question, percentages, bar and the person's side sit together, with no empty space.
 * It reads the same genuine totals as the question card and never shows below ten votes.
 */
export default function InsightCard({ poll, choice, guest = false, lang, t, label, onOpen }: {
  poll: PreviewPoll; choice?: 'A' | 'B'; /** A visitor's own pick shows on their screen only, exactly as on the question card. */ guest?: boolean;
  lang: PreviewLanguage; t: PreviewT; label: string; onOpen: () => void;
}) {
  if (!insightReady(poll, choice)) return null;
  // Same figures as the question card after the person's pick.
  const result = pickResult(poll.votesA, poll.votesB, choice, { uncountedPick: guest });
  const a = result?.mode === 'full' ? result.percentA : poll.percentA, b = 100 - a;
  const count = new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-US').format(poll.votes);
  return (
    <article data-testid={`insight-${poll.id}`} className="v2-feed-card v2-insight overflow-hidden">
      <div className="v2-insight-panel flex flex-col px-4 pb-5 pt-3.5">
        <div className="flex items-center gap-2">
          <p className="m-0 flex min-w-0 flex-1 items-center gap-1.5 text-[11px] font-extrabold uppercase text-[var(--v2-accent)]"><BarChart3 className="h-4 w-4 flex-none" /><span className="truncate">{label}</span></p>
          <Button type="button" onClick={onOpen} aria-label={t('Full screen')} className="grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--v2-accent)]"><Maximize2 className="h-4 w-4" /></Button>
        </div>
        <h2 className="v2-q v2-q-lg mt-2 font-display">{poll.question[lang]}</h2>
        <p className="v2-insight-figure mb-0 mt-3.5 font-display" data-testid="insight-figure"><span dir="ltr" className="inline-block">{a}%</span> <span className="v2-insight-vs">{t('vs')}</span> <span dir="ltr" className="inline-block">{b}%</span></p>
        <div className="mt-3 flex justify-between gap-4 text-[15px] font-bold leading-snug">
          <span className="min-w-0">{poll.optionA[lang]}</span>
          <span className="min-w-0 text-end">{poll.optionB[lang]}</span>
        </div>
        <div className="v2-insight-bar mt-2" role="img" aria-label={`${poll.optionA[lang]} ${a}% · ${poll.optionB[lang]} ${b}%`}>
          <span data-lead={a >= b} style={{ flexGrow: Math.max(a, 4) }} />
          <span data-lead={b > a} style={{ flexGrow: Math.max(b, 4) }} />
        </div>
        <p className="mb-0 mt-3 text-[15px] font-extrabold text-[var(--v2-accent)]" data-testid="insight-mine">{t("You're with the {percent}%", { percent: choice === 'A' ? a : b })}</p>
        <p className="mb-0 mt-1 text-[12px] text-[var(--v2-insight-muted)]" data-testid="insight-count">{t('Based on {count} votes', { count })}</p>
      </div>
    </article>
  );
}
