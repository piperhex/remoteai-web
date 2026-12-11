import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';

const TITLES = ['使用指南', '项目概览 · Remote AI', '帮助中心与常见问题'];

async function prepare(page: Page, entry: string) {
  await page.context().route('**/tab-sorting/*', route => {
    const title = TITLES[Number(new URL(route.request().url()).pathname.split('/').at(-1))];
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body:
      `<title>${title}</title><main style="padding:32px;font:16px system-ui"><h1>${title}</h1>
      <label>草稿 <input aria-label="草稿"></label></main>` });
  });
  await page.goto(entry, { waitUntil: 'domcontentloaded' });
  const browser = page.locator('.browser-main-page');
  const tabs = browser.getByRole('tab');
  const add = browser.getByRole('button', { name: '新标签页', exact: true });
  for (let index = 0; index < TITLES.length; index++) {
    if (index) await add.click();
    const address = browser.getByRole('combobox');
    await address.fill(new URL(`/tab-sorting/${index}`, page.url()).href); await address.press('Enter');
    await expect(tabs.nth(index)).toHaveText(TITLES[index]);
    await browser.locator('.pm-browser-page:visible iframe').contentFrame().getByRole('textbox').fill(`draft-${index}`);
  }
  return { browser, tabs, add, strip: browser.getByRole('tablist') };
}

async function startDrag(page: Page, source: Locator, target: Locator, after = false) {
  const from = await source.boundingBox(), to = await target.boundingBox();
  if (!from || !to) throw new Error('Missing tab drag bounds');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + (after ? to.width - 2 : 2), to.y + to.height / 2, { steps: 8 });
}

export async function dockTabAtEnd(page: Page, popup: Page, titlebar: Locator, info: TestInfo) {
  const target = await titlebar.boundingBox();
  const source = await popup.getByRole('tab').boundingBox();
  if (!target || !source) throw new Error('Missing cross-window tabs');
  const sample = async (view: Page, x: number, y: number) => {
    const origin = view.evaluate(() => new Promise<{ x: number; y: number }>(resolve =>
      window.addEventListener('pointermove', event => resolve({
        x: event.screenX - event.clientX, y: event.screenY - event.clientY,
      }), { once: true })));
    await view.mouse.move(x, y); return origin;
  };
  // The exposed right edge is accessible even in headless Chromium where both windows start at (0, 0).
  const end = target.x + target.width - 4;
  const parentOrigin = await sample(page, end, target.y + 12);
  const childOrigin = await sample(popup, source.x + 30, source.y + 14);
  const decoration = await popup.evaluate(origin => ({ x: origin.x - screenX, y: origin.y - screenY }), childOrigin);
  const headed = info.project.use.headless === false;
  if (headed) {
    for (const view of [page, popup]) {
      const session = await view.context().newCDPSession(view);
      await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    }
    await popup.bringToFront();
  }
  await popup.mouse.down();
  await popup.mouse.move(source.x + 32, source.y + 48, { steps: 4 });
  const aim = async (x: number, y: number) => {
    const origin = await popup.evaluate(offset => ({ x: screenX + offset.x, y: screenY + offset.y }), decoration);
    await popup.mouse.move(x + parentOrigin.x - origin.x, y + parentOrigin.y - origin.y);
  };
  const preview = titlebar.locator('[data-tab-dock-preview]');
  const enter = async (x: number) => {
    await expect(async () => { await aim(x, target.y + 12); await expect(preview).toBeVisible({ timeout: 300 }); })
      .toPass({ timeout: 4000 });
  };
  await enter(end);
  await aim(target.x + 50, target.y + 12);
  await expect(titlebar.locator('[data-tab-displaced]').first()).toBeVisible();
  if (headed) await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
  await page.screenshot({ path: info.outputPath('dock-sorting.png'), animations: 'disabled' });
  await aim(target.x + 90, target.y + target.height + 120);
  await expect(preview).toHaveCount(0);
  await expect(titlebar.locator('[data-tab-displaced]')).toHaveCount(0);
  if (headed) await expect.poll(() => popup.evaluate(() => document.hasFocus())).toBe(true);
  await popup.screenshot({ path: info.outputPath('dock-left-strip.png') });
  await enter(end);
  await aim(end, target.y + 12);
  await popup.mouse.up();
}

