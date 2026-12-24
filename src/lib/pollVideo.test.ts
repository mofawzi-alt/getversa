import { describe, expect, it, vi } from 'vitest';
import { MAX_VIDEO_BYTES, isVideoUrl, questionMedia, videoFileProblem } from './pollVideo';
import { enterScreen } from './videoPlayback';
import { buildSharePreview } from './sharePreview';
import { questionOpenNow } from './audienceMatch';

describe('question video upload rule', () => {
  it('allows an MP4 of exactly 5 MB and refuses anything larger', () => {
    expect(MAX_VIDEO_BYTES).toBe(5 * 1024 * 1024);
    expect(videoFileProblem({ name: 'clip.mp4', type: 'video/mp4', size: 5 * 1024 * 1024 })).toBeNull();
    expect(videoFileProblem({ name: 'clip.mp4', type: 'video/mp4', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
    expect(videoFileProblem({ name: 'clip.mp4', type: 'video/mp4', size: 50 * 1024 * 1024 })).toMatch(/5 MB/);
  });
  it('accepts MP4 only, because other formats do not play in the iPhone app', () => {
    for (const [name, type] of [['clip.webm', 'video/webm'], ['clip.mov', 'video/quicktime'], ['clip.ogg', 'video/ogg'], ['clip.mp4', 'video/webm']])
      expect(videoFileProblem({ name, type, size: 1000 })).toMatch(/MP4/);
  });
});

describe('what a question shows', () => {
  const photos = { image_a_url: 'https://x/a.jpg', image_b_url: 'https://x/b.jpg' };
  it('is a photo question without videos', () => {
    expect(questionMedia(photos)).toMatchObject({ kind: 'photo', video: '', videoA: '', videoB: '', stillA: 'https://x/a.jpg', stillB: 'https://x/b.jpg' });
  });
  it('plays one full-card video with its own still, and ignores option videos beside it', () => {
    const media = questionMedia({ ...photos, video_url: 'https://x/full.mp4', video_poster_url: 'https://x/still.jpg', video_a_url: 'https://x/a.mp4' });
    expect(media).toMatchObject({ kind: 'full-video', video: 'https://x/full.mp4', poster: 'https://x/still.jpg', videoA: '', videoB: '' });
  });
  it('falls back to an option photo as the still when the full-card video has none', () => {
    expect(questionMedia({ ...photos, video_url: 'https://x/full.mp4' }).poster).toBe('https://x/a.jpg');
  });
  it('plays one video per option over that option\'s still photo', () => {
    expect(questionMedia({ ...photos, video_a_url: 'https://x/a.mp4' })).toMatchObject({ kind: 'option-video', videoA: 'https://x/a.mp4', videoB: '', stillA: 'https://x/a.jpg' });
  });
  it('still plays a video stored the old way in a photo field, never using it as a picture', () => {
    expect(questionMedia({ image_a_url: 'https://x/old.mp4', image_b_url: 'https://x/b.jpg' })).toMatchObject({ kind: 'option-video', videoA: 'https://x/old.mp4', stillA: '', stillB: 'https://x/b.jpg' });
    expect(isVideoUrl('https://x/old.mp4?v=2')).toBe(true);
    expect(isVideoUrl('https://x/photo.jpg')).toBe(false);
  });
});

describe('video questions on Home and in share previews', () => {
  it('no longer hides a question because it has a video', () => {
    expect(questionOpenNow({ id: '1', image_a_url: 'https://x/old.mp4', image_b_url: 'https://x/b.jpg' } as any, Date.now())).toBe(true);
  });
  it('uses the still frame, never the video, as the share preview picture', () => {
    const base = { id: 'q', question: 'Tea or coffee?', option_a: 'Tea', option_b: 'Coffee' };
    expect(buildSharePreview({ ...base, image_a_url: 'https://x/a.jpg', image_b_url: 'https://x/b.jpg', video_poster_url: 'https://x/still.jpg' }, null, Date.now())?.image).toBe('https://x/still.jpg');
    expect(buildSharePreview({ ...base, image_a_url: 'https://x/old.mp4', image_b_url: 'https://x/b.jpg' }, null, Date.now())?.image).toBe('https://x/b.jpg');
  });
});

describe('one question plays at a time', () => {
  const player = (group: string) => ({ group, play: vi.fn(), pause: vi.fn() });
  it('pauses the earlier question when another comes on screen and resumes it when that one leaves', () => {
    const first = player('q1'), second = player('q2');
    const leaveFirst = enterScreen(first);
    expect(first.play).toHaveBeenCalledTimes(1);
    const leaveSecond = enterScreen(second);
    expect(first.pause).toHaveBeenCalled();
    expect(second.play).toHaveBeenCalledTimes(1);
    leaveSecond();
    expect(second.pause).toHaveBeenCalled();
    expect(first.play).toHaveBeenCalledTimes(2);
    leaveFirst();
    expect(first.pause).toHaveBeenCalledTimes(2);
  });
  it('lets both option videos of the same question play together', () => {
    const a = player('q3'), b = player('q3');
    const leaveA = enterScreen(a), leaveB = enterScreen(b);
    expect(a.pause).not.toHaveBeenCalled();
    expect(b.pause).not.toHaveBeenCalled();
    leaveA(); leaveB();
  });
});
