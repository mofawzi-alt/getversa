import { describe, expect, it } from 'vitest';
import { deviceType, isBot, readLinkTags } from './visitTracking';

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

describe('visit tracking', () => {
  it('sorts visitors into Android, iPhone and desktop', () => {
    expect(deviceType(ANDROID)).toBe('android');
    expect(deviceType(IPHONE)).toBe('iphone');
    expect(deviceType(MAC)).toBe('desktop');
    expect(deviceType(IPHONE, 'ios')).toBe('iphone');
    expect(deviceType(MAC, 'android')).toBe('android');
  });

  it('reads utm_source and utm_campaign from the link', () => {
    expect(readLinkTags('?utm_source=TikTok&utm_campaign=Ramadan%20Launch&x=1')).toEqual({ source: 'tiktok', campaign: 'Ramadan Launch' });
    expect(readLinkTags('?c=A')).toEqual({ source: null, campaign: null });
    expect(readLinkTags('?utm_source=%20%20')).toEqual({ source: null, campaign: null });
  });

  it('skips automated visitors', () => {
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isBot(ANDROID)).toBe(false);
  });
});
