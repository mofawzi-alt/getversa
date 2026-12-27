import { describe, expect, it } from 'vitest';
import { chooseVideoRotation, EMPTY_VIDEO_ROTATION, placeVideoEntries, placeVideoItems, readVideoRotation, writeVideoRotation } from './videoFeed';
import type { FeedEntry } from './feedCarousels';

type Item = { id: string; video?: string; answered?: boolean };
const video = (id: string, answered = false): Item => ({ id, video: `${id}.mp4`, answered });
const photo = (id: string): Item => ({ id });
const isVideo = (item: Item) => Boolean(item.video);
const answered = (item: Item) => Boolean(item.answered);

describe('Home video rotation', () => {
  it('puts unanswered videos before the one answered video chosen for a high place', () => {
    const items = [video('answered-a', true), video('open'), video('answered-b', true), photo('photo')];
    const state = chooseVideoRotation(items, isVideo, answered, EMPTY_VIDEO_ROTATION);
    expect(state.highIds).toEqual(['open', 'answered-a']);
    expect(state.answeredId).toBe('answered-a');
  });

  it('does not repeat a video that was high while unanswered, and resumes rotation after a rest visit', () => {
    const first = chooseVideoRotation([video('a'), video('b')], isVideo, answered, EMPTY_VIDEO_ROTATION);
    expect(first.highIds).toEqual(['a', 'b']);
    const second = chooseVideoRotation([video('a', true), video('b', true)], isVideo, answered, first);
    expect(second.highIds).toEqual([]);
    const third = chooseVideoRotation([video('a', true), video('b', true)], isVideo, answered, second);
    expect(third.highIds).toEqual(['a']);
    const fourth = chooseVideoRotation([video('a', true), video('b', true)], isVideo, answered, third);
    expect(fourth.highIds).toEqual(['b']);
  });

  it('uses an answered video that was not high before when one is available', () => {
    const first = chooseVideoRotation([video('a', true), video('b', true), video('c')], isVideo, answered, EMPTY_VIDEO_ROTATION);
    expect(first.highIds).toEqual(['c', 'a']);
    const second = chooseVideoRotation([video('a', true), video('b', true), video('c', true)], isVideo, answered, first);
    expect(second.highIds).toEqual(['b']);
  });

  it('rotates answered videos and never repeats the previous high video', () => {
    const items = [video('a', true), video('b', true), video('c', true)];
    const first = chooseVideoRotation(items, isVideo, answered, EMPTY_VIDEO_ROTATION);
    expect(first.highIds).toEqual(['a']);
    const second = chooseVideoRotation(items, isVideo, answered, first);
    expect(second.highIds).toEqual(['b']);
    const third = chooseVideoRotation(items, isVideo, answered, second);
    expect(third.highIds).toEqual(['c']);
    const fourth = chooseVideoRotation(items, isVideo, answered, third);
    expect(fourth.highIds).toEqual(['a']);
  });

  it('lets a lone video be high once, then rests it until a new video arrives', () => {
    const only = [video('only', true)];
    const first = chooseVideoRotation(only, isVideo, answered, EMPTY_VIDEO_ROTATION);
    expect(first.highIds).toEqual(['only']);
    const second = chooseVideoRotation(only, isVideo, answered, first);
    expect(second.highIds).toEqual([]);
    expect(second.restingId).toBe('only');
    const third = chooseVideoRotation(only, isVideo, answered, second);
    expect(third.highIds).toEqual([]);
    const withNew = chooseVideoRotation([...only, video('new', true)], isVideo, answered, third);
    expect(withNew.highIds).toEqual(['new']);
    expect(withNew.restingId).toBeNull();
  });

  it('keeps a lone unanswered video high without applying the answered-video rest rule', () => {
    const first = chooseVideoRotation([video('only')], isVideo, answered, EMPTY_VIDEO_ROTATION);
    const second = chooseVideoRotation([video('only')], isVideo, answered, first);
    expect(second.highIds).toEqual(['only']);
    expect(second.restingId).toBeNull();
  });

  it('places high videos at cards 2, 5 and 8 without changing other order or duplicating cards', () => {
    const items = [photo('p1'), photo('p2'), video('v1'), photo('p3'), photo('p4'), video('v2'), photo('p5'), photo('p6'), video('v3'), photo('p7')];
    const placed = placeVideoItems(items, ['v2', 'v1', 'v3']);
    expect(placed.map(item => item.id)).toEqual(['p1', 'v2', 'p2', 'p3', 'v1', 'p4', 'p5', 'v3', 'p6', 'p7']);
    expect(new Set(placed.map(item => item.id)).size).toBe(placed.length);
  });

  it('pulls high videos out of carousels and keeps every other entry', () => {
    const entries: FeedEntry<Item>[] = [
      { kind: 'carousel', category: 'Food', items: [photo('p1'), video('v1'), photo('p2')] },
      ...Array.from({ length: 8 }, (_, index) => ({ kind: 'card' as const, item: photo(`p${index + 3}`) })),
    ];
    const placed = placeVideoEntries(entries, ['v1']);
    expect(placed[1]).toEqual({ kind: 'card', item: video('v1') });
    expect(placed.find(entry => entry.kind === 'carousel')).toEqual({ kind: 'carousel', category: 'Food', items: [photo('p1'), photo('p2')] });
    expect(placed.flatMap(entry => entry.kind === 'card' ? [entry.item.id] : entry.items.map(item => item.id))).toHaveLength(11);
  });

  it('saves only rotation IDs per member or guest and recovers from malformed storage', () => {
    localStorage.clear();
    writeVideoRotation(localStorage, 'member-1', { highIds: ['v1'], answeredId: 'v1', restingId: null });
    expect(readVideoRotation(localStorage, 'member-1')).toEqual({ highIds: ['v1'], answeredId: 'v1', restingId: null });
    expect(readVideoRotation(localStorage, 'guest')).toEqual(EMPTY_VIDEO_ROTATION);
    localStorage.setItem('versa:home-v2:video-rotation:v1:member-1', '{bad');
    expect(readVideoRotation(localStorage, 'member-1')).toEqual(EMPTY_VIDEO_ROTATION);
  });
});
