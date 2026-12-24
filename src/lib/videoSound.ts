/**
 * Global controller ensuring only ONE poll video plays with sound at a time.
 * When a video unmutes, all others auto-mute.
 */
type Listener = (activeId: string | null) => void;

let activeId: string | null = null;
const listeners = new Set<Listener>();

export const videoSound = {
  getActive: () => activeId,
  setActive: (id: string | null) => {
    activeId = id;
    listeners.forEach((l) => l(activeId));
  },
  subscribe: (fn: Listener) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/**
 * Home's sound choice: off to start, and once someone turns it on it stays on for every
 * video question they scroll to, until they turn it off. One switch for the whole feed, so
 * a question with two option videos plays both sounds together.
 */
type SoundListener = (on: boolean) => void;
let soundOn = false;
const soundListeners = new Set<SoundListener>();
export const cardSound = {
  isOn: () => soundOn,
  set: (on: boolean) => {
    if (soundOn === on) return;
    soundOn = on;
    soundListeners.forEach((l) => l(on));
  },
  subscribe: (fn: SoundListener) => {
    soundListeners.add(fn);
    return () => { soundListeners.delete(fn); };
  },
};
