import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { usePollLike } from '@/hooks/usePollLike';
import { useT } from '@/hooks/useT';

const STYLES = {
  /** Home question card footer: sits beside Share at the same size and weight. */
  card: { button: 'v2-like-toggle flex h-9 min-w-9 flex-none items-center justify-center gap-1 rounded-full px-1 text-[var(--v2-ink)]', icon: 'h-[19px] w-[19px]', count: 'text-[12px] font-medium tabular-nums text-[var(--v2-muted)]' },
  /** Browse card: takes the place of the former flame button. */
  browse: { button: 'min-w-9 h-9 px-1.5 rounded-full backdrop-blur-sm border border-border/50 bg-background/80 text-foreground flex items-center justify-center gap-1 transition-colors', icon: 'h-3.5 w-3.5', count: 'text-[10px] font-bold tabular-nums text-muted-foreground' },
};

/** Outline heart, filled VERSA red when liked; the genuine count is hidden at zero. */
export default function LikeButton({ pollId, variant = 'card', t: givenT, lang: givenLang }: { pollId: string; variant?: keyof typeof STYLES; t?: (key: string) => string; lang?: string }) {
  const app = useT();
  const t = givenT ?? app.t;
  const language = givenLang ?? app.lang;
  const navigate = useNavigate();
  const { count, liked, likeable, signedIn, toggle } = usePollLike(pollId, () => toast.error(t('Could not save your like. Try again.')));
  if (!likeable) return null;
  const style = STYLES[variant];
  return (
    <button
      type="button"
      data-testid="like-button"
      aria-pressed={liked}
      aria-label={liked ? t('Unlike') : t('Like')}
      title={liked ? t('Unlike') : t('Like')}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation();
        if (!signedIn) { navigate('/auth?mode=signup'); return; }
        toggle();
      }}
      className={style.button}
    >
      <Heart className={`${style.icon} ${liked ? 'fill-[#E8392A] text-[#E8392A]' : ''}`} />
      {count > 0 && <span data-testid="like-count" className={style.count}>{new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-US', { notation: count > 9999 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(count)}</span>}
    </button>
  );
}
