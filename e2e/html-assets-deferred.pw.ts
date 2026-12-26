import { expect, test } from '@playwright/test';

const path = '/review/index.html';
const image = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"></svg>';
const asset = (text: string, mime: string) => ({ data: Buffer.from(text).toString('base64'), mime });
const assets = {
  '/review/image.svg': asset(image, 'image/svg+xml'),
  '/review/styles/page.css': asset('@import "theme.css"; h1{color:rgb(17,119,85)}', 'text/css'),
  '/review/styles/theme.css': asset('.background{background-image:url(../stalled.png)}', 'text/css'),
};

test('inline, embedded and imported CSS images do not hold the document behind a stalled transfer', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(fixture => Object.assign(window, { htmlFixture: fixture }), {
    path, assets, stalledPath: '/review/stalled.png',
    text: '<link rel="stylesheet" href="styles/page.css"><style>.ready{background-image:url(image.svg)}</style>'
      + '<h1>Report ready</h1><div class="background">Imported background</div>'
      + '<div class="ready" style="width:120px;height:80px">Ready background</div>'
      + '<div id="edited" style="background-image:url(stalled.png)">Inline background</div>'
      + '<button onclick="document.querySelector(\'#edited\').style.backgroundImage=\'none\'">Edit style</button>',
  });
  await page.goto('e2e/html-assets-harness.html');
  const frame = page.frameLocator('iframe');
  await expect(frame.getByRole('heading')).toHaveCSS('color', 'rgb(17, 119, 85)');
  await expect(frame.locator('.ready')).toHaveCSS('background-image', /data:image\/svg\+xml;base64/);
  await frame.getByRole('button', { name: 'Edit style' }).click();
  await page.clock.fastForward(31_000);
  await expect(page.getByRole('status')).toContainText('部分图片');
  await expect(frame.locator('.background')).toHaveCSS('background-image', 'url("data:,")');
  await expect(frame.locator('#edited')).toHaveCSS('background-image', 'none');
});

test('load handlers run once with decoded image dimensions without resetting early interactions', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(fixture => Object.assign(window, { htmlFixture: fixture }), {
    path, assets, stalledPath: '/review/stalled.png',
    text: '<img id="image" src="image.svg"><img src="stalled.png"><output id="result"></output>'
      + '<button onclick="this.textContent=\'Clicked\'">Compare</button>'
      + '<script>window.loadCount=0;window.onload=()=>{window.loadCount++;'
      + 'document.querySelector("#result").textContent=String(document.querySelector("#image").naturalWidth)};'
      + 'window.addEventListener("load",()=>{document.body.dataset.loads=String(window.loadCount)});</script>',
  });
  await page.goto('e2e/html-assets-harness.html');
  const frame = page.frameLocator('iframe');
  await expect.poll(() => frame.locator('#image').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(120);
  await expect(frame.locator('#result')).toHaveText('');
  await frame.getByRole('button', { name: 'Compare' }).click();
  await page.clock.fastForward(31_000);
  await expect(frame.locator('#result')).toHaveText('120');
  await expect(frame.locator('body')).toHaveAttribute('data-loads', '1');
  await expect(frame.getByRole('button', { name: 'Clicked' })).toBeVisible();
});

test('a 200-image report stays browsable while a file stalls and after opening an original', async ({ page }, info) => {
  const paths = Array.from({ length: 200 }, (_, i) => `/review/${i}.svg`);
  const text = '<h1>Report</h1>' + paths.map((_, i) => `<a href="${i}.svg">`
    + `<img width="120" height="80" src="${i}.svg" alt="Photo ${i}"></a>`).join('');
  await page.clock.install();
  await page.addInitScript(fixture => Object.assign(window, { htmlFixture: fixture }), {
    path, text, stalledPath: paths[0],
    assets: Object.fromEntries(paths.map(file => [file, asset(image, 'image/svg+xml')])),
  });
  await page.goto('e2e/html-assets-harness.html?drawer');
  await page.getByRole('button', { name: 'Open report' }).click();
  if (info.project.name === 'mobile') await expect(page.locator('.browser-main-page')).toBeVisible();
  const frame = page.frameLocator('.chat-html-frame');
  await expect(frame.getByRole('heading', { name: 'Report' })).toBeVisible();
  await expect(frame.locator('img[aria-busy]')).toHaveCount(1, { timeout: 15_000 });
  await expect(frame.getByAltText('Photo 0', { exact: true })).toHaveAttribute('aria-busy', 'true');
  const last = frame.getByAltText('Photo 199');
  await last.scrollIntoViewIfNeeded();
  const position = await last.evaluate(() => window.scrollY);
  expect(position).toBeGreaterThan(0);
  await last.click();
  if (info.project.name === 'mobile') {
    const viewer = page.getByRole('dialog', { name: 'Photo 199' });
    await expect(viewer.locator('img')).toHaveAttribute('src', /^blob:/);
    await viewer.getByRole('button', { name: '关闭图片' }).click();
  } else {
    await expect(page.locator('.browser-image-preview img')).toHaveAttribute('alt', '199.svg');
    await page.getByRole('button', { name: '后退', exact: true }).click();
  }
  await expect(last).toBeVisible();
  expect(await last.evaluate(() => window.scrollY)).toBe(position);
  await page.clock.fastForward(31_000);
  await expect(frame.locator('img[aria-busy]')).toHaveCount(0);
  expect(await frame.locator('img').evaluateAll(images =>
    images.filter(image => (image as HTMLImageElement).naturalWidth === 120).length)).toBe(199);
  const reads = await page.evaluate(() => (window as unknown as { assetReads: string[] }).assetReads);
  expect(reads).toHaveLength(paths.length + 1);
  expect(new Set(reads)).toEqual(new Set(paths));
  expect(reads.filter(file => file === paths.at(-1))).toHaveLength(2);

  const source = page.getByRole('button', { name: '源码', exact: true });
  await expect(source).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await source.click();
  const code = page.locator('.chat-html-preview pre code');
  await expect(code).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await expect(code.locator('span')).toHaveCount(1);
  const more = page.getByRole('button', { name: '显示更多内容', exact: true });
  for (let i = 0; i < 3 && await more.isVisible(); i++) await more.click();
  expect(await code.textContent()).toBe(text);
});
