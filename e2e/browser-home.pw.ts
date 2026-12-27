import { expect, test, type Page } from '@playwright/test';

async function swipe(page: Page, side: 'left' | 'right') {
  const bounds = (await page.locator(`.browser-gesture-${side}:visible`).boundingBox())!;
  const start = side === 'left' ? bounds.x + 3 : bounds.x + bounds.width - 3;
  const y = bounds.y + 150;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start, y }] });
  for (let step = 1; step <= 5; step++) await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: start + (side === 'left' ? 1 : -1) * step * 25, y }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

for (const enlarged of [false, true]) test(`mobile home retains pages and supports edge navigation ${enlarged}`,
  async ({ page }, info) => {
    await page.setViewportSize({ width: enlarged ? 360 : 390, height: 844 });
    await page.addInitScript(enlarged => {
      localStorage.setItem('codex-switch.web.theme.v1', enlarged ? 'dark' : 'light');
      localStorage.setItem('codex-switch:global-font-size', enlarged ? '20' : '14');
    }, enlarged);
    await page.route('**/preview-site/page', route => route.fulfill({ contentType: 'text/html',
      body: '<h1>Website preview</h1><input aria-label="draft" value="original">' }));
    await page.goto('e2e/mobile-chat-browser-harness.html');
    const browser = page.locator('.browser-main-page');
    const home = browser.locator('.pm-browser-page:visible .browser-home');
    const prefix = `web-mobile-${enlarged ? 'dark-20px' : 'light-14px'}`;
    await page.locator('nav').getByRole('button', { name: '浏览器', exact: true }).click();
    await expect(home).toBeVisible();
    await expect(home.locator('header, .lucide-house')).toHaveCount(0);
    await expect(home).not.toContainText('浏览器首页');
    await expect(home).not.toContainText('在上方搜索或输入网址');
    await expect(home).toContainText('打开喜欢的网页后');
    await expect(home).toContainText('手机网页暂不支持本地端口映射');
    expect(await home.evaluate(element => getComputedStyle(element).color))
      .toBe(await browser.evaluate(element => getComputedStyle(element).color));
    await expect(browser.getByRole('button', { name: /^(后退|前进)$/ })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`${prefix}-home-empty.png`) });
    await page.locator('nav').getByRole('button', { name: '聊天', exact: true }).click();
    await page.getByRole('link', { name: '网页链接', exact: true }).click();
    const frame = browser.locator('.pm-browser-page:visible iframe');
    await frame.contentFrame().getByRole('textbox').fill('retained draft');
    await browser.getByRole('button', { name: '浏览器设置', exact: true }).click();
    await page.getByRole('button', { name: '添加书签', exact: true }).click();
    await browser.getByRole('button', { name: '浏览器设置', exact: true }).click();
    await expect(page.locator('.browser-bookmark-settings-popup')).toBeHidden();
    await browser.getByRole('button', { name: '浏览器首页', exact: true }).click();
    await expect(home.getByRole('button', { name: /page.*127|page.*localhost/ })).toBeVisible();
    await expect(browser.locator('.pm-browser-page')).toHaveCount(2);
    await page.screenshot({ path: info.outputPath(`${prefix}-home-bookmarks.png`) });
    await swipe(page, 'left');
    await expect(frame.contentFrame().getByRole('textbox')).toHaveValue('retained draft');
    await swipe(page, 'left'); await expect(home).toBeVisible();
    await swipe(page, 'right'); await expect(browser).toBeHidden();
    await page.screenshot({ path: info.outputPath(`${prefix}-left-swipe-exit.png`) });
    await page.locator('nav').getByRole('button', { name: '浏览器', exact: true }).click();
    await home.locator('.browser-home-link').click();
    await expect(frame.contentFrame().getByRole('textbox')).toHaveValue('retained draft');
    await browser.getByRole('button', { name: '新标签页', exact: true }).click();
    await expect(home).toBeVisible();
    await expect(browser.locator('.pm-browser-page')).toHaveCount(3);
    await swipe(page, 'left'); await expect(browser).toBeHidden();
  });

