import { Sparkles } from 'lucide-react';
import { useT } from '@/hooks/useT';
import { useMemberTasteIdentity, useMyTasteIdentity } from '@/hooks/useTasteIdentity';
import { identityEmoji, identityMatch, identityName, leaningLabel } from '@/lib/tasteIdentity';

/** "You vs friends": both members' identity names and the leanings they share or differ on. */
export default function IdentityMatchCard({ targetUserId, targetUsername }: { targetUserId: string; targetUsername?: string }) {
  const { t, lang } = useT();
  const { data: mine } = useMyTasteIdentity();
  const { data: theirs } = useMemberTasteIdentity(targetUserId);
  if (!mine || !theirs) return null;
  const { shared, opposite } = identityMatch(mine.key, theirs.key);

  return (
    <div className="glass rounded-2xl p-5 space-y-4 border border-primary/20" data-testid="identity-match-card">
      <div className="flex items-center justify-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t('Identity match')}</span>
      </div>
      <div className="flex items-start justify-center gap-4">
        <div className="text-center flex-1 min-w-0">
          <div className="text-2xl">{identityEmoji(mine.key)}</div>
          <p className="text-xs font-bold text-foreground mt-1">{identityName(mine.key, lang, mine.female)}</p>
          <p className="text-[10px] text-muted-foreground">{t('You')}</p>
        </div>
        <div className="text-center flex-1 min-w-0">
          <div className="text-2xl">{identityEmoji(theirs.key)}</div>
          <p className="text-xs font-bold text-foreground mt-1">{identityName(theirs.key, lang, theirs.female)}</p>
          <p className="text-[10px] text-muted-foreground">@{targetUsername || t('them')}</p>
        </div>
      </div>
      {shared.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t('What you share')}</p>
          {shared.map(leaning => (
            <p key={leaning} className="text-xs text-foreground/70"><span className="text-green-500">✓</span> {leaningLabel(leaning, lang)}</p>
          ))}
        </div>
      )}
      {opposite.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t('Where you differ')}</p>
          {opposite.map(([a, b]) => (
            <p key={a} className="text-xs text-foreground/70"><span className="text-primary">↔</span> {t('{a} vs {b}', { a: leaningLabel(a, lang), b: leaningLabel(b, lang) })}</p>
          ))}
        </div>
      )}
      {shared.length === 0 && opposite.length === 0 && (
        <p className="text-xs text-center text-muted-foreground">{t('No shared leaning yet')}</p>
      )}
    </div>
  );
}