export async function expectBrowserToolbarAligned(page: Page) {
  const metrics = await page.locator('.pm-browser-toolbar:visible').evaluate(toolbar => {
    const form = toolbar.querySelector('form')!.getBoundingClientRect();
    const bookmarks = toolbar.closest('.pm-browser')!.querySelector('.browser-bookmark-bar')!.getBoundingClientRect();
    const center = form.top + form.height / 2;
    const icons = [...toolbar.querySelectorAll('button > :is(svg, img)')].map(icon => icon.getBoundingClientRect())
      .filter(rect => rect.height > 0);
    const above = form.top - toolbar.getBoundingClientRect().top;
    const below = bookmarks.top - form.bottom - parseFloat(getComputedStyle(toolbar).borderBottomWidth);
    return { offsets: icons.map(rect => Math.abs(rect.top + rect.height / 2 - center)), gapDifference: below - above };
  });
  expect(metrics.offsets.length).toBeGreaterThan(0);
  expect(Math.max(...metrics.offsets), 'address field and toolbar icon centerlines').toBeLessThan(1);
  expect(Math.abs(metrics.gapDifference), 'space above the address field and below it up to the bookmarks')
    .toBeLessThan(1);
}

async function verifyWindowTransfer(page: Page, info: TestInfo, browser: Locator) {
  const tabs = browser.getByRole('tab');
  await tabs.first().evaluate(node => Promise.all(node.parentElement!.parentElement!.getAnimations({ subtree: true })
    .map(animation => animation.finished.catch(() => {}))));
  const from = await tabs.first().boundingBox();
  if (!from) throw new Error('Missing source tab');
  const popupOpened = page.waitForEvent('popup');
  await page.mouse.move(from.x + 25, from.y + from.height / 2); await page.mouse.down();
  await page.mouse.move(from.x + 25, 140, { steps: 8 });
  const popup = await popupOpened;
  await expect(popup.getByRole('tab')).toHaveText(TITLES[0]);
  await expect(tabs).toHaveText(TITLES.slice(1));
  const bounds = () => popup.evaluate(() => ({ x: screenX, y: screenY }));
  const first = await bounds();
  await page.mouse.move(400, 160);
  if (info.project.use.headless === false) {
    await expect.poll(async () => {
      const next = await bounds();
      return Math.max(Math.abs(next.x - first.x - (400 - from.x - 25)), Math.abs(next.y - first.y - 20));
    }).toBeLessThan(3);
  }
  await expect(popup.frameLocator('iframe[data-browser-frame]').getByRole('textbox')).toHaveValue('draft-0');
  await popup.screenshot({ path: info.outputPath('following-pointer.png') });
  await page.mouse.up();
  await expectBrowserToolbarAligned(page);
  await expectBrowserToolbarAligned(popup);
  const edgeGap = await popup.locator('.pm-browser-page:visible').evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return Math.max(Math.abs(bounds.left), Math.abs(innerWidth - bounds.right), Math.abs(innerHeight - bounds.bottom));
  });
  expect(edgeGap).toBeLessThan(1);
  await expect(popup.frameLocator('iframe[data-browser-frame]').getByRole('textbox')).toHaveValue('draft-0');
  await expect(tabs).toHaveText(TITLES.slice(1));
  await popup.screenshot({ path: info.outputPath('detached.png'), animations: 'disabled' });
  const settings = popup.getByRole('button', { name: '浏览器设置', exact: true });
  await settings.click();
  await expect(popup.locator('.browser-bookmark-settings-popup')).toBeVisible();
  await expect(page.locator('.browser-bookmark-settings-popup')).toBeHidden();
  await expect(popup.frameLocator('iframe[data-browser-frame]').getByRole('textbox')).toHaveValue('draft-0');
  await popup.screenshot({ path: info.outputPath('detached-settings.png'), animations: 'disabled' });
  await settings.click();
  await popup.getByRole('button', { name: '新标签页', exact: true }).click();
  await expect(popup.getByRole('tab')).toHaveText([TITLES[0], '新标签页']);
  await popup.getByRole('button', { name: '关闭 新标签页', exact: true }).click();
  await expect(popup.getByRole('tab', { selected: true })).toHaveText(TITLES[0]);
  await dockTabAtEnd(page, popup, browser.locator('.pm-browser-titlebar'), info);
  await expect(tabs).toHaveText([TITLES[1], TITLES[2], TITLES[0]]);
  await expect(browser.locator('.pm-browser-page:visible iframe').contentFrame().getByRole('textbox'))
    .toHaveValue('draft-0');
  await expect.poll(() => popup.isClosed()).toBe(true);
  await page.screenshot({ path: info.outputPath('reattached.png'), animations: 'disabled' });
  await startDrag(page, tabs.last(), tabs.first()); await page.mouse.up(); await expect(tabs).toHaveText(TITLES);
  const cancelPopup = page.waitForEvent('popup');
  await tabs.first().hover(); await page.mouse.down(); await page.mouse.move(400, 220, { steps: 8 });
  const floating = await cancelPopup;
  await expect(floating.getByRole('tab')).toHaveText(TITLES[0]);
  await floating.keyboard.press('Escape');
  await expect.poll(() => floating.isClosed()).toBe(true);
  await page.mouse.up(); await expect(tabs).toHaveText(TITLES);
  await expect(browser.locator('.pm-browser-page:visible iframe').contentFrame().getByRole('textbox'))
    .toHaveValue('draft-0');
}

