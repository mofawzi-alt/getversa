import wordmark from '@/assets/versa-silver-wordmark.png.asset.json';
import icon from '@/assets/versa-silver-icon.jpg.asset.json';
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

/**
 * The small round Versa mark shown in every question card header. It is a
 * separate file from the lettering above, so it needs the same absolute web
 * origin or the iPhone app shows an empty box where the mark should be.
 */
export const VERSA_ICON_URL = resolvePollMediaUrl(icon.url);
