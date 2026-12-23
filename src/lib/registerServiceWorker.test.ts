import { describe, expect, it } from 'vitest';
import { canRegisterServiceWorker, isPreviewOrDevHost } from './registerServiceWorker';

const live = { supported: true, prod: true, native: false, inIframe: false, hostname: 'getversa.app', search: '' };

describe('service worker registration', () => {
  it('registers for web visitors on the published site', () => {
    expect(canRegisterServiceWorker(live)).toBe(true);
    expect(canRegisterServiceWorker({ ...live, hostname: 'getversa.lovable.app' })).toBe(true);
    expect(canRegisterServiceWorker({ ...live, hostname: 'www.askversa.app' })).toBe(true);
  });

  it('never registers in the phone app, previews, dev, iframes or with ?sw=off', () => {
    expect(canRegisterServiceWorker({ ...live, native: true })).toBe(false);
    expect(canRegisterServiceWorker({ ...live, prod: false })).toBe(false);
    expect(canRegisterServiceWorker({ ...live, inIframe: true })).toBe(false);
    expect(canRegisterServiceWorker({ ...live, supported: false })).toBe(false);
    expect(canRegisterServiceWorker({ ...live, search: '?sw=off' })).toBe(false);
    expect(canRegisterServiceWorker({ ...live, hostname: 'id-preview--c889c415-dd22-49d6-b112-8e85df955085.lovable.app' })).toBe(false);
  });

  it('recognises preview and dev hosts', () => {
    expect(isPreviewOrDevHost('localhost')).toBe(true);
    expect(isPreviewOrDevHost('preview-2--getversa.lovable.app')).toBe(true);
    expect(isPreviewOrDevHost('project--abc-dev.lovable.app')).toBe(true);
    expect(isPreviewOrDevHost('abc.lovableproject.com')).toBe(true);
    expect(isPreviewOrDevHost('preview-v2--shop.example.com')).toBe(false);
    expect(isPreviewOrDevHost('getversa.app')).toBe(false);
  });
});
