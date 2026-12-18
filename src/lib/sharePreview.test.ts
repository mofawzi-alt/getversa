import { describe, expect, it } from 'vitest';
import { buildSharePreview, sharePreviewImage, shareOrigin } from './sharePreview';

const now = Date.parse('2027-02-15T12:00:00Z');
const poll = { id: 'abc', question: 'Konafa or basbousa?', option_a: 'Konafa', option_b: 'Basbousa', is_active: true, starts_at: '2027-02-10T00:00:00Z',
  image_a_url: 'https://x.supabase.co/storage/v1/object/public/poll-images/a.jpg?old=1', image_b_url: null };

describe('question link previews', () => {
  it('describes the question itself and links back to it, without any result', () => {
    const preview = buildSharePreview(poll, null, now)!;
    expect(preview.title).toBe('Konafa or basbousa? | VERSA');
    expect(preview.url).toBe('https://getversa.app/poll/abc');
    expect(preview.description).toBe('Konafa or Basbousa? Vote and see what people chose on VERSA.');
    expect(preview.description).not.toMatch(/%|\d+ votes?/);
  });
  it('uses the approved Ramadan line only for a question in that collection', () => {
    expect(buildSharePreview(poll, 'رمضان برأيك · Egypt decides.', now)!.description).toBe('رمضان برأيك · Egypt decides. Konafa or Basbousa? Vote and see what people chose.');
    expect(buildSharePreview(poll, null, now)!.description).not.toContain('رمضان');
  });
  it('gives no question preview for unpublished, unreleased or missing questions', () => {
    expect(buildSharePreview({ ...poll, is_active: false }, null, now)).toBeNull();
    expect(buildSharePreview({ ...poll, starts_at: '2027-02-20T00:00:00Z' }, null, now)).toBeNull();
    expect(buildSharePreview(null, null, now)).toBeNull();
  });
  it('serves the question photo at link-preview size', () => {
    expect(sharePreviewImage(poll.image_a_url)).toBe('https://x.supabase.co/storage/v1/render/image/public/poll-images/a.jpg?width=1200&height=630&resize=cover&quality=75');
    expect(sharePreviewImage('/polls/tea.webp')).toBe('https://getversa.app/polls/tea.webp');
    expect(sharePreviewImage('https://cdn.example.com/clip.mp4')).toBeNull();
    expect(sharePreviewImage(null)).toBeNull();
    expect(buildSharePreview({ ...poll, image_a_url: null, image_b_url: '/polls/b.png' }, null, now)!.image).toBe('https://getversa.app/polls/b.png');
  });
});

describe('links people share', () => {
  it('always point at the public site from inside the iPhone app', () => {
    expect(shareOrigin('capacitor://localhost')).toBe('https://getversa.app');
    expect(shareOrigin('ionic://localhost')).toBe('https://getversa.app');
    expect(shareOrigin('https://getversa.app')).toBe('https://getversa.app');
  });
});
