import { browserClientPlatform } from '../lounge/clientVersion';

type Browser = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & {
  userAgentData?: { mobile?: boolean; platform?: string };
};

/** A wide viewport also occurs on a landscape tablet. This controls navigation
 * only. The Windows host always checks the account and media grant separately. */
export function isComputerBrowser(browser: Browser) {
  const { userAgent, userAgentData: hints, platform, maxTouchPoints } = browser;
  if (hints?.mobile || browserClientPlatform(userAgent) === 'mobile') return false;
  if (/Android|iOS|HarmonyOS/i.test(hints?.platform ?? '') || /HarmonyOS/i.test(userAgent)) return false;
  // iPadOS desktop mode reports a Mac. Some Android tablets request Linux desktop pages.
  return !(maxTouchPoints > 1 && /MacIntel|Linux (?:arm|aarch64)/i.test(platform));
}

export const canInitiateTablet = typeof navigator !== 'undefined' && isComputerBrowser(navigator);
