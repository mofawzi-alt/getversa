import { describe, expect, it } from 'vitest';
import { VERSA_ICON_URL, VERSA_WORDMARK_URL } from './versaWordmark';

describe('Versa logo in the iPhone app', () => {
  it('points the lettering at the published web origin so the app bundle can load it', () => {
    expect(VERSA_WORDMARK_URL).toMatch(/^https:\/\/getversa\.app\/__l5e\/assets-v1\//);
  });

  it('points the small card-header mark at the published web origin too', () => {
    expect(VERSA_ICON_URL).toMatch(/^https:\/\/getversa\.app\/__l5e\/assets-v1\//);
  });
});
