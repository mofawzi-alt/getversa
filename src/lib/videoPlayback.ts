import { createContext } from 'react';

/**
 * Keeps video playback light on phones: only the videos of ONE question play at a time.
 * The question that most recently came on screen plays; when it leaves, the previous one
 * still on screen resumes. Many videos decoding at once is what made the iPhone app stutter
 * and crash before.
 */
export interface ScreenPlayer { group: string; scope?: string | null; play: () => void; pause: () => void }
const onScreen: ScreenPlayer[] = [];
const scopes: { id: string }[] = [];
export const VideoPlaybackScopeContext = createContext<string | null>(null);

function sync() {
  const scope = scopes.length ? scopes[scopes.length - 1].id : null;
  const visible = onScreen.filter(player => (player.scope ?? null) === scope);
  const active = visible.length ? visible[visible.length - 1].group : null;
  for (const player of onScreen) ((player.scope ?? null) === scope && player.group === active ? player.play : player.pause)();
}

/** A full-screen viewer owns playback, including on photo slides: Home underneath must stay silent. */
export function openPlaybackScope(id: string): () => void {
  const scope = { id };
  scopes.push(scope);
  sync();
  return () => {
    const at = scopes.indexOf(scope);
    if (at < 0) return;
    scopes.splice(at, 1);
    sync();
  };
}

/** Call when a video comes on screen; call the returned function when it leaves. */
export function enterScreen(player: ScreenPlayer): () => void {
  onScreen.push(player);
  sync();
  return () => {
    const at = onScreen.indexOf(player);
    if (at < 0) return;
    onScreen.splice(at, 1);
    player.pause();
    sync();
  };
}
