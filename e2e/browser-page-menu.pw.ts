import { expect, test } from '@playwright/test';

for (const dark of [false, true]) {
  test(`web preview menu: ${dark ? 'dark narrow 20px' : 'light wide 14px'}`, async ({ page }, info) => {
    await page.setViewportSize({ width: dark ? 850 : 1440, height: 900 });
    await page.goto(`e2e/browser-page-menu-harness.html?mode=web${dark ? '&dark' : ''}`);
    await page.getByRole('button', { name: '打开网页', exact: true }).click();
    const preview = page.locator('.website-browser-stream');
    await preview.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: '标签页操作' });
    await expect(menu.getByRole('menuitem')).toHaveText(['引用网页', '截图并标注网页', '复制图片', '下载图片']);
    const annotate = menu.getByRole('menuitem', { name: '截图并标注网页', exact: true });
    await annotate.hover();
    const label = `web-${dark ? 'dark-narrow-20px' : 'light-wide-14px'}`;
    await page.screenshot({ path: info.outputPath(`${label}-menu.png`) });
    await menu.getByRole('menuitem', { name: '引用网页', exact: true }).click();
    await expect(page.getByTestId('page-quote')).toHaveAttribute('data-tab-id', /.+/);
    await expect(page.locator('iframe[title="图片标注"]')).toHaveCount(0);
    await expect(menu).toBeHidden();
    await page.getByRole('tab', { name: '项目交付' }).click({ button: 'right' });
    const tabMenu = page.getByRole('menu', { name: '标签页操作' });
    await expect(tabMenu.getByRole('menuitem').nth(-2)).toHaveText('引用网页');
    await tabMenu.getByRole('menuitem', { name: '引用网页', exact: true }).hover();
    await page.screenshot({ path: info.outputPath('tab-reference-menu.png'), animations: 'disabled' });
    await tabMenu.getByRole('menuitem', { name: '引用网页', exact: true }).click();
    await expect(page.getByTestId('references')).toHaveText('2');
    await expect(tabMenu).toBeHidden();
    await preview.click({ button: 'right' });
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    const bounds = (await preview.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
      touchPoints: [{ x: bounds.x + 55, y: bounds.y + bounds.height / 2 }] });
    await expect(menu).toBeVisible();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await touch.detach();
    await annotate.click();
    const editor = page.frameLocator('iframe[title="图片标注"]');
    const done = editor.getByRole('button', { name: '完成', exact: true });
    await expect(done).toBeEnabled();
    await page.screenshot({ path: info.outputPath(`${label}-editor.png`) });
    await done.click();
    await expect(page.locator('[aria-label="图片附件"] img')).toHaveCount(1);
    await expect(page.getByRole('textbox', { name: '消息', exact: true })).toHaveValue('请查看标注的位置');
    await expect(page.getByTestId('references')).toHaveText('3');
    await page.screenshot({ path: info.outputPath(`${label}-draft.png`) });
  });
}

for (const phone of [false, true]) {
  test('web preview menu: operate on a manually opened ' + (phone ? 'phone' : 'desktop') + ' tab', async ({ page }, info) => {
    await page.setViewportSize({ width: phone ? 412 : 1280, height: phone ? 860 : 900 });
    await page.route('**/e2e/manual-form', route => route.fulfill({ contentType: 'text/html',
      body: '<title>项目交付</title><h1>项目交付</h1><label>说明 <input></label>' }));
    await page.goto('e2e/browser-page-menu-harness.html?mode=web&kind=manual');
    await page.getByRole('button', { name: '打开网页', exact: true }).click();
    const frame = page.frameLocator('iframe[data-browser-frame]').last();
    await frame.getByRole('textbox').fill('manual input');
    const heading = frame.getByRole('heading');
    if (phone) {
      const box = (await heading.boundingBox())!;
      const touch = await page.context().newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
      await expect(page.getByRole('menuitem', { name: '引用网页', exact: true })).toBeVisible();
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await touch.detach();
    } else await heading.click({ button: 'right' });
    const menu = page.getByRole('menu', { name: '标签页操作' });
    await expect(menu.getByRole('menuitem')).toHaveText(['引用网页', '截图并标注网页']);
    await menu.getByRole('menuitem', { name: '引用网页', exact: true }).hover();
    await page.screenshot({ path: info.outputPath('manual-content-menu.png'), animations: 'disabled' });
    await menu.getByRole('menuitem', { name: '引用网页', exact: true }).click();
    await expect(menu).toBeHidden();
    await page.getByRole('button', { name: '验证页面操作' }).click();
    await expect(frame.getByRole('textbox')).toHaveValue('updated through quote');
    await expect(page.getByTestId('tool-text')).toHaveText('manual input');
    await page.screenshot({ path: info.outputPath('manual-quoted-tab.png') });
  });
}

test('web preview menu: quote a background tab and close it from the focused form', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.route('**/e2e/manual-form', route => route.fulfill({ contentType: 'text/html',
    body: '<title>项目交付</title><label>说明 <input></label>' }));
  await page.goto('e2e/browser-page-menu-harness.html?mode=web&kind=manual');
  await page.getByRole('button', { name: '打开网页', exact: true }).click();
  const target = page.getByRole('tab', { name: '项目交付', exact: true });
  const input = page.frameLocator('iframe[data-browser-frame]').last().getByRole('textbox');
  await input.fill('manual input');
  await page.getByRole('button', { name: '新标签页', exact: true }).click();
  await target.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '引用网页', exact: true }).click();
  await page.getByRole('button', { name: '验证页面操作' }).click();
  await expect(page.getByTestId('tool-text')).toHaveText('manual input');
  await expect(target).toHaveAttribute('aria-selected', 'false');
  await target.click();
  await expect(input).toHaveValue('updated through quote');
  await input.press('Control+w');
  await expect(target).toHaveCount(0);
});
