import { describe, expect, it } from 'vitest';
import { demographicTeaserText } from './demographicTeaser';
const t = (key: string, vars?: Record<string, string | number>) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));
describe('single demographic teaser', () => {
  it('names the actual preferred option without numbers or invented comparisons', () => {
    expect(demographicTeaserText({ group_kind: 'gender', group_label: 'female', preferred_choice: 'A' }, 'Feteer', 'Koshary', t)).toBe('Women picked Feteer more');
    expect(demographicTeaserText({ group_kind: 'age', group_label: '18-24', preferred_choice: 'B' }, 'Feteer', 'Koshary', t)).toBe('18–24 leaned Koshary');
  });
  it('shows nothing for missing or unsupported evidence', () => {
    expect(demographicTeaserText(null, 'A', 'B', t)).toBeNull();
    expect(demographicTeaserText({ group_kind: 'city', group_label: 'Cairo', preferred_choice: 'A' }, 'A', 'B', t)).toBeNull();
    expect(demographicTeaserText({ group_kind: 'gender', group_label: 'female', preferred_choice: 'tie' }, 'A', 'B', t)).toBeNull();
  });
});
