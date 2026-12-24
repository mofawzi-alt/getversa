/**
 * Keeps video playback light on phones: only the videos of ONE question play at a time.
 * The question that most recently came on screen plays; when it leaves, the previous one
 * still on screen resumes. Many videos decoding at once is what made the iPhone app stutter
 * and crash before.
 */
export interface ScreenPlayer { group: string; play: () => void; pause: () => void }
const onScreen: ScreenPlayer[] = [];

function sync() {
  const active = onScreen.length ? onScreen[onScreen.length - 1].group : null;
  for (const player of onScreen) (player.group === active ? player.play : player.pause)();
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
