import { describe, expect, it } from 'vitest';
import { VERSA_WORDMARK_URL } from './versaWordmark';

describe('Versa logo in the iPhone app', () => {
  it('points at the published web origin so the app bundle can load it', () => {
    expect(VERSA_WORDMARK_URL).toMatch(/^https:\/\/getversa\.app\/__l5e\/assets-v1\//);
  });
});
