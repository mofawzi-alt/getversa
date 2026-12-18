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
