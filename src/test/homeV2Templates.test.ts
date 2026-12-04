import { describe, it, expect } from 'vitest';
import { assignHomeV2Templates } from '@/lib/cardTemplates';
const p = (id: string, question: string, a = 'yes it is fine', b = 'no not at all', imgs = true) =>
  ({ id, question, option_a: a, option_b: b, image_a_url: imgs ? `${id}a` : null, image_b_url: imgs ? `${id}b` : null });
describe('Home V2 templates', () => {
  it('maps content to all four layouts, even with pictures', () => {
    const m = assignHomeV2Templates([
      p('1', 'Nike or Adidas?', 'Nike', 'Adidas'),
      p('2', 'Should couples share passwords?'),
      p('3', 'Best grocery delivery app?'),
      p('4', 'The future of Cairo nightlife'),
    ]);
    expect([...m.values()]).toEqual(['split-vs', 'bold-type', 'color-block', 'cinematic']);
  });
  it('never repeats a layout consecutively', () => {
    const m = assignHomeV2Templates([p('1', 'Should we?'), p('2', 'Should they?'), p('3', 'Should I?')]);
    const v = [...m.values()];
    expect(v[0]).not.toBe(v[1]); expect(v[1]).not.toBe(v[2]);
  });
});
