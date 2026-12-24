// Remembers the screen a guest was on, so every way into Sign Up (Home, brand packs, shared links,
// Live Ask, Profile) brings the person back to where they started once they have an account.

const KEY = 'versa_return_spot';
const MAX_AGE_MS = 2 * 60 * 60 * 1000;
const NOT_A_SPOT = ['/auth', '/reset-password', '/onboarding'];

export function isReturnable(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  const pathname = path.split(/[?#]/)[0];
  return pathname !== '/' && !NOT_A_SPOT.some(p => pathname === p || pathname.startsWith(`${p}/`));
}

export function rememberReturnSpot(path: string, now = Date.now()) {
  if (!isReturnable(path)) return;
  try { localStorage.setItem(KEY, JSON.stringify({ path, at: now })); } catch { /* storage unavailable */ }
}

/** Where to send the person after signing in: the screen they left, or Home. */
export function returnPath(now = Date.now()): string {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved.path === 'string' && isReturnable(saved.path) && now - Number(saved.at) < MAX_AGE_MS) return saved.path;
  } catch { /* storage unavailable */ }
  return '/home';
}

export function clearReturnSpot() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
