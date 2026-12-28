import { expect, test, type Page } from '@playwright/test';
import type {} from './downloads-harness';

async function startWebsiteDownload(page: Page, dark: boolean, mobile: boolean) {
  if (dark && !mobile) await page.setViewportSize({ width: 980, height: 800 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(dark => {
    localStorage.setItem('codex-switch:global-font-size', dark ? '20' : '14');
    localStorage.setItem('codex-switch.web.theme.v1', dark ? 'dark' : 'light');
  }, dark);
  await page.goto('e2e/downloads-harness.html?website');
  await expect(page.getByRole('button', { name: '当前项目', exact: true })).toBeVisible();
  const url = new URL('/file?part=1%2B2&part=3', page.url()).href;
  const block = 1024 * 1024;
  await page.route(url, route => route.fulfill({ body: Buffer.alloc(2 * block) }));
  await page.evaluate(({ url, block }) => {
    // Hold the first response halfway through a real transfer. Resume uses the complete routed response.
    const fetch = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      if (String(input) !== url) return fetch(input, options);
      window.fetch = fetch;
      const body = new ReadableStream({ start(controller) {
        controller.enqueue(new Uint8Array(block));
        options?.signal?.addEventListener('abort', () => controller.error(options.signal?.reason), { once: true });
      } });
      return new Response(body, { headers: { 'Content-Length': String(2 * block) } });
    };
    return window.downloadFixture.website(url + '#page=2');
  }, { url, block });
  return url;
}

for (const dark of [false, true]) test(`copy a download link after reload, dark=${dark}`, async ({ page }, info) => {
  const mobile = info.project.name === 'mobile';
  const url = await startWebsiteDownload(page, dark, mobile);
  const card = page.getByRole('article', { name: '下载示例.zip' });
  const menu = card.getByRole('button', { name: '文件操作：下载示例.zip' });
  const copy = mobile ? card.getByRole('button', { name: '复制链接' }) : page.getByRole('menuitem', { name: '复制链接' });
  const capture = (name: string) => page.screenshot({
    path: info.outputPath(`web-${info.project.name}-${dark ? 'dark' : 'light'}-${name}.png`),
    animations: 'disabled', caret: 'initial',
  });
  const verifyCopy = async (state: string) => {
    if (!mobile) await menu.click();
    await expect(copy).toBeVisible();
    if (!mobile) await expect(page.locator('.dw-task-menu:visible')).toHaveCSS('opacity', '1');
    await capture(state);
    await copy.click();
    await expect(page.getByText('已复制链接', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
    await expect(card.locator('input:checked')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await expect(card.getByRole('progressbar')).toHaveAttribute('value', '50');
  await verifyCopy('active');
  await card.getByRole('button', { name: '暂停', exact: true }).click();
  await expect(card).toContainText('已暂停');
  await verifyCopy('paused');
  await expect(card).toContainText('已暂停');
  await card.getByRole('button', { name: '继续下载', exact: true }).click();
  await expect(card).toContainText('文件已就绪');
  await page.reload();
  await expect(card).toContainText('文件已就绪');
  await page.context().setOffline(true);
  await verifyCopy('ready');
  await capture('copied');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    document.execCommand = () => false;
  });
  if (!mobile) await menu.click();
  await copy.click();
  await expect(page.getByText('复制失败，请重试', { exact: true })).toBeVisible();
  await capture('copy-error');
  await expect(card).toContainText('文件已就绪');
  await page.evaluate(() => window.downloadFixture.setLanguage('en'));
  if (!mobile) await card.locator('.dw-icon-button').click();
  await expect(page.getByText('Copy link', { exact: true })).toBeVisible();
});

test('only PC widths show the new workspace and filtering keeps mobile downloads intact', async ({ page }, info) => {
  await page.goto('e2e/downloads-harness.html');
  await page.evaluate(() => { window.downloadFixture.delay = 0; window.downloadFixture.size = 512; });
  await page.getByRole('button', { name: '当前项目', exact: true }).click();
  for (const name of ['sample.md', 'sample.bin', 'empty.txt']) {
    await page.getByRole('button', { name: `下载：${name}`, exact: true }).click();
  }
  await page.getByRole('button', { name: '下载列表', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  if (info.project.name === 'mobile') {
    await expect(page.locator('.download-workspace')).toHaveCount(0);
    await expect(page.locator('.download-card.is-selectable')).toHaveCount(3);
    await page.screenshot({ path: '../../.codex-tmp/download-workspace-mobile-unchanged.png', fullPage: true });
    return;
  }
  await expect(page.locator('.dw-ready-row')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '在资源管理器中打开', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '保存到设备', exact: true })).toHaveCount(3);
  await page.getByRole('searchbox').fill('sample.MD');
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByRole('checkbox', { name: '全选', exact: true }).check();
  await expect(page.getByRole('button', { name: '批量删除（1）', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '清除搜索', exact: true }).click();
  await expect(page.getByRole('button', { name: '批量删除', exact: true })).toBeDisabled();
  await page.getByRole('combobox').selectOption('size');
  await expect(page.locator('.dw-ready-row').last()).toHaveAttribute('aria-label', 'empty.txt');
  await page.getByRole('button', { name: '完成管理', exact: true }).click();
  await page.screenshot({ path: '../../.codex-tmp/download-workspace-web.png', fullPage: true });
  await page.setViewportSize({ width: 860, height: 900 });
  await expect(page.locator('.download-workspace')).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.setViewportSize({ width: 861, height: 900 });
  await expect(page.locator('.dw-ready-row')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('PC retry status shows the real attempt and allows immediate retry', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await page.goto('e2e/downloads-harness.html');
  await page.clock.install();
  await page.evaluate(() => {
    localStorage.setItem('remoteai:downloads:retry-settings', JSON.stringify({ maxRetries: 5, intervalSeconds: 30 }));
    window.downloadFixture.openFailures = 1; window.downloadFixture.size = 512; window.downloadFixture.delay = 0;
  });
  await page.getByRole('button', { name: '当前项目', exact: true }).click();
  await page.getByRole('button', { name: '下载：sample.md', exact: true }).click();
  await page.getByRole('button', { name: '下载列表', exact: true }).click();
  const task = page.getByRole('article', { name: 'sample.md', exact: true });
  await expect(task).toContainText('等待重试');
  await expect(task).toContainText('自动重试 1 / 5');
  await task.getByRole('button', { name: '重试', exact: true }).click();
  await page.clock.runFor(50);
  await expect(task).toContainText('文件已就绪');
  expect(await page.evaluate(() => window.downloadFixture.opens)).toBe(2);
});
