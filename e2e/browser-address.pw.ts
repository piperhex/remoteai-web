import { expect, test, type Page } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { prepareAddressPages, verifyAddressDisplay } from '../../desktop/e2e/browser-address-checks';
import { samplePdf } from '../../desktop/e2e/preview-samples';

test.use({ hasTouch: true,
  launchOptions: testBrowserLaunchOptions({ args: ['--blink-settings=caretBrowsingEnabled=true'] }) });

function watchFileRequests(page: Page, name: string) {
  const requests: string[] = [];
  page.on('request', request => {
    if (request.url().includes(encodeURIComponent(name)) || request.url().includes('/search?')) {
      requests.push(request.url());
    }
  });
  return requests;
}

async function verifyMobileFileReturn(page: Page) {
  const address = page.getByLabel('页面地址', { exact: true });
  const previous = await address.inputValue();
  await address.fill('/storage/emulated/0/Download/next.pdf');
  await address.press('Enter');
  await expect(page.getByText('next.pdf', { exact: true })).toBeVisible();
  const edge = await page.locator('.browser-gesture-left').boundingBox();
  if (!edge) throw Error('Missing browser swipe area');
  const cdp = await page.context().newCDPSession(page);
  try {
    const y = edge.y + edge.height / 2;
    // Finish a deliberate swipe. A fling consumes the next tap to stop kinetic scrolling in Chromium.
    const end = Date.now() / 1000;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', timestamp: end - 0.32,
      touchPoints: [{ x: edge.x + 2, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', timestamp: end - 0.16,
      touchPoints: [{ x: edge.x + 130, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', timestamp: end, touchPoints: [] });
  } finally { await cdp.detach(); }
  await expect(address).toHaveValue(previous);
  const pdf = page.locator('.file-pdf-page[data-pdf-page="1"] canvas');
  await expect(pdf).toBeInViewport();
  const original = await pdf.elementHandle();
  await page.getByRole('button', { name: '浏览器设置', exact: true }).tap();
  const reload = page.getByRole('button', { name: '刷新', exact: true });
  await expect(reload).toBeVisible();
  await reload.tap();
  await expect(reload).toBeHidden();
  await expect.poll(() => original.evaluate(node => node.isConnected)).toBe(false);
  await expect(pdf).toBeInViewport();
  await expect(page.getByRole('button', { name: '选择文件', exact: true })).toHaveCount(0);
}

for (const entry of ['desktop-main', 'desktop-sidebar', 'mobile', 'mobile-dark']) {
  test('previews a pasted path only after selecting the matching file on ' + entry, async ({ page }, info) => {
    const name = '滴滴电子发票.pdf';
    const path = 'C:\\My Files\\' + name;
    const mobile = entry.startsWith('mobile');
    const sidebar = entry === 'desktop-sidebar';
    const enlarged = entry === 'mobile-dark';
    const input = sidebar ? '"' + path + '"' : path;
    const requests = watchFileRequests(page, name);
    await page.setViewportSize({ width: enlarged ? 360 : mobile ? 390 : sidebar ? 980 : 1440, height: 900 });
    const query = sidebar ? '?sidebar=1&dark=1&font=20' : enlarged ? '?dark=1&font=20' : '';
    await page.goto('e2e/web-browser-bookmarks-harness.html' + query, { waitUntil: 'domcontentloaded' });
    const address = page.getByLabel('页面地址', { exact: true });
    const capture = (state: string) => page.screenshot({
      path: info.outputPath('web-' + entry + '-' + state + '.png'), animations: 'disabled', caret: 'initial',
    });
    await address.focus();
    await page.keyboard.insertText(input);
    await expect(address).toHaveValue(input);
    await expect(address).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    await capture('path');
    await address.press('Enter');
    await expect(address).toHaveValue('file:///C:/My%20Files/' + encodeURIComponent(name));
    const select = page.getByRole('button', { name: '选择文件', exact: true });
    await expect(select).toBeVisible();
    const bookmarks = page.locator('.browser-bookmark-bar');
    await expect(bookmarks).toBeVisible({ visible: !mobile });
    if (mobile) {
      await expect(select).toHaveCSS('background-color', enlarged ? 'rgb(97, 214, 173)' : 'rgb(8, 121, 93)');
      await expect(select).toHaveCSS('color', enlarged ? 'rgb(18, 22, 20)' : 'rgb(255, 255, 255)');
    }
    await expect(select).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    await capture('choose');
    const file = page.locator('.pm-browser-feedback input[type="file"]');
    await file.setInputFiles({ name: 'other.pdf', mimeType: 'application/pdf', buffer: samplePdf() });
    await expect(page.getByRole('alert')).toContainText(name);
    await capture('wrong-file');
    await file.setInputFiles({ name, mimeType: 'application/pdf', buffer: samplePdf() });
    await expect(page.locator('.file-pdf-page[data-pdf-page="1"] canvas')).toBeInViewport();
    await expect(bookmarks).toBeVisible({ visible: !mobile });
    await capture('pdf');
    if (mobile) { await verifyMobileFileReturn(page); await capture('return-reload'); }
    await address.fill('\\\\server\\My Files\\' + name);
    await address.press('Enter');
    await expect(address).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert')).toContainText('文件路径');
    await expect(page.getByRole('alert')).toBeInViewport();
    await expect(bookmarks).toBeVisible({ visible: !mobile });
    await capture('invalid');
    expect(requests).toEqual([]);
  });
}

test('opens a pasted Chrome file URL using the file selected on this computer', async ({ page }, info) => {
  const name = '入库包装 页面 #1.html';
  const url = 'file:///C:/Downloads/' + encodeURIComponent(name);
  await page.goto('e2e/web-browser-bookmarks-harness.html');
  const address = page.getByLabel('页面地址', { exact: true });
  await address.fill(url);
  await address.press('Enter');
  await expect(page.getByRole('tab', { name, exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('web-desktop-select-file.png') });
  const choose = page.getByRole('button', { name: '选择文件', exact: true });
  const chooser = page.waitForEvent('filechooser');
  await choose.click();
  await (await chooser).setFiles({ name, mimeType: 'text/html', buffer: Buffer.from(
    '<meta charset="utf-8"><title>入库包装</title><main style="padding:32px;font:16px system-ui">' +
    '<h1>入库包装</h1><p>批次 20261202</p><button onclick="this.textContent=\'已核对\'">核对包装</button></main>') });
  const frame = page.frameLocator('.pm-browser-page:visible iframe');
  await frame.getByRole('button', { name: '核对包装' }).click();
  await expect(frame.getByRole('button', { name: '已核对' })).toBeVisible();
  await expect(address).toHaveValue(url);
  await page.screenshot({ path: info.outputPath('web-desktop-file-open.png') });
  await page.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(frame.getByRole('button', { name: '核对包装' })).toBeVisible();
  await address.fill('file:///C:/Downloads/next.html');
  await address.press('Enter');
  await expect(choose).toBeVisible();
  await page.getByRole('button', { name: '后退', exact: true }).click();
  await expect(address).toHaveValue(url);
  await expect(frame.getByRole('heading', { name: '入库包装' })).toBeVisible();
});

for (const entry of ['desktop-main', 'desktop-sidebar', 'mobile']) for (const enlarged of [false, true]) {
  const mobile = entry === 'mobile';
  const label = `web-${entry}-${enlarged ? 'dark-20px-narrow' : 'light-14px'}`;
  test(label, async ({ page }, info) => {
    await page.setViewportSize({ width: mobile ? (enlarged ? 360 : 390) : (enlarged ? 900 : 1440), height: 900 });
    await prepareAddressPages(page);
    const query = `${entry.endsWith('sidebar') ? 'sidebar=1&' : ''}${enlarged ? 'dark=1&font=20' : ''}`;
    await page.goto(`e2e/web-browser-bookmarks-harness.html?${query}`, { waitUntil: 'domcontentloaded' });
    await verifyAddressDisplay({ page, info, label, mobile });
    await expect(page.locator('.browser-bookmark-bar')).toBeVisible();
  });
}
