import { expect, test, type Page } from '@playwright/test';

async function openUpdate(page: Page, mode = '') {
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto(`./e2e/gui-update-harness.html?mode=${mode}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: '打开头像菜单', exact: true }).click();
  await page.getByRole('button', { name: '更新 Codex GUI', exact: true }).click();
  await expect(page.getByText('我的电脑', { exact: true })).toBeVisible();
}
async function operations(page: Page): Promise<{ operation: string; watchId?: string }[]> {
  return JSON.parse(await page.getByTestId('operations').textContent() ?? '[]');
}
async function installs(page: Page) {
  return (await operations(page)).filter(value => value.operation === 'guiCliInstall');
}
async function finishInstallation(page: Page) {
  await expect(page.getByRole('progressbar')).toHaveAttribute('value', '50');
  await page.evaluate(() => window.dispatchEvent(new Event('finish-installation')));
  await expect(page.getByRole('status')).toHaveText('Codex GUI 已是最新版本。');
  expect((await operations(page)).filter(value => value.operation === 'guiCliStatus')).toHaveLength(0);
}

test('avatar update checks, confirms and follows installation on the selected computer', async ({ page }, info) => {
  await page.clock.install();
  await openUpdate(page);
  await expect(page.getByText('v0.155.0', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查更新', exact: true }).click();
  await expect(page.getByRole('button', { name: '正在检查更新…', exact: true })).toBeDisabled();
  await expect(page.getByText('v0.156.0', { exact: true })).toBeVisible();
  expect((await page.locator('.desktop-version').boundingBox())!.width).toBeLessThanOrEqual(400);
  await page.screenshot({ path: info.outputPath('gui-update.png'), animations: 'disabled' });
  await page.getByRole('button', { name: '安装更新', exact: true }).click();
  expect(await installs(page)).toHaveLength(0);
  await page.getByRole('button', { name: '暂不安装', exact: true }).click();
  expect(await installs(page)).toHaveLength(0);
  await page.getByRole('button', { name: '安装更新', exact: true }).click();
  await page.getByRole('button', { name: '确认安装', exact: true }).click();
  await expect(page.getByRole('progressbar')).toHaveAttribute('value', '50');
  await expect(page.getByRole('button', { name: '检查更新', exact: true })).toBeDisabled();
  const pending = await operations(page);
  await page.clock.fastForward(120_000);
  expect(await operations(page)).toEqual(pending);
  await page.screenshot({ path: info.outputPath('gui-update-progress.png'), animations: 'disabled' });
  await finishInstallation(page);
  expect(await installs(page)).toHaveLength(1);
  await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeDisabled();
});

test('explains a pinned CLI and keeps mobile update actions disabled', async ({ page }, info) => {
  await openUpdate(page, 'pinned');
  await expect(page.getByText('v0.155.0', { exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('版本已固定');
  await expect(page.getByRole('button', { name: '检查更新', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeDisabled();
  const back = page.getByRole('button', { name: '返回上一层', exact: true });
  await back.click({ trial: true });
  await expect(page.locator('.desktop-version')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.chat-gui-update')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: info.outputPath('gui-update-pinned.png'), animations: 'disabled', caret: 'initial' });
  if (info.project.name === 'mobile') {
    const sheet = page.locator('.mobile-popup.chat-gui-update');
    const label = await sheet.locator('dt').boundingBox();
    const version = await sheet.locator('dd').boundingBox();
    expect(version!.x).toBeCloseTo(label!.x);
    expect(version!.y).toBeGreaterThan(label!.y + label!.height);
    await page.evaluate(() => document.documentElement.style.setProperty('--app-font-scale', '1.3'));
    await expect(sheet.locator('dd')).toHaveCSS('font-size', '20.8px');
    await expect(sheet.getByRole('status')).toBeInViewport({ ratio: 1 });
    expect(await sheet.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.screenshot({
      path: info.outputPath('gui-update-pinned-large.png'), animations: 'disabled', caret: 'initial',
    });
  }
  await back.click();
  await expect(page.getByRole('button', { name: '更新 Codex GUI', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('gui-update-back.png'), animations: 'disabled', caret: 'initial' });
  expect(await installs(page)).toHaveLength(0);
});

for (const mode of ['offline', 'running', 'unsupported']) {
  test(`blocks unsafe or unnecessary installation: ${mode}`, async ({ page }) => {
    await openUpdate(page, mode);
    const check = page.getByRole('button', { name: '检查更新', exact: true });
    if (mode === 'offline') await expect(check).toBeDisabled();
    else await check.click();
    if (mode === 'unsupported') await expect(page.getByRole('alert')).toBeVisible();
    if (mode === 'running') await expect(page.getByRole('status')).toContainText('请等任务完成');
    await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeDisabled();
    expect(await installs(page)).toHaveLength(0);
  });
}

test('keeps the pushed result while idle and only checks again on demand', async ({ page }, info) => {
  await page.clock.install();
  await openUpdate(page, 'latest');
  await expect(page.getByRole('status')).toHaveText('点击“检查更新”查看是否有新版本。');
  await page.getByRole('button', { name: '检查更新', exact: true }).click();
  await expect(page.getByRole('button', { name: '正在检查更新…', exact: true })).toBeDisabled();
  await expect(page.getByRole('status')).toHaveText('Codex GUI 已是最新版本。');
  await expect(page.getByRole('button', { name: '已是最新', exact: true })).toBeEnabled();
  const requests = await operations(page);
  expect(requests.map(value => value.operation)).toEqual([
    'guiToolWatch', 'guiCliRelease', 'guiToolUnwatch', 'guiToolWatch',
  ]);
  expect(requests[2].watchId).toBe(requests[0].watchId);
  expect(requests[3].watchId).not.toBe(requests[0].watchId);
  await page.clock.fastForward(120_000);
  expect(await operations(page)).toEqual(requests);
  await expect(page.getByRole('status')).toHaveText('Codex GUI 已是最新版本。');
  await expect(page.getByText('可用版本', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeDisabled();
  expect((await page.locator('.desktop-version').boundingBox())!.width).toBeLessThanOrEqual(400);
  await page.screenshot({ path: info.outputPath('gui-update-latest.png'), animations: 'disabled' });
  await page.getByRole('button', { name: '已是最新', exact: true }).click();
  await page.clock.runFor(500);
  await expect(page.getByRole('button', { name: '已是最新', exact: true })).toBeEnabled();
  expect(await installs(page)).toHaveLength(0);
  await page.getByRole('button', { name: '返回上一层', exact: true }).click();
  const closed = await operations(page);
  expect(closed.filter(value => value.operation === 'guiCliRelease')).toHaveLength(2);
  expect(closed.filter(value => value.operation === 'guiCliStatus')).toHaveLength(0);
  expect(closed.filter(value => value.operation === 'guiToolUnwatch').map(value => value.watchId))
    .toEqual(closed.filter(value => value.operation === 'guiToolWatch').map(value => value.watchId));
});

test('reads a legacy host once without starting a status timer', async ({ page }) => {
  await page.clock.install();
  await openUpdate(page, 'legacy');
  await expect(page.getByText('v0.155.0', { exact: true })).toBeVisible();
  await page.clock.fastForward(120_000);
  expect(await operations(page)).toEqual([{ operation: 'guiCliStatus' }]);
});

test('shows computer refusal and permits a confirmed retry', async ({ page }) => {
  await openUpdate(page, 'failure');
  await page.getByRole('button', { name: '检查更新', exact: true }).click();
  await page.getByRole('button', { name: '安装更新', exact: true }).click();
  await page.getByRole('button', { name: '确认安装', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('请等任务完成');
  await page.getByRole('button', { name: '安装更新', exact: true }).click();
  await page.getByRole('button', { name: '确认安装', exact: true }).click();
  await finishInstallation(page);
  expect(await installs(page)).toHaveLength(2);
});
