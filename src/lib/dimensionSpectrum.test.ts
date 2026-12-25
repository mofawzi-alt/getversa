import { describe, expect, it } from 'vitest';
import { spectrumPercent } from './dimensionSpectrum';

describe('decision dimension slider', () => {
  it('puts a positive score on the first-named side (left), where its label points', () => {
    // "Budget vs Premium" with score +4 is labelled Saver: the dot must be on the Budget side.
    expect(spectrumPercent(4)).toBeLessThan(50);
    expect(spectrumPercent(9)).toBe(0);
  });
  it('puts a negative score on the second-named side (right) and zero in the middle', () => {
    expect(spectrumPercent(-4)).toBeGreaterThan(50);
    expect(spectrumPercent(-9)).toBe(100);
    expect(spectrumPercent(0)).toBe(50);
  });
});
