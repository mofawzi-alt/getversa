/** Audience matching for a question's optional gender and age targeting. Pure; no data access. */
const isAll = (value: string) => value.trim().toLowerCase() === 'all';
const tokens = (value: string) => value.split(',').map(v => v.trim()).filter(Boolean);

/** "18-45" -> [18,45]; "45+" -> [45,∞]; "Under 18" -> [0,17]; anything else -> null. */
export function parseAgeRange(value: string): [number, number] | null {
  const text = value.trim().toLowerCase();
  let m = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(text);
  if (m) return Number(m[1]) <= Number(m[2]) ? [Number(m[1]), Number(m[2])] : null;
  m = /^(\d{1,3})\s*\+$/.exec(text);
  if (m) return [Number(m[1]), Infinity];
  m = /^under\s*(\d{1,3})$/.exec(text);
  if (m) return [0, Number(m[1]) - 1];
  return null;
}

/** Empty or "all" (any letter case) targets everyone; otherwise the member's gender must be listed. */
export function matchesGenderTarget(target: string | null | undefined, gender: string | null | undefined): boolean {
  if (!target || !target.trim() || tokens(target).some(isAll)) return true;
  if (!gender) return false;
  return tokens(target).some(v => v.toLowerCase() === gender.trim().toLowerCase());
}

/**
 * Empty or "all" targets everyone; otherwise the member's age bracket must be listed or
 * overlap a targeted range (a "16-30" question reaches an "18-24" member, not a "45-54" one).
 */
export function matchesAgeTarget(target: string | null | undefined, ageRange: string | null | undefined): boolean {
  if (!target || !target.trim() || tokens(target).some(isAll)) return true;
  if (!ageRange) return false;
  const mine = parseAgeRange(ageRange);
  return tokens(target).some(v => {
    if (v.toLowerCase() === ageRange.trim().toLowerCase()) return true;
    const range = parseAgeRange(v);
    return !!range && !!mine && range[0] <= mine[1] && mine[0] <= range[1];
  });
}

export interface AudienceQuestion {
  id: string; image_a_url?: string | null; image_b_url?: string | null; tags?: string[] | null;
  target_country?: string | null; target_countries?: string[] | null; target_gender?: string | null; target_age_range?: string | null;
  is_active?: boolean | null; starts_at?: string | null; ends_at?: string | null;
}
export interface AudienceViewer { signedIn: boolean; market: string; gender?: string | null; ageRange?: string | null }

/**
 * Whether a published question is shown to this person: the one eligibility rule shared by
 * Home, the collection page and the collection banner count. `toMarket` normalises a country.
 */
export function questionEligibleFor(poll: AudienceQuestion, viewer: AudienceViewer, toMarket: (country?: string | null) => string): boolean {
  if (!poll.image_a_url || !poll.image_b_url) return false;
  if (poll.tags?.includes('home-v2-example')) return false;
  const countries = poll.target_countries?.length ? poll.target_countries : poll.target_country && poll.target_country !== 'All' ? [poll.target_country] : [];
  if (viewer.signedIn && countries.length && !countries.some(c => toMarket(c) === viewer.market)) return false;
  if (!matchesGenderTarget(poll.target_gender, viewer.gender)) return false;
  if (!matchesAgeTarget(poll.target_age_range, viewer.ageRange)) return false;
  return true;
}

const isVideo = (url?: string | null) => !!url && /\.(mp4|webm|mov)(\?|$)/i.test(url);
/** Published, released and not expired right now — the same conditions the collection feed applies. */
export function questionOpenNow(poll: AudienceQuestion, nowMs: number): boolean {
  if (poll.is_active === false) return false;
  if (poll.starts_at && new Date(poll.starts_at).getTime() > nowMs) return false;
  if (poll.ends_at && new Date(poll.ends_at).getTime() <= nowMs) return false;
  return !isVideo(poll.image_a_url) && !isVideo(poll.image_b_url);
}

/** Collection questions this person can see right now and has not answered yet. */
export function unansweredEligibleIds(polls: AudienceQuestion[], viewer: AudienceViewer, answered: Iterable<string>, nowMs: number, toMarket: (country?: string | null) => string): string[] {
  const done = new Set(answered);
  return [...new Set(polls.filter(p => questionOpenNow(p, nowMs) && questionEligibleFor(p, viewer, toMarket)).map(p => p.id))].filter(id => !done.has(id));
}
