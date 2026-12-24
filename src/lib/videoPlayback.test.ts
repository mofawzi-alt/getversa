import { afterEach, describe, expect, it, vi } from 'vitest';
import { enterScreen, openPlaybackScope } from './videoPlayback';

const cleanups: (() => void)[] = [];
afterEach(() => { while (cleanups.length) cleanups.pop()!(); });
function player(group: string, scope?: string) {
  const state = { paused: true };
  const play = vi.fn(() => { state.paused = false; });
  const pause = vi.fn(() => { state.paused = true; });
  const leave = enterScreen({ group, scope, play, pause });
  cleanups.push(leave);
  return { state, play, pause, leave };
}
function open(scope: string) {
  const close = openPlaybackScope(scope);
  cleanups.push(close);
  return close;
}

describe('video playback ownership', () => {
  it('keeps normal Home playback unchanged: both options play together and other questions pause', () => {
    const a = player('home-question');
    const b = player('home-question');
    expect([a.state.paused, b.state.paused]).toEqual([false, false]);
    const next = player('next-question');
    expect([a.state.paused, b.state.paused, next.state.paused]).toEqual([true, true, false]);
    next.leave();
    expect([a.state.paused, b.state.paused]).toEqual([false, false]);
  });
  it('pauses Home underneath full-screen, even when both render the same question', () => {
    const homeA = player('same-question');
    const homeB = player('same-question');
    open('viewer');
    const viewerA = player('same-question', 'viewer');
    const viewerB = player('same-question', 'viewer');
    expect([homeA.state.paused, homeB.state.paused]).toEqual([true, true]);
    expect([viewerA.state.paused, viewerB.state.paused]).toEqual([false, false]);
  });
  it('stays silent after scrolling to a photo in full-screen and resumes Home only on closing', () => {
    const home = player('video');
    const close = open('viewer');
    const video = player('video', 'viewer');
    video.leave();
    expect(video.state.paused).toBe(true);
    expect(home.state.paused).toBe(true);
    close();
    expect(home.state.paused).toBe(false);
  });
  it('pauses the previous full-screen video when the next video comes on screen', () => {
    const home = player('home');
    open('viewer');
    const previous = player('one', 'viewer');
    const next = player('two', 'viewer');
    expect([home.state.paused, previous.state.paused, next.state.paused]).toEqual([true, true, false]);
  });
});