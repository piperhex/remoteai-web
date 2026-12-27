import { expect, test, type Locator, type Page } from '@playwright/test';

async function swipeToLastTool(toolbar: Locator) {
  const box = (await toolbar.boundingBox())!;
  const page = toolbar.page();
  const session = await page.context().newCDPSession(page);
  const point = (fraction: number) => ({ x: box.x + box.width * fraction, y: box.y + box.height / 2 });
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(.95)] });
    for (let step = 1; step <= 9; step++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(.95 - step / 10)] });
    }
    // Hold the finger still before lifting so the next tap doesn't just stop a fling.
    await page.waitForTimeout(150);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}

async function mockGallery(page: Page) {
  const sources = ['C:/images/first.png', 'C:/images/second.png', 'C:/images/third.png'];
  const images = await page.evaluate(() => ['#164f49', '#1b4561', '#55417d'].map((color, index) => {
    const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1080;
    const context = canvas.getContext('2d')!;
    context.fillStyle = color; context.fillRect(0, 0, 720, 1080);
    context.strokeStyle = '#fff'; context.strokeRect(40, 40, 640, 1000);
    context.fillStyle = '#fff'; context.font = '54px sans-serif';
    context.fillText(`Image ${index + 1} / 3`, 86, 200);
    context.font = '25px sans-serif'; context.fillText('Remote AI - mobile preview', 86, 250);
    context.fillStyle = '#ffffff22';
    for (let row = 0; row < 3; row++) context.fillRect(86, 360 + row * 190, 548, 140);
    return canvas.toDataURL();
  }));
  await page.route('**/image-navigation-fixture', route => route.fulfill({ json: [{ id: 'turn',
    status: 'completed', items: [{ id: 'sent', type: 'userMessage', status: 'completed',
      content: [{ type: 'localImage', path: sources[0] }] },
    { id: 'reply', type: 'agentMessage', status: 'completed',
      text: `![Image 2](${sources[1]})\n\n![Image 3](${sources[2]})` }] }] }));
  await page.route('**/image-navigation-image', route => route.fulfill({
    json: { url: images[sources.indexOf(route.request().postData()!)] },
  }));
  return images;
}

async function checkOriginalPlacement(original: Locator, toolbar: Locator) {
  const page = toolbar.page();
  await expect(page.getByRole('button', { name: '查看原图', exact: true })).toHaveCount(0);
  await expect(toolbar.getByRole('button').first()).toHaveText('原图');
  await expect(original).toBeInViewport({ ratio: 1 });
  const button = (await original.boundingBox())!;
  expect(button.width).toBeGreaterThanOrEqual(44);
  expect(button.height).toBeGreaterThanOrEqual(44);
  expect(button.y + button.height).toBeGreaterThan(page.viewportSize()!.height - 48);
  expect((await page.locator('.cs-image-download').boundingBox())!.y).toBeLessThan(48);
  const zoom = (await page.locator('.cs-image-toolbar').boundingBox())!;
  expect(zoom.y + zoom.height).toBeLessThanOrEqual(button.y);
}

async function checkOfflineLabels(toolbar: Locator) {
  const page = toolbar.page();
  await page.context().setOffline(true);
  for (const [locale, label] of Object.entries({ en: 'Original', ja: '原画像', ru: 'Оригинал', invalid: '原图' })) {
    await page.evaluate(language => {
      const key = 'codex-switch.web.language.v1';
      localStorage.setItem(key, language);
      window.dispatchEvent(new StorageEvent('storage', { key }));
    }, locale);
    await expect(toolbar.locator('.cs-image-original')).toHaveText(label);
  }
}

for (const settings of [
  { width: 390, height: 844, dark: false, font: 14 },
  { width: 320, height: 740, dark: true, font: 24 },
  { width: 844, height: 390, dark: false, font: 14 },
]) {
  test(`mobile web ${settings.width}x${settings.height} font ${settings.font}`, async ({ page }, info) => {
    await page.setViewportSize(settings);
    await page.addInitScript(size => {
      localStorage.setItem('codex-switch:global-font-size', String(size));
    }, settings.font);
    const images = await mockGallery(page);
    await page.goto(`e2e/mobile-image-navigation-harness.html${settings.dark ? '?dark' : ''}`);
    await page.getByRole('button', { name: '放大查看：Image 3', exact: true }).tap();
    const image = page.locator('.cs-image-stage img');
    const toolbar = page.locator('.cs-image-ai-tools');
    const original = toolbar.getByRole('button', { name: '原图', exact: true });
    const previous = page.locator('.cs-image-previous');
    const next = page.locator('.cs-image-next');
    await expect(image).toHaveAttribute('src', images[2]);
    await expect(next).toBeDisabled();
    await checkOriginalPlacement(original, toolbar);
    for (const arrow of [previous, next]) {
      const box = (await arrow.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(settings.width);
      expect(Math.abs(box.y + box.height / 2 - settings.height / 2)).toBeLessThan(1);
    }
    await page.screenshot({ path: info.outputPath('web-mobile-last.png') });
    await previous.tap();
    await expect(image).toHaveAttribute('src', images[1]);
    await expect(previous).toBeEnabled(); await expect(next).toBeEnabled();
    await page.screenshot({ path: info.outputPath('web-mobile-middle.png') });
    await previous.tap();
    await expect(image).toHaveAttribute('src', images[0]);
    await expect(previous).toBeDisabled();
    await page.screenshot({ path: info.outputPath('web-mobile-first.png') });
    await next.tap();
    await expect(image).toHaveAttribute('src', images[1]);
    await original.tap();
    await expect(page.locator('.cs-image-original')).toHaveCount(0);
    await expect(page.locator('.cs-image-status')).toHaveCount(0);
    await expect(toolbar.getByRole('button').first()).toHaveText('标注');
    await page.screenshot({ path: info.outputPath('web-mobile-original-loaded.png') });
    await next.tap();
    await expect(image).toHaveAttribute('src', images[2]);
    await expect(original).toBeInViewport({ ratio: 1 });
    const lastTool = toolbar.getByRole('button', { name: '调整大小', exact: true });
    if (settings.width === 320) await swipeToLastTool(toolbar);
    await expect(lastTool).toBeInViewport({ ratio: 1 });
    if (settings.width === 320) await page.screenshot({ path: info.outputPath('web-mobile-tools-end.png') });
    if (settings.width === 390) await checkOfflineLabels(toolbar);
    await page.locator('.cs-image-close').tap();
    await expect(page.locator('.cs-image-viewer')).toHaveCount(0);
    await expect(page.getByLabel('draft')).toHaveValue('Keep this draft');
  });
}
