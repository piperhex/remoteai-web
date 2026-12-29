import { test } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { gitProjectJourney } from '../../../shared/testing/gitProjectJourney.mts';

test.use({ launchOptions: testBrowserLaunchOptions({
  args: ['--blink-settings=caretBrowsingEnabled=true'], ignoreDefaultArgs: ['--hide-scrollbars'],
}) });
for (const phone of [false, true]) {
  for (const dark of [false, true]) {
    for (const font of [14, 20]) {
      const prefix = [phone ? 'phone' : 'web', dark ? 'dark' : 'light', font].join('-');
      test('Git project sign in and checkout ' + prefix, async ({ page }, info) => {
        test.setTimeout(120_000);
        await page.setViewportSize(phone ? { width: font === 14 ? 390 : 340, height: 844 }
          : { width: font === 14 ? 1200 : 884, height: 760 });
        await page.goto('e2e/mobile-project-picker-harness.html?font=' + font + (dark ? '&dark' : ''));
        await gitProjectJourney({ page, info, phone, prefix, selection: 'chosen-project' });
      });
    }
  }
}
