/**
 * Gets the next question video ready before its card reaches the screen, so it starts at once
 * instead of after a download. Only the file is fetched here; nothing is decoded until the card
 * is on screen, so the one-question-at-a-time playback rule (videoPlayback.ts) is untouched.
 * The original file is used as is: same picture, same sound.
 *
 * A fetched video is kept in memory for the few cards around the reader and in the device's
 * own store for later visits, because the video store tells phones not to keep files themselves.
 */
const STORE = 'versa-question-videos-v1';
const MAX_READY = 5;
const MAX_STORED = 12;
const MAX_LOADING = 2;
const MAX_BYTES = 6 * 1024 * 1024;

interface Entry { blobUrl?: string; controller?: AbortController; users: number; used: number; shown?: boolean }
const entries = new Map<string, Entry>();
let clock = 0;

/** No early downloads for people saving data or on a very slow connection: their videos load only when watched. */
export function canWarmVideos(): boolean {
  if (typeof fetch !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const connection = (typeof navigator !== 'undefined' ? (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection : undefined);
  return !(connection?.saveData || /2g/.test(connection?.effectiveType || ''));
}

async function openStore(): Promise<Cache | null> {
  try { return typeof caches === 'undefined' ? null : await caches.open(STORE); } catch { return null; }
}

async function prune(store: Cache) {
  const keys = await store.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_STORED)).map(key => store.delete(key)));
}

async function load(url: string, signal: AbortSignal): Promise<Blob> {
  const store = await openStore();
  const kept = store ? await store.match(url).catch(() => undefined) : undefined;
  if (kept) return asVideo(await kept.blob());
  const response = await fetch(url, { signal });
  if (response.status !== 200) throw new Error('video unavailable');
  const blob = asVideo(await response.blob());
  if (!blob.size || blob.size > MAX_BYTES) throw new Error('video unusable');
  if (store) void store.put(url, new Response(blob, { headers: { 'Content-Type': blob.type } })).then(() => prune(store)).catch(() => {});
  return blob;
}

const asVideo = (blob: Blob) => (blob.type.startsWith('video/') ? blob : new Blob([blob], { type: 'video/mp4' }));

/** Lets go of videos nobody is watching: first the ones already watched (oldest first), then the ones furthest ahead. */
function trim() {
  const idle = [...entries].filter(([, entry]) => entry.blobUrl && !entry.users)
    .sort((a, b) => (a[1].shown === b[1].shown ? (a[1].shown ? a[1].used - b[1].used : b[1].used - a[1].used) : a[1].shown ? -1 : 1));
  let ready = [...entries.values()].filter(entry => entry.blobUrl).length;
  for (const [url, entry] of idle) {
    if (ready <= MAX_READY) break;
    URL.revokeObjectURL(entry.blobUrl!);
    entries.delete(url);
    ready--;
  }
}

/** Start fetching a video that is about to come on screen. Safe to call repeatedly. */
export function warmVideo(url: string): void {
  if (!url || entries.has(url) || !canWarmVideos()) return;
  if ([...entries.values()].filter(entry => entry.controller).length >= MAX_LOADING) return;
  const controller = new AbortController();
  const entry: Entry = { controller, users: 0, used: ++clock };
  entries.set(url, entry);
  load(url, controller.signal).then(blob => {
    if (controller.signal.aborted || entries.get(url) !== entry) return;
    entry.controller = undefined;
    entry.blobUrl = URL.createObjectURL(blob);
    trim();
  }).catch(() => { if (entries.get(url) === entry) entries.delete(url); });
}

/**
 * The ready copy of a video for a card that has just come on screen, or null when it is not ready:
 * an unfinished fetch is stopped so the card can stream the file itself without downloading it twice.
 */
export function takeVideo(url: string): { src: string; release: () => void } | null {
  const entry = entries.get(url);
  if (!entry) return null;
  if (!entry.blobUrl) {
    entry.controller?.abort();
    entries.delete(url);
    return null;
  }
  entry.users++;
  entry.shown = true;
  entry.used = ++clock;
  let released = false;
  return { src: entry.blobUrl, release: () => { if (released) return; released = true; entry.users--; trim(); } };
}

/** Forget a ready copy that would not play, here and in the device's store, so the card streams the original. */
export function dropVideo(url: string): void {
  const entry = entries.get(url);
  if (entry) {
    entry.controller?.abort();
    if (entry.blobUrl) URL.revokeObjectURL(entry.blobUrl);
    entries.delete(url);
  }
  void openStore().then(store => store?.delete(url)).catch(() => {});
}

/** For tests. */
export function resetVideoPrefetch(): void {
  for (const entry of entries.values()) { entry.controller?.abort(); if (entry.blobUrl) URL.revokeObjectURL(entry.blobUrl); }
  entries.clear();
}
