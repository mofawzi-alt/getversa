import { useEffect, useRef, useState } from 'react';

type Point = { clientX: number; clientY: number };
export function pinchGeometry(a: Point, b: Point) {
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
}
export function pinchTransform(start: ReturnType<typeof pinchGeometry>, now: ReturnType<typeof pinchGeometry>) {
  return { scale: Math.max(1, Math.min(3, now.distance / Math.max(1, start.distance))), x: now.x - start.x, y: now.y - start.y };
}

/** Capture only two-finger image gestures. One-finger handlers and native scrolling stay untouched. */
export function useImagePinch(onActive?: (active: boolean) => void) {
  const [surface, setSurface] = useState<HTMLElement | null>(null);
  const callback = useRef(onActive);
  callback.current = onActive;
  useEffect(() => {
    if (!surface) return;
    let held = false;
    let blockedUntil = 0;
    let start: ReturnType<typeof pinchGeometry> | null = null;
    let ids: number[] = [];
    let overlay: HTMLDivElement | null = null;
    let photo: HTMLImageElement | null = null;
    let source: HTMLImageElement | null = null;
    let originalVisibility = '';
    let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
    const remove = () => {
      if (source) source.style.visibility = originalVisibility;
      source = null;
      overlay?.remove(); overlay = null; photo = null;
    };
    const consume = (event: Event) => {
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    };
    const release = () => {
      if (!start) return;
      start = null;
      if (photo) {
        photo.style.transition = 'transform 220ms cubic-bezier(.2,.8,.2,1)';
        photo.style.transform = 'translate3d(0,0,0) scale(1)';
      }
      if (overlay) { overlay.style.transition = 'background-color 220ms'; overlay.style.backgroundColor = 'transparent'; }
      cleanupTimer = setTimeout(remove, 230);
    };
    const begin = (event: TouchEvent) => {
      if (held) { consume(event); return; }
      // A fresh one-finger touch is intentional, not the synthetic click after a pinch.
      if (event.touches.length === 1) blockedUntil = 0;
      if (event.touches.length !== 2) return;
      const first = event.touches[0];
      const image = Array.from(surface.querySelectorAll<HTMLImageElement>('img[data-pinch-image]')).find(img => {
        const r = img.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && first.clientX >= r.left && first.clientX <= r.right && first.clientY >= r.top && first.clientY <= r.bottom;
      });
      if (!image) return;
      clearTimeout(cleanupTimer); remove();
      blockedUntil = Date.now() + 800;
      // Cancel an earlier single-finger answer/drag before taking ownership of this gesture.
      surface.dispatchEvent(new Event('touchcancel', { bubbles: true }));
      held = true;
      consume(event);
      callback.current?.(true);
      start = pinchGeometry(event.touches[0], event.touches[1]);
      ids = [event.touches[0].identifier, event.touches[1].identifier];
      const r = image.getBoundingClientRect();
      const style = getComputedStyle(image);
      source = image; originalVisibility = image.style.visibility;
      overlay = document.createElement('div');
      overlay.dataset.testid = 'image-pinch-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      Object.assign(overlay.style, { position: 'fixed', inset: '0', zIndex: '2147483647', pointerEvents: 'none', backgroundColor: 'rgba(0,0,0,.18)' });
      photo = document.createElement('img');
      photo.src = image.currentSrc || image.src;
      Object.assign(photo.style, { position: 'absolute', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, maxWidth: 'none', objectFit: style.objectFit, objectPosition: style.objectPosition, borderRadius: style.borderRadius, transformOrigin: `${start.x - r.left}px ${start.y - r.top}px`, willChange: 'transform' });
      overlay.append(photo); document.body.append(overlay);
      image.style.visibility = 'hidden';
    };
    const move = (event: TouchEvent) => {
      if (!held) return;
      consume(event);
      if (!start || !photo) return;
      const a = Array.from(event.touches).find(t => t.identifier === ids[0]);
      const b = Array.from(event.touches).find(t => t.identifier === ids[1]);
      if (!a || !b) { release(); return; }
      const next = pinchTransform(start, pinchGeometry(a, b));
      photo.style.transform = `translate3d(${next.x}px,${next.y}px,0) scale(${next.scale})`;
    };
    const end = (event: TouchEvent) => {
      if (!held) return;
      consume(event); release();
      // Swallow the remaining finger too: its lift must not vote or navigate.
      if (event.touches.length === 0 || event.type === 'touchcancel') {
        held = false; blockedUntil = Date.now() + 800; callback.current?.(false);
      }
    };
    const click = (event: MouseEvent) => {
      if (event.detail !== 0 && (held || Date.now() < blockedUntil)) consume(event);
    };
    surface.addEventListener('touchstart', begin, { capture: true, passive: false });
    surface.addEventListener('touchmove', move, { capture: true, passive: false });
    surface.addEventListener('touchend', end, true);
    surface.addEventListener('touchcancel', end, true);
    surface.addEventListener('click', click, true);
    return () => {
      clearTimeout(cleanupTimer); remove();
      if (held) callback.current?.(false);
      surface.removeEventListener('touchstart', begin, true);
      surface.removeEventListener('touchmove', move, true);
      surface.removeEventListener('touchend', end, true);
      surface.removeEventListener('touchcancel', end, true);
      surface.removeEventListener('click', click, true);
    };
  }, [surface]);
  return setSurface;
}