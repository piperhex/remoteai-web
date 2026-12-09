import { expect, test } from '@playwright/test';
import { login, navigate, screenshot } from './chat-helpers';

test('Discover pins control desktop shortcuts and preserve phone navigation', async ({ page }, info) => {
  await login(page);
  await navigate(page, '发现');
  const gallery = page.locator('.discovery-page:visible');
  if (info.project.name === 'mobile') {
    await expect(gallery.locator('button[aria-pressed]')).toHaveCount(0);
    await expect(gallery.getByRole('button')).toHaveCount(8);
    await expect(gallery.getByRole('button', { name: '邮箱', exact: true })).toBeVisible();
    await gallery.getByRole('button', { name: '2FA', exact: true }).click();
    await page.getByRole('button', { name: '返回发现', exact: true }).click();
    await screenshot(page, info, 'web-phone-discover');
    return;
  }
  const sidebar = page.locator('.desktop-sidebar nav');
  const shortcut = sidebar.getByRole('button', { name: '2FA', exact: true });
  const group = gallery.getByRole('group', { name: '2FA' });
  const pin = group.locator('button[aria-pressed]');
  await expect(shortcut).toHaveCount(0);
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(shortcut).toBeVisible();
  await screenshot(page, info, 'web-desktop-pinned');
  await page.reload();
  await navigate(page, '发现');
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await shortcut.click();
  await expect(shortcut).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '返回发现', exact: true }).click();
  await pin.press('Enter');
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await expect(shortcut).toHaveCount(0);
  await screenshot(page, info, 'web-desktop-unpinned');

  await page.setViewportSize({ width: 980, height: 640 });
  for (const tool of await gallery.getByRole('group').all()) {
    const add = tool.getByRole('button', { name: '添加到侧栏', exact: true });
    if (await add.count()) await add.click();
  }
  await expect(gallery).toBeVisible();
  await expect(gallery.locator('button[aria-pressed="true"]')).toHaveCount(7);
  await expect(sidebar.getByRole('button', { name: '邮箱', exact: true })).toBeVisible();
  await expect.poll(() => sidebar.evaluate(nav => nav.scrollHeight > nav.clientHeight)).toBe(true);
  await sidebar.hover();
  await page.mouse.wheel(0, 700);
  await expect(sidebar.getByRole('button', { name: '下载管理' })).toBeInViewport();
  await expect(page.locator('.sidebar-profile')).toBeInViewport();
});
