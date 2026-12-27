import { useEffect, useRef } from 'react';
import { chooseVideoRotation, EMPTY_VIDEO_ROTATION, readVideoRotation, writeVideoRotation, type VideoRotationState } from '@/lib/videoFeed';

interface VideoRotationOptions<T> {
  enabled: boolean;
  /** Changes for a fresh Home visit, not when someone answers a card. */
  visitKey: string;
  userId: string | null;
  items: T[];
  isVideo: (item: T) => boolean;
  answered: (item: T) => boolean;
}

function deviceStorage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; }
  catch { return null; }
}

/** Selects once per visit, then holds that selection while votes and later pages change. */
export function useVideoFeedRotation<T extends { id: string }>({ enabled, visitKey, userId, items, isVideo, answered }: VideoRotationOptions<T>): VideoRotationState {
  const cache = useRef<{ key: string; state: VideoRotationState } | null>(null);
  const key = `${userId || 'guest'}:${visitKey}`;
  if (enabled && cache.current?.key !== key) {
    cache.current = { key, state: chooseVideoRotation(items, isVideo, answered, readVideoRotation(deviceStorage(), userId)) };
  }
  const state = enabled && cache.current?.key === key ? cache.current.state : EMPTY_VIDEO_ROTATION;
  useEffect(() => {
    if (!enabled || cache.current?.key !== key) return;
    writeVideoRotation(deviceStorage(), userId, cache.current.state);
  }, [enabled, key, userId, state]);
  return state;
}
