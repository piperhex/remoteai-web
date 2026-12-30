import { expect, test } from '@playwright/test';
import { assertSurfaceReadable, checkChatSurfaceTheme } from '../../desktop/e2e/chat-surface-theme-checks';

for (const scenario of ['light', 'dark', 'dark-large']) {
  test(`web: ${scenario} computer, connection and command surfaces stay readable`, async ({ page }, info) => {
    await page.setViewportSize({ width: scenario.endsWith('large') ? 900 : 1280, height: 1000 });
    await page.goto('e2e/chat-surface-theme-harness.html?mode=web'
      + `${scenario.startsWith('dark') ? '&dark' : ''}${scenario.endsWith('large') ? '&large' : ''}`);
    await checkChatSurfaceTheme(page, info, 'web');
  });
}

test.describe('phone reference menus', () => {
  test.use({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true });
  for (const mode of ['light', 'dark']) {
    test(`${mode}: highlight keyboard navigation and allow touch selection`, async ({ page }) => {
      await page.goto(`e2e/chat-surface-theme-harness.html?mode=web${mode === 'dark' ? '&dark' : ''}`);
      const input = page.getByRole('textbox', { name: '聊天消息', exact: true });
      const current = page.locator('[role=menuitem][aria-current=true]');
      for (const [trigger, first, second] of [
        ['%', 'docs', 'README.md'],
        ['@', '首页设计方案', '检查界面布局'],
      ]) {
        await input.fill(trigger);
        await expect(current).toContainText(first);
        await expect(current).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(current).toHaveCSS('box-shadow', 'none');
        await input.press('ArrowDown');
        await expect(current).toContainText(second);
        await expect(current).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await assertSurfaceReadable(current.locator('strong, small'));
        await page.getByRole('menuitem').filter({ hasText: first }).tap();
        await expect(page.locator('.chat-composer-capsules').filter({ hasText: first })).toBeVisible();
        await expect(input).toHaveValue('');
      }
    });
  }
});
