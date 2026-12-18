import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { isNativePlatform } from '@/lib/nativeAuth';
import { deepLinkPath } from '@/lib/nativeDeepLinks';

/**
 * iPhone app only: when a getversa.app question or collection link opens the app, go to that
 * screen. Registered after the app has rendered, never during cold launch. Does nothing on the web.
 */
export default function NativeDeepLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!isNativePlatform()) return;
    let remove: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      try {
        const { App } = await import('@capacitor/app');
        const open = (url?: string | null) => { const path = deepLinkPath(url); if (path) navigate(path); };
        const handle = await App.addListener('appUrlOpen', ({ url }) => open(url));
        if (cancelled) { void handle.remove(); return; }
        remove = () => { void handle.remove(); };
        open((await App.getLaunchUrl())?.url);
      } catch (err) {
        console.warn('[deep-links] unavailable', err);
      }
    })();
    return () => { cancelled = true; remove?.(); };
  }, [navigate]);
  return null;
}
