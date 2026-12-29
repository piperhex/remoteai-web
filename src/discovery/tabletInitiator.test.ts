import { expect, it } from 'vitest';
import { isComputerBrowser } from '../../../../shared/navigation/tabletInitiator';

it('keeps the display initiator off mobile devices even in a wide or desktop-mode browser', () => {
  const browser = { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64', maxTouchPoints: 5 };
  for (const device of [
    { userAgent: 'Mozilla/5.0 (Linux; Android 16; Xiaomi Pad 7 Pro)' },
    { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18)' },
    { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', platform: 'MacIntel' },
    { userAgentData: { mobile: false, platform: 'Android' } },
    { platform: 'Linux armv8l' },
    { userAgentData: { mobile: true } },
  ]) expect(isComputerBrowser({ ...browser, ...device })).toBe(false);
  expect(isComputerBrowser({ ...browser, platform: 'Win32', maxTouchPoints: 10 })).toBe(true);
  expect(isComputerBrowser({ ...browser, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(true);
  expect(isComputerBrowser(browser)).toBe(true);
});
