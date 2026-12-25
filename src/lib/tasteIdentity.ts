import { LEANINGS, LEANING_AR, NEUTRAL_NAME, PAIR_NAMES, SINGLE_NAMES, type IdentityName, type Leaning } from './tasteIdentityNames';

/** A member has a full identity from this many choices; below it the same identity is an "early read". */
export const FULL_IDENTITY_CHOICES = 20;

/** What the server returns for a member. The key ("Local+Budget", "Premium", "None") is decided on the server only. */
export type TasteIdentity = {
  choices: number;
  key: string;
  female: boolean;
  dimensions?: { name: string; score: number; votes: number }[];
  vs_egypt?: { leaning: string; percent: number }[];
  rarity_percent?: number | null;
  shift?: string | null;
};

const LEANING_EMOJI: Record<Leaning, string> = {
  Tradition: '🏛️', Innovation: '🚀', Practicality: '🔧', Experience: '🧭', Local: '🏠',
  Global: '🌍', Budget: '💰', Premium: '💎', Health: '🥗', Indulgence: '🍫',
};

export function identityLeanings(key: string | null | undefined): Leaning[] {
  return (key ?? '').split('+').filter((part): part is Leaning => (LEANINGS as readonly string[]).includes(part));
}

function nameEntry(key: string | null | undefined): IdentityName {
  const leanings = identityLeanings(key);
  if (leanings.length >= 2) return PAIR_NAMES[`${leanings[0]}+${leanings[1]}`] ?? SINGLE_NAMES[leanings[0]];
  if (leanings.length === 1) return SINGLE_NAMES[leanings[0]];
  return NEUTRAL_NAME;
}

/** The one identity name shown everywhere. Arabic uses the feminine form only for members whose profile says female. */
export function identityName(key: string | null | undefined, lang: string, female = false): string {
  const entry = nameEntry(key);
  if (lang !== 'ar') return entry.en;
  return female ? entry.arF : entry.ar;
}

export function identityEmoji(key: string | null | undefined): string {
  const first = identityLeanings(key)[0];
  return first ? LEANING_EMOJI[first] : '⚖️';
}

export function leaningLabel(leaning: string, lang: string): string {
  return lang === 'ar' ? LEANING_AR[leaning as Leaning] ?? leaning : leaning;
}

export function isEarlyRead(choices: number | null | undefined): boolean {
  return (choices ?? 0) < FULL_IDENTITY_CHOICES;
}

/** Friends: which leanings two identities share, and on which they sit on opposite sides. */
export function identityMatch(a: string | null | undefined, b: string | null | undefined): { shared: Leaning[]; opposite: [Leaning, Leaning][] } {
  const mine = identityLeanings(a);
  const theirs = identityLeanings(b);
  const shared = mine.filter(leaning => theirs.includes(leaning));
  const opposite: [Leaning, Leaning][] = [];
  for (const leaning of mine) {
    const at = LEANINGS.indexOf(leaning);
    const other = LEANINGS[at % 2 === 0 ? at + 1 : at - 1];
    if (theirs.includes(other)) opposite.push([leaning, other]);
  }
  return { shared, opposite };
}
