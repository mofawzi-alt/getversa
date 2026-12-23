import { afterEach, describe, expect, it } from 'vitest';
import {
  NEUTRAL_POLL_IMAGE, getNativeSafeImageSrc, getPollDisplayImageSrc, getPollImageFallbackSrc, getStablePollFallbackImage,
} from './pollImages';

const asIphoneApp = () => { (window as any).Capacitor = { isNativePlatform: () => true }; };
afterEach(() => { delete (window as any).Capacitor; });

const own = 'https://x.supabase.co/storage/v1/object/public/poll-images/pack/q1a.jpg';
const webp = 'https://x.supabase.co/storage/v1/object/public/poll-images/pack/q1a.webp';

describe('question photos never borrow another picture', () => {
  it('shows a question its own saved photo, in the browser and in the iPhone app', () => {
    expect(getPollDisplayImageSrc({ imageUrl: own, option: 'valU', question: 'q', side: 'A' })).toBe(own);
    asIphoneApp();
    expect(getPollDisplayImageSrc({ imageUrl: own, option: 'valU', question: 'q', side: 'A' })).toBe(own);
  });

  it('uses the plain surface when a question has no photo', () => {
    for (const native of [false, true]) {
      if (native) asIphoneApp();
      for (const option of ['Lipton', 'Coffee', 'valU', 'Bank card']) {
        expect(getPollDisplayImageSrc({ imageUrl: null, option, question: 'Nescafé or Lipton?', side: 'B' })).toBe(NEUTRAL_POLL_IMAGE);
        expect(getPollImageFallbackSrc({ imageUrl: null, option, question: 'Nescafé or Lipton?', side: 'B' })).toBe(NEUTRAL_POLL_IMAGE);
      }
      expect(getStablePollFallbackImage('anything', 3)).toBe(NEUTRAL_POLL_IMAGE);
      expect(getNativeSafeImageSrc(null)).toBe(NEUTRAL_POLL_IMAGE);
    }
  });

  it('uses the plain surface, not a branded picture, for a photo the iPhone app cannot show', () => {
    asIphoneApp();
    expect(getPollDisplayImageSrc({ imageUrl: webp, option: 'valU', question: 'q', side: 'A' })).toBe(NEUTRAL_POLL_IMAGE);
    expect(getNativeSafeImageSrc(webp)).toBe(NEUTRAL_POLL_IMAGE);
  });

  it('the plain surface is not a photo of anything', () => {
    expect(NEUTRAL_POLL_IMAGE.startsWith('data:image/svg+xml')).toBe(true);
    expect(NEUTRAL_POLL_IMAGE).not.toMatch(/lipton|unsplash|^https?:/i);
  });
});
