import { describe, expect, it } from 'vitest';
import { identityLeanings, identityMatch, identityName, isEarlyRead } from './tasteIdentity';
import { LEANINGS, PAIR_NAMES, SINGLE_NAMES } from './tasteIdentityNames';
import { cleanTags, parseProposals } from '../../supabase/functions/_shared/dimension-tagging';
import { weeklyRecapCopy } from '../../supabase/functions/_shared/taste-recap-copy';

describe('taste identity names', () => {
  it('names a member after their two leanings', () => {
    expect(identityName('Local+Budget', 'en')).toBe('The Savvy Local');
    expect(identityName('Experience+Premium', 'en')).toBe('The Premium Explorer');
  });
  it('uses the owner-approved replacements', () => {
    expect(identityName('Experience+Indulgence', 'en')).toBe('The Good-Life Explorer');
    expect(identityName('Experience+Indulgence', 'ar')).toBe('المستكشف الرايق');
    expect(identityName('Experience+Indulgence', 'ar', true)).toBe('المستكشفة الرايقة');
    expect(identityName('Local+Indulgence', 'ar')).toBe('ابن البلد الرايق');
    expect(identityName('Innovation+Global', 'ar')).toBe('سابق عصره العالمي');
    expect(identityName('Practicality+Premium', 'ar')).toBe('العملي الراقي');
    expect(identityName('Global+Health', 'en')).toBe('The Healthy Globalist');
    expect(identityName('Tradition+Global', 'en')).toBe('The Classic Globalist');
    const all = [...Object.values(PAIR_NAMES), ...Object.values(SINGLE_NAMES)];
    expect(all.some(name => /المتدلّع|الرائد|صاحب المزاج|Indulger|Wellness Seeker|Globetrotter/.test(`${name.en} ${name.ar} ${name.arF}`))).toBe(false);
  });
  it('uses the feminine Arabic form only for members whose profile says female', () => {
    expect(identityName('Local+Budget', 'ar', true)).toBe('بنت البلد الشاطرة');
    expect(identityName('Local+Budget', 'ar', false)).toBe('ابن البلد الشاطر');
    expect(identityName('Innovation', 'ar', true)).toBe('سابقة عصرها');
    expect(identityName('Local+Budget', 'en', true)).toBe('The Savvy Local');
  });
  it('has a name for every pair of leanings from two different dimensions, one leaning, and none', () => {
    let pairs = 0;
    for (let i = 0; i < LEANINGS.length; i++) for (let j = i + 1; j < LEANINGS.length; j++) {
      if (Math.floor(i / 2) === Math.floor(j / 2)) continue;
      pairs++;
      expect(PAIR_NAMES[`${LEANINGS[i]}+${LEANINGS[j]}`], `${LEANINGS[i]}+${LEANINGS[j]}`).toBeTruthy();
    }
    expect(pairs).toBe(40);
    expect(identityName('Premium', 'en')).toBe('The Connoisseur');
    expect(identityName('None', 'en')).toBe('The All-Rounder');
    expect(identityName(null, 'ar', true)).toBe('المتوازنة');
  });
  it('is an early read under 20 choices and full from 20', () => {
    expect(isEarlyRead(19)).toBe(true);
    expect(isEarlyRead(20)).toBe(false);
  });
  it('compares two friends on the same leanings', () => {
    expect(identityLeanings('Local+Budget')).toEqual(['Local', 'Budget']);
    expect(identityMatch('Local+Budget', 'Global+Budget')).toEqual({ shared: ['Budget'], opposite: [['Local', 'Global']] });
  });
});

describe('question tagging rules', () => {
  it('never gives Budget vs Premium to a brand-against-brand question', () => {
    const tags = cleanTags({ brand_vs_brand: true, tags: [{ dimension: 'Budget vs Premium', a_side: 'Budget' }, { dimension: 'Local vs Global', a_side: 'Global' }] });
    expect(tags).toEqual([{ dimension: 'Local vs Global', weight_a: -1, weight_b: 1 }]);
  });
  it('keeps at most two tags, one per dimension, and only real sides', () => {
    const tags = cleanTags({ brand_vs_brand: false, tags: [
      { dimension: 'Practicality vs Experience', a_side: 'Experience' },
      { dimension: 'Practicality vs Experience', a_side: 'Practicality' },
      { dimension: 'Health vs Indulgence', a_side: 'Budget' },
      { dimension: 'Health vs Indulgence', a_side: 'Indulgence' },
      { dimension: 'Local vs Global', a_side: 'Local' },
    ] });
    expect(tags).toEqual([
      { dimension: 'Practicality vs Experience', weight_a: -1, weight_b: 1 },
      { dimension: 'Health vs Indulgence', weight_a: -1, weight_b: 1 },
    ]);
  });
  it('ignores answers for questions that were not asked and unreadable answers', () => {
    const text = JSON.stringify({ results: [{ id: 'a', brand_vs_brand: false, tags: [] }, { id: 'zzz', brand_vs_brand: false, tags: [] }] });
    expect([...parseProposals(text, ['a', 'b']).keys()]).toEqual(['a']);
    expect(parseProposals('not json', ['a']).size).toBe(0);
  });
});

describe('weekly taste recap', () => {
  it('uses the same identity name as the app, in the member language and form', () => {
    expect(weeklyRecapCopy({ lang: 'en', key: 'Local+Budget', choices: 40, weekChoices: 12, shift: 'Premium' }).body)
      .toBe('This week: 12 choices. You are The Savvy Local. You moved toward Premium this month.');
    expect(weeklyRecapCopy({ lang: 'ar', key: 'Local+Budget', female: true, choices: 40, weekChoices: 12 }).body).toContain('بنت البلد الشاطرة');
  });
  it('is an early read under 20 choices and names no identity without a clear leaning', () => {
    expect(weeklyRecapCopy({ lang: 'en', key: 'Local', choices: 12, weekChoices: 5 }).body).toBe('So far you look like The Local. 8 more choices for your full identity.');
    expect(weeklyRecapCopy({ lang: 'en', key: 'None', choices: 30, weekChoices: 5 }).body).not.toContain('All-Rounder');
  });
});