async function checkHomeControls(page: Page) {
  const browser = page.locator('.browser-main-page');
  const home = browser.locator('.pm-browser-page:visible .browser-home');
  const width = await home.evaluate(el => el.clientWidth);
  await browser.getByRole('button', { name: /管理标签页/ }).tap();
  await expect(browser.locator('.browser-tab-grid')).toBeVisible();
  expect(await home.evaluate(el => el.clientWidth)).toBe(width);
  expect((await home.boundingBox())!.width).toBeLessThan(width / 2);
  await browser.locator('.browser-tab-select:visible').tap();
  const settings = browser.getByRole('button', { name: '浏览器设置', exact: true });
  const menu = page.locator('.browser-bookmark-settings-popup');
  await settings.tap();
  const all = menu.getByRole('button', { name: '所有书签', exact: true });
  await all.scrollIntoViewIfNeeded();
  await expect(all.getByText('所有书签')).toBeInViewport({ ratio: 1 });
  expect(await menu.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await settings.tap();
  await expect(menu).toBeHidden();
  await settings.tap();
  await menu.getByRole('button', { name: '全屏展示', exact: true }).tap();
  const more = browser.getByRole('button', { name: '更多操作', exact: true });
  await expect(more).toBeVisible();
  const arrow = await home.locator('.browser-home-heading svg').boundingBox();
  expect(arrow!.x + arrow!.width).toBeLessThan((await more.boundingBox())!.x);
  await more.tap();
  await browser.getByRole('menuitem', { name: '退出全屏', exact: true }).tap();
}

for (const { width, font, columns } of [
  { width: 393, font: 14, columns: 4 },
  { width: 360, font: 18, columns: 3 },
  { width: 320, font: 24, columns: 2 },
]) test(`bookmark shortcuts leave room for mappings at ${width}px and ${font}px text`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 800 });
  await page.addInitScript(font => {
    localStorage.setItem('codex-switch.web.theme.v1', font === 18 ? 'dark' : 'light');
    localStorage.setItem('codex-switch:global-font-size', String(font));
    const titles = ['百度', 'chatgpt.com', '项目文档', 'Remote AI Admin', 'remoteai', '设计资源', '开发手册',
      '特别长的中文书签名称用来验证换行', '项目周报', '最后一个书签'];
    const entries = titles.map((title, position) => ({
      id: String(position), kind: 'link', title, url: `${location.origin}/saved/${position}`,
      parentId: position === 0 ? 'folder' : '', position,
    }));
    entries.unshift({ id: 'folder', kind: 'folder', title: '收藏夹', url: '', position: 0, parentId: '' });
    localStorage.setItem('remoteai:browser-bookmarks:chat-browser-fixture',
      JSON.stringify({ document: { revision: 1, entries } }));
  }, font);
  await page.route('**/saved/*', route => route.fulfill({ contentType: 'text/html', body: '<h1>Saved page</h1>' }));
  await page.goto('e2e/mobile-chat-browser-harness.html');
  await page.locator('nav').getByRole('button', { name: '浏览器', exact: true }).tap();
  const home = page.locator('.pm-browser-page:visible .browser-home');
  const shortcuts = home.locator('.browser-home-link');
  await expect(shortcuts).toHaveCount(columns * 2);
  await expect(shortcuts.first()).toHaveAccessibleName(/百度 .*\/saved\/0/);
  await expect(home).not.toContainText('/saved/');
  await expect(home.getByRole('heading', { name: '端口映射' })).toBeInViewport({ ratio: 1 });
  const layout = await shortcuts.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
  expect(new Set(layout).size).toBe(2);
  expect(await home.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  await page.screenshot({ path: info.outputPath(`web-${width}-font${font}-shortcuts.png`), animations: 'disabled' });
  await checkHomeControls(page);
  await home.getByRole('button', { name: '所有书签', exact: true }).tap();
  const drawer = page.locator('.browser-bookmark-drawer');
  await expect(drawer.locator('.browser-bookmark-list')).toBeVisible();
  expect(await drawer.locator('.ant-drawer-body').evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
  await expect(drawer.getByRole('status')).toBeInViewport({ ratio: 1 });
  await drawer.getByRole('textbox', { name: '搜索书签' }).fill('最后');
  await drawer.getByRole('button', { name: /最后一个书签/ }).tap();
  await expect(page.locator('.pm-browser-page:visible iframe').contentFrame().getByRole('heading'))
    .toHaveText('Saved page');
});
