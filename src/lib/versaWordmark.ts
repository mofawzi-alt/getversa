import wordmark from '@/assets/versa-silver-wordmark.png.asset.json';
import { resolvePollMediaUrl } from '@/lib/pollImages';

/**
 * The official silver Versa lettering, used by the header logo, the splash
 * screen and every shared card.
 *
 * Lovable assets are not copied into the native iOS app bundle, so the relative
 * /__l5e path resolves against capacitor://localhost and finds nothing. Pointing
 * it at the published web origin — the same fix already used for question
 * photos — makes it load in the app as well as on the website.
 */
export const VERSA_WORDMARK_URL = resolvePollMediaUrl(wordmark.url);
