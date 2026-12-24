import { describe, it, expect } from 'vitest';
import { homeLayout, mixLayouts } from '@/lib/cardTemplates';
import { isDecorativeSubtitle } from '@/lib/decorativeSubtitle';
import { headerNote, timeAgo } from '@/lib/timeAgo';

const p = (question: string, a = 'yes it is fine with me', b = 'no not at all for me', extra = {}) =>
  ({ id: question, question, option_a: a, option_b: b, image_a_url: 'a.jpg', image_b_url: 'b.jpg', ...extra });

describe('Home layout chosen automatically', () => {
  it('full-card video → video, option videos → side by side', () => {
    expect(homeLayout(p('Cardio or weights?', 'Cardio', 'Weights', { video_url: 'v.mp4', presentation_style: 'type' }))).toEqual({ layout: 'video' });
    expect(homeLayout(p('Basbousa or kunafa?', 'Basbousa', 'Kunafa', { video_a_url: 'a.mp4', video_b_url: 'b.mp4' }))).toEqual({ layout: 'compare' });
  });
  it('two option photos → side by side; a neutral cover → single photo; no photo → typography', () => {
    expect(homeLayout(p('Stay in or go out tonight'))).toEqual({ layout: 'compare', alt: 'type' });
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { image_b_url: 'a.jpg' }))).toEqual({ layout: 'editorial', alt: 'type' });
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { image_a_url: null, image_b_url: null }))).toEqual({ layout: 'type' });
  });
  it('never shows only one option’s photo: without a neutral cover the alternative is typography', () => {
    // Only one option has a photo: typography, not that photo alone.
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { image_b_url: null }))).toEqual({ layout: 'type' });
    // Admin asked for single photo, but the two photos differ: stays side by side, switching to typography.
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { presentation_style: 'editorial' }))).toEqual({ layout: 'compare', alt: 'type' });
    expect(homeLayout(p('Nike or Adidas?', 'Nike', 'Adidas', { presentation_style: 'editorial' }))).toEqual({ layout: 'compare', alt: 'type' });
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { image_b_url: 'a.jpg', presentation_style: 'editorial' }))).toEqual({ layout: 'editorial' });
  });
  it("uses Admin's presentation style when the question has the media for it", () => {
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { presentation_style: 'type' }))).toEqual({ layout: 'type' });
    // Video-first without a full-card video falls back to automatic.
    expect(homeLayout(p('Stay in or go out tonight', undefined, undefined, { presentation_style: 'video' })).layout).toBe('compare');
  });
});

describe('Feed layout mixing', () => {
  const card = (id: string, format = 'compare', altFormat: string | null = 'editorial') => ({ id, format, altFormat: altFormat ?? undefined });
  it('never shows the same layout more than twice in a row', () => {
    const mixed = [...mixLayouts(['1', '2', '3', '4', '5', '6', '7'].map(id => card(id))).values()];
    expect(mixed).toEqual(['compare', 'compare', 'editorial', 'compare', 'compare', 'editorial', 'compare']);
  });
  it('keeps a fixed layout, and a collection or results card breaks the run', () => {
    expect([...mixLayouts([card('1', 'video', null), card('2', 'video', null), card('3', 'video', null)]).values()]).toEqual(['video', 'video', 'video']);
    expect([...mixLayouts([card('1'), card('2'), null, card('3')]).values()]).toEqual(['compare', 'compare', 'compare']);
  });
  it('does not change earlier cards when more load below', () => {
    const first = mixLayouts(['1', '2', '3'].map(id => card(id)));
    const more = mixLayouts(['1', '2', '3', '4', '5'].map(id => card(id)));
    for (const [id, layout] of first) expect(more.get(id)).toBe(layout);
  });
});

describe('Card details', () => {
  it('hides repeated filler subtitles and keeps ones written for the question', () => {
    for (const filler of ['People will judge this choice.', "The internet can't agree.", 'No neutral answers here.', 'Be honest…']) expect(isDecorativeSubtitle(filler)).toBe(true);
    expect(isDecorativeSubtitle('Doorstep or on your schedule?')).toBe(false);
    expect(isDecorativeSubtitle(null)).toBe(false);
  });
  it('labels how long ago a question was published', () => {
    const now = Date.parse('2026-12-24T12:00:00Z');
    expect(timeAgo('2026-12-24T11:59:40Z', now, 'en')).toBe('now');
    expect(timeAgo('2026-12-24T09:00:00Z', now, 'en')).toMatch(/^3\s?h/);
    expect(timeAgo('2026-12-22T09:00:00Z', now, 'en')).toMatch(/^2\s?d/);
    expect(timeAgo(undefined, now, 'en')).toBe('');
  });
  it('header shows time ago for seven days, then today’s picks, then nothing', () => {
    const now = Date.parse('2026-12-24T12:00:00Z');
    expect(headerNote('2026-12-18T09:00:00Z', 12, now, 'en')).toEqual({ kind: 'ago', text: expect.stringMatching(/^6\s?d/) });
    expect(headerNote('2026-12-17T11:00:00Z', 12, now, 'en')).toEqual({ kind: 'today', count: 12 });
    expect(headerNote('2026-04-01T09:00:00Z', 0, now, 'en')).toBeNull();
    expect(headerNote('2026-04-01T09:00:00Z', undefined, now, 'en')).toBeNull();
  });
});
