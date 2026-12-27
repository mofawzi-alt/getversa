import { Repeat2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { usePollRepost } from '@/hooks/usePollRepost';
import { useT } from '@/hooks/useT';

/** Repost beside Like and Share on a question card: one tap reposts, one tap undoes; the genuine count is hidden at zero. */
export default function RepostButton({ pollId, t: givenT, lang: givenLang }: { pollId: string; t?: (key: string) => string; lang?: string }) {
  const app = useT();
  const t = givenT ?? app.t;
  const language = givenLang ?? app.lang;
  const navigate = useNavigate();
  const { count, reposted, repostable, signedIn, toggle } = usePollRepost(pollId, () => toast.error(t('Could not save your repost. Try again.')));
  if (!repostable) return null;
  const label = reposted ? t('Undo repost') : t('Repost');
  return (
    <button
      type="button"
      data-testid="repost-button"
      aria-pressed={reposted}
      aria-label={label}
      title={label}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation();
        if (!signedIn) { navigate('/auth?mode=signup'); return; }
        // Said once, at the moment of reposting: the name is shown, the pick never is.
        if (!reposted) toast(t('Reposted. People see your name, never your pick.'), { duration: 2500 });
        toggle();
      }}
      className="v2-repost-toggle flex h-9 min-w-9 flex-none items-center justify-center gap-1 rounded-full px-1 text-[var(--v2-ink)]"
    >
      <Repeat2 className={`h-[20px] w-[20px] ${reposted ? 'text-[var(--v2-accent)]' : ''}`} strokeWidth={reposted ? 2.6 : 2} />
      {count > 0 && <span data-testid="repost-count" className={`text-[12px] font-medium tabular-nums ${reposted ? 'text-[var(--v2-accent)]' : 'text-[var(--v2-muted)]'}`}>{new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-US', { notation: count > 9999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(count)}</span>}
    </button>
  );
}
