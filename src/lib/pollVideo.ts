/**
 * Rules for question videos. A question can carry one full-card video, or one video per option.
 * The photo fields (image_a_url / image_b_url) always stay still pictures, so every screen that
 * only knows photos keeps working; videos live in their own fields and play on Home only.
 */
export const MAX_VIDEO_BYTES = 5 * 1024 * 1024;
export const VIDEO_ACCEPT = '.mp4,video/mp4';
const VIDEO_URL = /\.(mp4|webm|mov|ogg)(\?|#|$)/i;

export const isVideoUrl = (url?: string | null): boolean => !!url && VIDEO_URL.test(url);
export const isVideoFile = (file: { name: string; type?: string }): boolean =>
  /\.(mp4|webm|mov|ogg|m4v)$/i.test(file.name) || (file.type || '').startsWith('video/');

/** Why a video file cannot be used, or null when it can: MP4 only (the iPhone app plays nothing else reliably), 5 MB at most. */
export function videoFileProblem(file: { name: string; type?: string; size: number }): string | null {
  if (!/\.mp4$/i.test(file.name) || (file.type && file.type !== 'video/mp4')) return 'Use an MP4 video. Other formats do not play in the iPhone app.';
  if (file.size > MAX_VIDEO_BYTES) return 'This video is too large. The limit is 5 MB.';
  return null;
}

export interface QuestionMediaFields {
  image_a_url?: string | null; image_b_url?: string | null;
  video_url?: string | null; video_poster_url?: string | null;
  video_a_url?: string | null; video_b_url?: string | null;
}
export type QuestionMediaKind = 'photo' | 'full-video' | 'option-video';
export interface QuestionMedia {
  kind: QuestionMediaKind;
  /** Full-card video and the still shown for it. */
  video: string; poster: string;
  videoA: string; videoB: string;
  /** Still pictures per option; empty when an older question stored a video in the photo field. */
  stillA: string; stillB: string;
}

/**
 * What a question shows. A full-card video wins over option videos. A video saved in a photo
 * field (how videos were stored before) still plays, with a plain background as its still.
 */
export function questionMedia(poll: QuestionMediaFields): QuestionMedia {
  const oldA = isVideoUrl(poll.image_a_url), oldB = isVideoUrl(poll.image_b_url);
  const stillA = oldA ? '' : poll.image_a_url || '', stillB = oldB ? '' : poll.image_b_url || '';
  const video = poll.video_url || '';
  const videoA = video ? '' : poll.video_a_url || (oldA ? poll.image_a_url! : '');
  const videoB = video ? '' : poll.video_b_url || (oldB ? poll.image_b_url! : '');
  const poster = isVideoUrl(poll.video_poster_url) ? '' : poll.video_poster_url || '';
  return { kind: video ? 'full-video' : videoA || videoB ? 'option-video' : 'photo', video, poster: poster || stillA || stillB, videoA, videoB, stillA, stillB };
}