export async function verifyBrowserTabSorting(page: Page, info: TestInfo, entry: string) {
  const { browser, tabs, add } = await prepare(page, entry);
  const order = (names: string[]) => expect(tabs).toHaveText(names);
  await startDrag(page, tabs.first(), tabs.last(), true);
  await expect(browser.locator('[data-tab-displaced]')).toHaveCount(2);
  await expect(page.locator('.browser-tab-hover-card')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('drag-sliding.png') });
  await page.mouse.up();
  await order([TITLES[1], TITLES[2], TITLES[0]]);
  await expect(browser.getByRole('tab', { selected: true })).toHaveText(TITLES[0]);
  await page.screenshot({ path: info.outputPath('reordered.png'), animations: 'disabled' });
  for (let index = 0; index < TITLES.length; index++) {
    await browser.getByRole('tab', { name: TITLES[index], exact: true }).click();
    await expect(browser.locator('.pm-browser-page:visible iframe').contentFrame().getByRole('textbox'))
      .toHaveValue(`draft-${index}`);
  }
  await startDrag(page, tabs.last(), tabs.first()); await page.mouse.up();
  await order(TITLES);
  await startDrag(page, tabs.first(), tabs.last(), true);
  await page.keyboard.press('Escape'); await page.mouse.up();
  await order(TITLES); await expect(browser).toBeVisible();
  await expect(browser.locator('[data-tab-displaced], [data-tab-dragging]')).toHaveCount(0);
  await verifyWindowTransfer(page, info, browser);
  // Empty tabs and a hidden bookmark bar must support the same sorting gesture.
  await browser.getByRole('button', { name: '浏览器设置', exact: true }).click();
  await page.getByRole('switch', { name: '显示书签栏' }).click();
  await page.keyboard.press('Escape'); await add.click();
  await startDrag(page, tabs.last(), tabs.first()); await page.mouse.up();
  await order(['新标签页', ...TITLES]);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await browser.getByRole('button', { name: '关闭 新标签页', exact: true }).click();
  await order(TITLES);
  await startDrag(page, tabs.last(), tabs.first()); await page.mouse.up();
  await order([TITLES[2], TITLES[0], TITLES[1]]);
  await tabs.nth(1).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '关闭右侧标签页', exact: true }).click();
  await order([TITLES[2], TITLES[0]]);
  // Keyboard navigation follows the displayed order after sorting.
  await tabs.first().click(); await tabs.first().press('ArrowRight');
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
}

