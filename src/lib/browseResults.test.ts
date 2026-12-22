import { describe, expect, it } from 'vitest';
import { includeInBrowseResults } from './browseResults';

describe('Browse result filtering', () => {
  it('keeps the selected question when it has fewer than 10 genuine votes', () => {
    expect(includeInBrowseResults('selected', 3, 'selected')).toBe(true);
  });

  it('continues to hide other questions until they have 10 genuine votes', () => {
    expect(includeInBrowseResults('other', 9, 'selected')).toBe(false);
    expect(includeInBrowseResults('other', 10, 'selected')).toBe(true);
  });
});
