import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { PreviewT } from './PreviewCard';
import { type PreviewLanguage, type PreviewPoll } from './previewData';
import Button from './PreviewButton';
import { useBreakdownFindings, type BreakdownFinding } from '@/hooks/useBreakdownFindings';

const MIN_EVIDENCE = 10;
const KICKER: Record<BreakdownFinding['finding_type'], string> = { gender_split: 'Gender split', age_gap: 'Age gap', city_war: 'City divide', dominant_demo: 'Strong consensus' };

/** Only admin-approved Breakdown findings (existing scanner) with enough genuine votes are shown. */
export function qualifyingFindings(rows: BreakdownFinding[] = []) {
  return rows.filter(f => Number(f.total_votes) >= MIN_EVIDENCE && (f.detail?.segment?.total === undefined || Number(f.detail.segment.total) >= MIN_EVIDENCE));
}

export default function EditorialStrip({ lang, t, polls, onOpen }: { lang: PreviewLanguage; t: PreviewT; includePersonal: boolean; polls: PreviewPoll[]; onOpen: (poll: PreviewPoll) => void }) {
  const navigate = useNavigate();
  const { data } = useBreakdownFindings();
  const items = qualifyingFindings(data);
  if (items.length === 0) return null;
  return (
    <section aria-label={t('Versa Intelligence')} className="-mx-3 min-w-0">
      <div className="flex items-center gap-1.5 px-3.5"><Sparkles className="h-4 w-4 text-[var(--v2-accent)]" /><h2 className="m-0 font-display text-[17px] font-bold tracking-[-.03em]">{t('Versa Intelligence')}</h2></div>
      <div className="v2-no-scrollbar mt-2 flex snap-x gap-2.5 overflow-x-auto px-3 pb-1">
        {items.map((f) => {
          const poll = polls.find(p => p.id === f.poll_id);
          const pct = f.detail?.segment?.winner_pct;
          return (
            <Button key={f.id} type="button" onClick={() => poll ? onOpen(poll) : navigate(`/poll/${f.poll_id}`)} className="flex w-[218px] flex-none snap-start flex-col rounded-[12px] bg-[var(--v2-ink)] p-3.5 text-start text-[var(--v2-on-accent)]">
              <span className="flex items-center justify-between text-[9px] font-extrabold uppercase tracking-wider opacity-70">{t(KICKER[f.finding_type])}<ArrowUpRight className="v2-rtl-flip h-3.5 w-3.5" /></span>
              {typeof pct === 'number' && <span className="mt-2 font-display text-[28px] font-bold leading-none tabular-nums" dir="ltr">{pct}%</span>}
              <span className="mt-1.5 text-[12px] font-semibold leading-snug">{f.headline}</span>
              <span className="mt-auto line-clamp-1 pt-2 text-[10px] opacity-60">{t('From')}: {poll ? poll.question[lang] : f.detail?.poll?.question}</span>
            </Button>
          );
        })}
      </div>
    </section>
  );
}
