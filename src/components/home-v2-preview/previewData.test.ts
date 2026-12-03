import { describe, expect, it } from 'vitest';
import { previewPolls, weightedA } from './previewData';
import { buildEditorialItems } from './EditorialStrip';

const t = (key: string, vars: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));

describe('home-v2-preview simulated evidence', () => {
  it('each age breakdown weights back to the headline percentage', () => {
    for (const poll of previewPolls.filter((p) => p.breakdown)) {
      expect(Math.abs(weightedA(poll.breakdown!) - poll.percentA), poll.id).toBeLessThanOrEqual(1);
    }
  });

  it('no two questions reuse the same breakdown', () => {
    const keys = previewPolls.filter((p) => p.breakdown).map((p) => p.breakdown!.join(','));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('small Live Ask samples get no age breakdown', () => {
    expect(previewPolls.find((p) => p.format === 'live')?.breakdown).toBeUndefined();
  });

  it('"7 in 10" finding matches its vote share', () => {
    const food = previewPolls.find((p) => p.id === 'cairo-food-intelligence')!;
    expect(Math.round(food.percentA / 10)).toBe(7);
  });

  it('People Like You is hidden for guests', () => {
    expect(buildEditorialItems('en', t, false).map((i) => i.id)).not.toContain('people');
  });
});
