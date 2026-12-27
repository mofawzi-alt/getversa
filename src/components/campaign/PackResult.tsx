import { useVisiblePickResult } from '@/hooks/useVisiblePickResult';
import { useOnScreen } from '@/hooks/useOnScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/hooks/useT';
import { STANDING_TEXT, pickCountLabel, earlyTallyText, type PickResult } from '@/lib/pickResult';

/**
 * A person's result inside a brand pack, by the same rules as the feed: raw counts under ten
 * genuine votes, percentage bars from ten, then the majority/minority/tie/first line.
 */
export default function PackResult({ result, optionA, optionB, choice, testId = 'pack-result', pollId }: {
  result: PickResult | null; optionA: string; optionB: string; choice: 'A' | 'B'; testId?: string; pollId?: string;
}) {
  const { t, lang } = useT();
  const { user } = useAuth();
  const { ref: resultRef, visible: onScreen } = useOnScreen<HTMLElement>();
  const live = useVisiblePickResult(pollId, (result?.votesA ?? 0) - (result?.uncountedPick && choice === 'A' ? 1 : 0), (result?.votesB ?? 0) - (result?.uncountedPick && choice === 'B' ? 1 : 0), choice, !user, onScreen);
  if (pollId && live) result = live;
  if (!result) return <p ref={resultRef} data-testid={testId} className="text-sm font-semibold text-muted-foreground">{t('Your vote is recorded')}</p>;
  const number = (n: number) => (lang === 'ar' ? n.toLocaleString('ar-EG') : String(n));
  const rows = [
    { side: 'A' as const, label: optionA, votes: result.votesA, percent: result.percentA },
    { side: 'B' as const, label: optionB, votes: result.votesB, percent: result.percentB },
  ];
  return (
    <div ref={resultRef} data-testid={testId} data-mode={result.mode} className="space-y-2">
      {rows.map(row => {
        const mine = row.side === choice;
        return (
          <div key={row.side} data-testid={`${testId}-${row.side}`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={`min-w-0 truncate ${mine ? 'font-bold text-foreground' : 'text-muted-foreground'}`}>{row.label}</span>
              <span className={`flex-none tabular-nums ${mine ? 'font-bold text-primary' : 'font-semibold text-muted-foreground'}`}>
                {result.mode === 'full' ? `${number(row.percent)}%` : number(row.votes)}
              </span>
            </div>
            {result.mode === 'full' && (
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={`h-full rounded-full ${mine ? 'bg-primary' : 'bg-foreground/30'}`} style={{ width: `${row.percent}%` }} />
              </div>
            )}
          </div>
        );
      })}
      <p data-testid={`${testId}-count`} className="text-xs text-muted-foreground">{result.mode === 'early' ? earlyTallyText(result, optionA, optionB, t, lang) : pickCountLabel(result, lang)}</p>
      {result.mode === 'full' && <p data-testid={`${testId}-standing`} data-standing={result.standing} className="text-sm font-bold text-primary">{t(STANDING_TEXT[result.standing])}</p>}
    </div>
  );
}
