import { ArrowUpRight, Sparkles } from 'lucide-react';
import type { PreviewT } from './PreviewCard';
import { type PreviewLanguage, type PreviewPoll } from './previewData';
import Button from './PreviewButton';

interface Item { id: string; kicker: string; stat: string; line: string; poll: PreviewPoll; evidenceState: 'insufficient' }

/** Unsupported temporal, subgroup and city findings never borrow prototype statistics. */
export function buildEditorialItems(lang: PreviewLanguage, t: PreviewT, includePersonal: boolean, polls: PreviewPoll[] = []): Item[] {
  // Current source contract supplies counts only, not verified editorial findings.
  // Do not infer shifts, demographics or city claims from aggregate vote counts.
  return [];
}

export default function EditorialStrip({ lang, t, includePersonal, polls, onOpen }: { lang: PreviewLanguage; t: PreviewT; includePersonal: boolean; polls: PreviewPoll[]; onOpen: (poll: PreviewPoll) => void }) {
  const items = buildEditorialItems(lang, t, includePersonal, polls);
  return (
    <section aria-label={t('Versa Intelligence')} className="-mx-3 min-w-0">
      <div className="flex items-center gap-1.5 px-3.5"><Sparkles className="h-4 w-4 text-[var(--v2-accent)]" /><h2 className="m-0 font-display text-[17px] font-bold tracking-[-.03em]">{t('Versa Intelligence')}</h2></div>
      {items.length === 0 ? <p className="mb-0 mt-2 px-3.5 text-[11px] leading-relaxed text-[var(--v2-muted)]">{t('Reliable findings will appear as more evidence becomes available.')}</p> : <div className="v2-no-scrollbar mt-2 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1">
        {items.map((item) => (
          <Button key={item.id} type="button" onClick={() => onOpen(item.poll)} className="flex w-[218px] flex-none snap-start flex-col rounded-[12px] bg-[var(--v2-ink)] p-3.5 text-start text-[var(--v2-on-accent)]">
            <span className="flex items-center justify-between text-[9px] font-extrabold uppercase tracking-wider opacity-70">{item.kicker}<ArrowUpRight className="v2-rtl-flip h-3.5 w-3.5" /></span>
            <span className="mt-2 font-display text-[28px] font-bold leading-none tabular-nums" dir="ltr">{item.stat}</span>
            <span className="mt-1.5 text-[12px] font-semibold leading-snug">{item.line}</span>
            <span className="mt-auto line-clamp-1 pt-2 text-[10px] opacity-60">{t('From')}: {item.poll.question[lang]}</span>
            {item.poll.evidenceKind === 'example' && <span className="pt-1 text-[9px] opacity-70">{t('Example data')}</span>}
          </Button>
        ))}
      </div>}
    </section>
  );
}
