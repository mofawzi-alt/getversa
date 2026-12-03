import { ArrowUpRight, Sparkles } from 'lucide-react';
import type { PreviewT } from './PreviewCard';
import { AGE_BANDS, previewPolls, type PreviewLanguage, type PreviewPoll } from './previewData';

interface Item { id: string; kicker: string; stat: string; line: string; poll: PreviewPoll }

const byId = (id: string) => previewPolls.find((poll) => poll.id === id)!;

/**
 * Editorial presentations of existing collective-intelligence data. Every number is read
 * straight from the poll it cites, so a headline can never claim more than the votes show.
 */
export function buildEditorialItems(lang: PreviewLanguage, t: PreviewT, includePersonal: boolean): Item[] {
  const L = (v: { en: string; ar: string }) => v[lang];
  const items: Item[] = [];

  const shift = byId('million-gold-property');
  if (shift.lastWeekA !== undefined) items.push({ id: 'shift', poll: shift, kicker: t('Opinion Shift'),
    stat: `${shift.lastWeekA}% → ${shift.percentA}%`,
    line: t('{option} gained {n} points since last week', { option: L(shift.optionA), n: shift.percentA - shift.lastWeekA }) });

  const unexpected = byId('relationship-space');
  if (unexpected.breakdown) items.push({ id: 'unexpected', poll: unexpected, kicker: t('Unexpected Finding'),
    stat: `${unexpected.breakdown[2]}% vs ${unexpected.breakdown[0]}%`,
    line: t('{older} are more likely than {younger} to choose “{option}”', { older: L(AGE_BANDS[2]), younger: L(AGE_BANDS[0]), option: L(unexpected.optionA) }) });

  const divided = byId('cinema-streaming');
  items.push({ id: 'divided', poll: divided, kicker: t('Egypt Divided'),
    stat: `${divided.percentA} / ${100 - divided.percentA}`,
    line: t('{a} vs {b} — almost an even split', { a: L(divided.optionA), b: L(divided.optionB) }) });

  const city = byId('cairo-food-intelligence');
  items.push({ id: 'city', poll: city, kicker: t('Your City Thinks'),
    stat: `${city.percentA}%`,
    line: t('of Cairo voters chose “{option}”', { option: L(city.optionA) }) });

  const personal = byId('million-gold-property');
  if (includePersonal && personal.breakdown) items.push({ id: 'people', poll: personal, kicker: t('People Like You'),
    stat: `${personal.breakdown[0]}%`,
    line: t('of {band} voters chose {option} (simulated: you are {band})', { band: L(AGE_BANDS[0]), option: L(personal.optionA) }) });

  return items;
}

export default function EditorialStrip({ lang, t, includePersonal, onOpen }: { lang: PreviewLanguage; t: PreviewT; includePersonal: boolean; onOpen: (poll: PreviewPoll) => void }) {
  const items = buildEditorialItems(lang, t, includePersonal);
  return (
    <section aria-label={t('Versa Intelligence')} className="-mx-3 min-w-0">
      <div className="flex items-center gap-1.5 px-3.5"><Sparkles className="h-4 w-4 text-[var(--v2-accent)]" /><h2 className="m-0 font-display text-[17px] font-bold tracking-[-.03em]">{t('Versa Intelligence')}</h2></div>
      <div className="v2-no-scrollbar mt-2 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1">
        {items.map((item) => (
          <button key={item.id} type="button" onClick={() => onOpen(item.poll)} className="flex w-[218px] flex-none snap-start flex-col rounded-[20px] bg-[var(--v2-ink)] p-3.5 text-start text-[var(--v2-on-accent)]">
            <span className="flex items-center justify-between text-[9px] font-extrabold uppercase tracking-wider opacity-70">{item.kicker}<ArrowUpRight className="v2-rtl-flip h-3.5 w-3.5" /></span>
            <span className="mt-2 font-display text-[28px] font-bold leading-none tabular-nums" dir="ltr">{item.stat}</span>
            <span className="mt-1.5 text-[12px] font-semibold leading-snug">{item.line}</span>
            <span className="mt-auto line-clamp-1 pt-2 text-[10px] opacity-60">{t('From')}: {item.poll.question[lang]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
