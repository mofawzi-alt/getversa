// Registers the existing /sw.js for web visitors on the published site only.
// Never in the editor preview, a dev server, an iframe or the phone app.

const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;
const PREVIEW_PARENTS = ['.lovable.app', '.gpt-eng.com', '.gptengineer.run'];

/** True for Lovable editor/preview hosts and local dev hosts. */
export function isPreviewOrDevHost(rawHostname: string): boolean {
  const hostname = rawHostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '') return true;
  const parent = PREVIEW_PARENTS.find((suffix) => hostname.endsWith(suffix));
  if (parent) {
    const label = hostname.split('.')[0];
    if (PREVIEW_LABEL.test(label)) return true;
    if (/^project--.+-dev$/.test(label)) return true;
  }
  for (const domain of ['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev']) {
    if (hostname === domain || hostname.endsWith(`.${domain}`)) return true;
  }
  return false;
}

export interface ServiceWorkerContext {
  supported: boolean;
  prod: boolean;
  native: boolean;
  inIframe: boolean;
  hostname: string;
  search: string;
}

export function canRegisterServiceWorker(ctx: ServiceWorkerContext): boolean {
  if (!ctx.supported || !ctx.prod || ctx.native || ctx.inIframe) return false;
  if (isPreviewOrDevHost(ctx.hostname)) return false;
  if (new URLSearchParams(ctx.search).get('sw') === 'off') return false;
  return true;
}

async function unregisterAppWorker() {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((r) => [r.active, r.waiting, r.installing].some((w) => w && new URL(w.scriptURL).pathname === '/sw.js'))
        .map((r) => r.unregister()),
    );
  } catch {
    /* nothing to clean */
  }
}

export function registerAppServiceWorker(native: boolean) {
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  let inIframe = true;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  const ctx: ServiceWorkerContext = {
    supported,
    prod: import.meta.env.PROD,
    native,
    inIframe,
    hostname: window.location.hostname,
    search: window.location.search,
  };

  if (!canRegisterServiceWorker(ctx)) {
    // Leave the phone app alone; elsewhere remove a worker left by an earlier visit.
    if (supported && !native) void unregisterAppWorker();
    return;
  }

  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
      console.warn('[Versa] service worker registration failed', err);
    });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
