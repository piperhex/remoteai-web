import type { expect as expectTest, Page, TestInfo } from '@playwright/test';

export async function checkDisplayWindows(page: Page, host: Page, info: TestInfo, expect: typeof expectTest) {
  const viewer = page.locator('.rd-page');
  const open = viewer.getByRole('button', { name: '在独立窗口中打开' });
  const restore = viewer.getByRole('button', { name: '恢复到这里' });
  const screens = viewer.locator('.rd-display-bar button');
  const captures = await host.evaluate(() => window.desktopTest.captures);
  const rates = () => host.evaluate(() => Object.fromEntries(window.desktopTest.settingsRequests
    .map(({ settings }) => [settings.displayId, settings.fps])));
  const detach = async () => {
    const popup = page.waitForEvent('popup');
    await open.click();
    const display = await popup;
    await expect.poll(() => display.locator('video').evaluate(el => el.videoWidth)).toBeGreaterThan(0);
    await expect(restore).toBeVisible();
    await expect(viewer.locator('.rd-workspace:visible')).toHaveCount(0);
    return display;
  };

  await viewer.getByRole('button', { name: /Office PC/ }).click();
  await expect(open).toBeEnabled();
  const first = await detach();
  await page.screenshot({ path: info.outputPath('display-in-separate-window.png') });
  await first.getByRole('button', { name: '显示', exact: true }).click();
  await first.getByRole('button', { name: '30 帧', exact: true }).click();
  await first.getByRole('button', { name: '关闭显示设置' }).click();
  await expect.poll(rates).toMatchObject({ 'display-1': 30 });
  await screens.nth(1).click();
  await expect(screens.nth(1)).toHaveAttribute('aria-pressed', 'true');
  const second = await detach();
  await second.getByRole('button', { name: '显示', exact: true }).click();
  await second.getByRole('button', { name: '60 帧', exact: true }).click();
  await second.getByRole('button', { name: '关闭显示设置' }).click();
  await expect.poll(rates).toMatchObject({ 'display-1': 30, 'display-2': 60 });
  const start = await host.evaluate(() => ({ ...window.desktopTest.framesByDisplay }));
  const navigation = page.getByRole('navigation').filter({ has: page.getByRole('button', { name: /^下载/ }) });
  await navigation.getByRole('button', { name: /^下载/ }).click();
  await expect(viewer).toBeHidden();
  await expect.poll(() => host.evaluate(before => Object.entries(before).every(([id, count]) =>
    window.desktopTest.framesByDisplay[id] - count > 5), start)).toBe(true);
  expect(await rates()).toMatchObject({ 'display-1': 30, 'display-2': 60 });

  await first.locator('.rd-touch').click();
  await expect.poll(() => host.evaluate(() => window.desktopTest.inputDisplays.at(-1))).toBe('display-1');
  await second.locator('.rd-touch').click();
  await expect.poll(() => host.evaluate(() => window.desktopTest.inputDisplays.at(-1))).toBe('display-2');
  await first.getByRole('button', { name: '全屏', exact: true }).click();
  await expect.poll(() => first.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await expect.poll(() => first.locator('video').evaluate(video => {
    const stage = video.closest('.rd-stage')!;
    const scale = Math.min(stage.clientWidth / video.videoWidth, stage.clientHeight / video.videoHeight);
    return Math.abs(video.clientWidth - scale * video.videoWidth);
  })).toBeLessThan(2);
  await first.screenshot({ path: info.outputPath('detached-display-fullscreen.png') });
  await first.getByRole('button', { name: '退出全屏' }).click();
  await navigation.getByRole('button', { name: '远程桌面', exact: true }).click();
  await second.close();
  await expect(open).toBeVisible();
  await screens.nth(0).click();
  await restore.click();
  await expect.poll(() => first.isClosed()).toBe(true);
  await expect(viewer.locator('.rd-workspace video')).toBeVisible();
  await expect.poll(() => host.evaluate(() => window.desktopTest.captures)).toBe(captures + 2);
  await expect.poll(rates).toMatchObject({ 'display-1': 30, 'display-2': 1 });
  await page.screenshot({ path: info.outputPath('display-restored.png') });
  await viewer.locator('.rd-window-close').click();
}
