import { Sparkles, TrendingUp, Users, Gem } from 'lucide-react';
import { useT } from '@/hooks/useT';
import { useMyTasteIdentity } from '@/hooks/useTasteIdentity';
import { FULL_IDENTITY_CHOICES, identityEmoji, identityLeanings, identityName, isEarlyRead, leaningLabel, type TasteIdentity } from '@/lib/tasteIdentity';

/** One sentence naming the member's leanings, shared by the profile, the share card and the reveal. */
export function leaningLine(identity: Pick<TasteIdentity, 'key'> | null | undefined, lang: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const leanings = identityLeanings(identity?.key).map(leaning => leaningLabel(leaning, lang));
  if (leanings.length >= 2) return t('You lean {a} and {b}', { a: leanings[0], b: leanings[1] });
  if (leanings.length === 1) return t('You lean {a}', { a: leanings[0] });
  return t('No clear leaning yet — you balance both sides.');
}

/** The member's own identity: an early read under 20 choices, the full identity from 20. */
export default function TasteIdentityCard({ detailsOnly = false }: { detailsOnly?: boolean }) {
  const { t, lang } = useT();
  const { data: identity, isLoading } = useMyTasteIdentity();
  if (isLoading || !identity) return null;

  const early = isEarlyRead(identity.choices);
  const name = identityName(identity.key, lang, identity.female);
  const facts: { icon: JSX.Element; text: string; id: string }[] = [];
  for (const row of identity.vs_egypt ?? []) {
    facts.push({ id: `egypt-${row.leaning}`, icon: <Users className="h-3.5 w-3.5" />, text: t('More {leaning} than {pct}% of Egypt', { leaning: leaningLabel(row.leaning, lang), pct: row.percent }) });
  }
  if (!early && identity.rarity_percent != null) {
    facts.push({ id: 'rarity', icon: <Gem className="h-3.5 w-3.5" />, text: t('Only {pct}% of members are {name}', { pct: identity.rarity_percent, name }) });
  }
  if (identity.shift) {
    facts.push({ id: 'shift', icon: <TrendingUp className="h-3.5 w-3.5" />, text: t('You moved toward {leaning} this month', { leaning: leaningLabel(identity.shift, lang) }) });
  }

  // Where the page already shows the name (taste profile header), only the extra facts are added.
  if (detailsOnly && !early && facts.length === 0) return null;

  return (
    <div className="glass rounded-2xl p-5 text-center" data-testid="taste-identity-card">
      {!detailsOnly && (
        <>
          <div className="flex items-center justify-center gap-2 mb-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              {early ? t('So far you look like…') : t('Your taste identity')}
            </span>
          </div>
          <div className="text-4xl mb-1">{identityEmoji(identity.key)}</div>
          <h3 className="text-2xl font-display font-bold text-foreground" data-testid="taste-identity-name">{name}</h3>
          <p className="text-sm text-muted-foreground mt-1">{leaningLine(identity, lang, t)}</p>
        </>
      )}

      {early && (
        <div className={`${detailsOnly ? "" : "mt-4 "}max-w-[240px] mx-auto`}>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, (identity.choices / FULL_IDENTITY_CHOICES) * 100)}%` }} />
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            {t('{n} of 20 choices — your identity sharpens as you choose more', { n: identity.choices })}
          </p>
        </div>
      )}

      {facts.length > 0 && (
        <ul className={`${detailsOnly && !early ? "" : "mt-4 "}space-y-2 text-start max-w-[300px] mx-auto`}>
          {facts.map(fact => (
            <li key={fact.id} className="flex items-center gap-2 text-xs font-medium text-foreground/80" data-testid={`taste-identity-${fact.id}`}>
              <span className="text-primary shrink-0">{fact.icon}</span>
              <span>{fact.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