export async function verifyBrowserTabSortOverflow(page: Page, info: TestInfo, entry: string) {
  const { browser, tabs, add, strip } = await prepare(page, entry);
  for (let index = 0; index < 9; index++) await add.click();
  const lastId = await tabs.last().getAttribute('id');
  const from = await tabs.last().boundingBox(), bounds = await strip.boundingBox();
  if (!from || !bounds) throw new Error('Missing overflow drag bounds');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down();
  await page.mouse.move(bounds.x + 3, bounds.y + bounds.height / 2, { steps: 10 });
  await expect.poll(() => strip.evaluate(node => node.scrollLeft)).toBe(0);
  await page.screenshot({ path: info.outputPath('overflow-drag-left.png') });
  await page.mouse.up();
  await expect(tabs.first()).toHaveAttribute('id', lastId!);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  const first = await tabs.first().boundingBox();
  if (!first) throw new Error('Missing first tab');
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2); await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width - 3, bounds.y + bounds.height / 2, { steps: 10 });
  await expect.poll(() => strip.evaluate(node => Math.round(node.scrollWidth - node.clientWidth - node.scrollLeft)))
    .toBeLessThanOrEqual(1);
  await page.mouse.up();
  await expect(tabs.last()).toHaveAttribute('id', lastId!);
  await expect(browser.locator('[data-tab-displaced], [data-tab-dragging]')).toHaveCount(0);
}

export async function verifyBrowserTabMotion(page: Page, info: TestInfo, entry: string) {
  const { browser, tabs } = await prepare(page, entry);
  const source = tabs.last(), first = await tabs.first().boundingBox(), from = await source.boundingBox();
  if (!first || !from) throw new Error('Missing motion bounds');
  const x = from.x + from.width / 2, y = from.y + from.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x - 30, y + 2);
  const following = await source.boundingBox();
  expect(following!.x).toBeCloseTo(from.x - 30, 0);
  expect(following!.y).toBe(from.y);
  // Pace recorded input so the tab following the pointer and neighboring slide are visible in the evidence.
  for (let step = 1; step <= 30; step++) {
    await page.mouse.move(x + (first.x + first.width / 2 - x) * step / 30, y);
    await page.waitForTimeout(30);
    if (step === 15) await page.screenshot({ path: info.outputPath('mid-drag.png') });
  }
  await page.mouse.up();
  await expect(tabs).toHaveText([TITLES[2], TITLES[0], TITLES[1]]);
  await page.screenshot({ path: info.outputPath('settled.png'), animations: 'disabled' });
  const touch = await page.context().newCDPSession(page);
  const left = await tabs.first().boundingBox(), right = await tabs.last().boundingBox();
  if (!left || !right) throw new Error('Missing touch bounds');
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: left.x + left.width / 2, y: left.y + left.height / 2 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove',
    touchPoints: [{ x: right.x + right.width - 4, y: right.y + right.height / 2 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(tabs).toHaveText(TITLES);
  const tab = await tabs.first().boundingBox();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: tab!.x + 40, y: tab!.y + tab!.height / 2 }] });
  await expect(page.getByRole('menu', { name: '标签页操作', exact: true })).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.keyboard.press('Escape'); await touch.detach();
  await expect(browser).toBeVisible(); await expect(tabs).toHaveText(TITLES);
}
