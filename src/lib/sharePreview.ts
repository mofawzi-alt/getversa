/** Question-specific link preview (title, description, image) for a shared question page. Pure; no data access. */
export const SITE_ORIGIN = 'https://getversa.app';

export interface SharePreviewQuestion {
  id: string; question: string; option_a: string; option_b: string;
  image_a_url?: string | null; image_b_url?: string | null;
  /** Still frame of a video question; a preview never points at the video itself. */
  video_poster_url?: string | null;
  is_active?: boolean | null; starts_at?: string | null;
}
export interface SharePreview { title: string; description: string; url: string; image: string | null }

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/**
 * A 1200x630 rendition of the question's own photo, the size link previews expect.
 * Stored photos are resized by the storage service; other absolute images are used as they are.
 */
export function sharePreviewImage(url: string | null | undefined): string | null {
  if (!url || !url.trim() || /\.(mp4|webm|mov)(\?|$)/i.test(url)) return null;
  let parsed: URL;
  try { parsed = new URL(url, SITE_ORIGIN); } catch { return null; }
  if (parsed.protocol !== 'https:') return null;
  const marker = '/storage/v1/object/public/';
  if (parsed.pathname.includes(marker)) {
    parsed.pathname = parsed.pathname.replace(marker, '/storage/v1/render/image/public/');
    parsed.search = '?width=1200&height=630&resize=cover&quality=75';
  }
  return parsed.toString();
}

/**
 * The preview for one question, or null when the question must not be described in a preview
 * (missing, unpublished or not released yet): the page then keeps the general VERSA preview.
 * Results are never part of a preview, so the vote-to-reveal rule is unaffected.
 */
export function buildSharePreview(poll: SharePreviewQuestion | null | undefined, collectionName: string | null | undefined, nowMs: number): SharePreview | null {
  if (!poll || poll.is_active === false) return null;
  if (poll.starts_at && new Date(poll.starts_at).getTime() > nowMs) return null;
  const question = poll.question?.trim();
  if (!question) return null;
  const choice = `${poll.option_a} or ${poll.option_b}?`;
  const collection = collectionName?.trim();
  return {
    title: clip(`${question} | VERSA`, 90),
    description: clip(collection ? `${collection} ${choice} Vote and see what people chose.` : `${choice} Vote and see what people chose on VERSA.`, 200),
    url: `${SITE_ORIGIN}/poll/${poll.id}`,
    image: sharePreviewImage(poll.video_poster_url) ?? sharePreviewImage(poll.image_a_url) ?? sharePreviewImage(poll.image_b_url),
  };
}

/**
 * Origin to put in a link people share. Inside the iPhone app the page's own origin is an
 * internal address nobody else can open, so shared links always use the public site there.
 */
export function shareOrigin(origin: string = typeof window !== 'undefined' ? window.location.origin : SITE_ORIGIN): string {
  return /^https:\/\//i.test(origin) || /^http:\/\/localhost(:\d+)?$/i.test(origin) && !isCapacitorOrigin() ? origin : SITE_ORIGIN;
}
const isCapacitorOrigin = () => { try { return (window as any).Capacitor?.isNativePlatform?.() === true; } catch { return false; } };
