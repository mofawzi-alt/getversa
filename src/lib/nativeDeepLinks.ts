/**
 * Maps a https://getversa.app link opened on the phone to the in-app screen it names.
 * Only shared-question and collection links are routed; anything else (sign-in callbacks,
 * other hosts, unknown paths) returns null and is left to its existing handler.
 */
const HOSTS = new Set(['getversa.app', 'www.getversa.app']);
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ROUTES = [new RegExp(`^/poll/${UUID}$`, 'i'), new RegExp(`^/campaign/${UUID}$`, 'i')];
const KEEP_PARAMS = ['c', 'by'];

export function deepLinkPath(url: string | null | undefined): string | null {
  if (!url) return null;
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== 'https:' || !HOSTS.has(parsed.hostname.toLowerCase())) return null;
  if (parsed.searchParams.has('native_oauth')) return null;
  const path = parsed.pathname.replace(/\/+$/, '');
  if (!ROUTES.some(route => route.test(path))) return null;
  const params = new URLSearchParams();
  for (const key of KEEP_PARAMS) { const value = parsed.searchParams.get(key); if (value) params.set(key, value); }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
