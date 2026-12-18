import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deepLinkPath } from './nativeDeepLinks';

const ID = 'c427250f-1e5c-4b78-9d15-b8787a2e55aa';
describe('links opened in the iPhone app', () => {
  it('opens the shared question or collection the link names', () => {
    expect(deepLinkPath(`https://getversa.app/poll/${ID}`)).toBe(`/poll/${ID}`);
    expect(deepLinkPath(`https://getversa.app/poll/${ID}/?c=A&by=Mona&utm_source=wa`)).toBe(`/poll/${ID}?c=A&by=Mona`);
    expect(deepLinkPath(`https://www.getversa.app/campaign/${ID}`)).toBe(`/campaign/${ID}`);
  });
  it('ignores sign-in callbacks, other sites and anything that is not a question link', () => {
    expect(deepLinkPath('https://getversa.app/?native_oauth=1#access_token=x')).toBeNull();
    expect(deepLinkPath(`https://evil.example/poll/${ID}`)).toBeNull();
    expect(deepLinkPath(`http://getversa.app/poll/${ID}`)).toBeNull();
    expect(deepLinkPath('https://getversa.app/admin')).toBeNull();
    expect(deepLinkPath('https://getversa.app/poll/not-an-id')).toBeNull();
    expect(deepLinkPath('versa://auth-callback#x')).toBeNull();
    expect(deepLinkPath(null)).toBeNull();
  });

  it('associates the existing iPhone app with only the supported link families', () => {
    const association = JSON.parse(readFileSync('public/.well-known/apple-app-site-association', 'utf8'));
    const [detail] = association.applinks.details;
    expect(association.applinks.details).toHaveLength(1);
    expect(detail.appIDs).toEqual(['D6P3JKZNXW.com.Versa.app']);
    expect(detail.components.map((component: { '/': string }) => component['/'])).toEqual(['/poll/*', '/campaign/*']);
  });
});
