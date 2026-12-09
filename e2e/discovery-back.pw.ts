import { expect, test } from '@playwright/test';
import { computers, provideComputers } from './chat-device-fixture';
import { connect, fixtureUrl, login, navigate, screenshot } from './chat-helpers';
import { demoFileShortcuts } from '../../desktop/e2e/demo-project-directories';

test('a folder long press survives touch release and offers the same actions as a right click', async ({ page, request }) => {
  await request.post(fixtureUrl + '/test/reset');
  await provideComputers(page, computers);
  await login(page); await connect(page); await navigate(page, '发现');
  await page.getByRole('button', { name: '文件浏览', exact: true }).click();
  const files = page.getByRole('region', { name: '文件浏览' });
  await files.locator('.files-entry').first().click();
  const folder = files.locator('.files-entry').first();
  await expect(folder.locator('.folder')).toBeVisible();
  const directory = await files.locator('.files-path').textContent();
  await folder.click({ button: 'right' });
  const menu = files.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: '下载为 ZIP' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: '在内置浏览器中打开' })).toHaveCount(0);
  const commands = await menu.getByRole('menuitem').allTextContents();
  await page.keyboard.press('Escape');
  const bounds = (await folder.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }] });
  await expect(menu).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(menu.getByRole('menuitem')).toHaveText(commands);
  await expect(files.locator('.files-path')).toHaveText(directory!);
});

test('Discover keeps the volume and the end of a long folder path visible', async ({ page, request }) => {
  await request.post(fixtureUrl + '/test/reset');
  await provideComputers(page, computers);
  await login(page); await connect(page); await navigate(page, '发现');
  await page.getByRole('button', { name: '文件浏览', exact: true }).click();
  const files = page.getByRole('region', { name: '文件浏览' });
  await expect(files.getByRole('heading', { name: '文件浏览' })).toHaveCount(0);
  const open = (name: string) => files.locator('.files-entry').filter({ hasText: name }).click();
  await files.getByRole('button', { name: '选择电脑' }).click();
  await page.getByRole('button', { name: /我的工作电脑.*在线/ }).click();
  await open('F:'); await open('projects');
  await files.getByRole('button', { name: '排序' }).click();
  await files.getByRole('button', { name: '平铺', exact: true }).click();
  await expect(files.locator('.tiles')).toBeVisible();
  await files.getByRole('button', { name: '在当前文件夹中搜索' }).click();
  await files.getByRole('searchbox').fill('用于验证');
  await expect(files.locator('.files-entry')).toHaveCount(1);
  await open('用于验证');
  const path = files.locator('.files-path');
  await expect(path).toHaveText(/^F:\/projects\/用于验证.+项目名称$/);
  expect(await path.locator('span').evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await files.getByRole('button', { name: '向上一级' }).click();
  await expect(path).toHaveText('F:/projects');
  await files.getByRole('button', { name: '选择电脑' }).click();
  await page.getByRole('button', { name: '另一台电脑 在线' }).click();
  await expect(files.getByRole('button', { name: '选择电脑' })).toContainText('另一台电脑');
  await expect(path).toHaveText('此电脑');
  await expect(files.locator('.files-entry').filter({ hasText: 'F:' })).toBeVisible();
});

for (const mode of ['light', 'dark'] as const) {
  test(`mobile file shortcuts open host folders in ${mode} mode`, async ({ page, request }, info) => {
    await request.post(`${fixtureUrl}/test/reset`);
    await provideComputers(page, computers);
    await login(page); await connect(page);
    await page.evaluate(theme => window.dispatchEvent(new StorageEvent('storage', {
      key: 'codex-switch.web.theme.v1', newValue: theme,
    })), mode);
    await navigate(page, '发现');
    await page.getByRole('button', { name: '文件浏览', exact: true }).click();
    const files = page.getByRole('region', { name: '文件浏览' });
    const row = files.locator('.files-shortcuts');
    const buttons = row.getByRole('button');
    const labels = ['主目录', '桌面', '文档', '图片', '视频'];
    await expect(buttons).toHaveText(['', '', '', '', '']);
    await expect(row).toHaveCSS('justify-content', 'space-between');
    await expect(buttons.last()).toBeEnabled();
    await screenshot(page, info, `web-${mode}-shortcut-row`);
    for (const [index, path] of Object.values(demoFileShortcuts).entries()) {
      await expect(buttons.nth(index)).toHaveAccessibleName(labels[index]);
      await buttons.nth(index).click();
      await expect(files.locator('.files-path')).toHaveText(path);
      await expect(files.locator('.files-status')).toHaveText('此文件夹为空');
    }
    await screenshot(page, info, `web-${mode}-videos-folder`);
    await buttons.last().click();
    await files.getByRole('button', { name: '向上一级' }).click();
    await expect(files.locator('.files-path')).toHaveText(demoFileShortcuts.pictures);
    await navigate(page, '发现');
    await page.getByRole('button', { name: '文件浏览', exact: true }).click();
    await expect(files.locator('.files-path')).toHaveText(demoFileShortcuts.pictures);
    await files.getByRole('button', { name: '选择电脑' }).click();
    await page.getByRole('button', { name: '另一台电脑 在线' }).click();
    await expect(row.getByRole('button', { name: '文档' })).toBeEnabled();
    await expect(row.getByRole('button', { name: '图片' })).toBeDisabled();
    await expect(row.getByRole('button', { name: '视频' })).toBeDisabled();
  });

  test(`mobile files keep the folder and search across tab changes in ${mode} mode`, async ({ page, request }, info) => {
    await request.post(`${fixtureUrl}/test/reset`);
    await provideComputers(page, computers);
    await login(page); await connect(page);
    await page.evaluate(theme => window.dispatchEvent(new StorageEvent('storage', {
      key: 'codex-switch.web.theme.v1', newValue: theme,
    })), mode);
    await navigate(page, '发现');
    const entry = page.getByRole('button', { name: '文件浏览', exact: true });
    const files = page.getByRole('region', { name: '文件浏览' });
    await entry.click();
    const open = (name: string) => files.locator('.files-entry').filter({ hasText: name }).click();
    await open('F:'); await open('projects');
    await files.getByRole('button', { name: '排序' }).click();
    await files.getByRole('button', { name: '平铺', exact: true }).click();
    await files.getByRole('button', { name: '在当前文件夹中搜索' }).click();
    await files.getByRole('searchbox').fill('用于验证');

    for (const tab of ['设置', '发现']) {
      await navigate(page, tab);
      await expect(files).toBeHidden();
      // Escape on another page must leave the retained search alone.
      await page.keyboard.press('Escape');
      if (tab !== '发现') await navigate(page, '发现');
      await expect(entry).toBeVisible();
      if (tab === '发现') await screenshot(page, info, `web-${mode}-discover-list`);
      await entry.click();
      await expect(files.locator('.files-path')).toHaveText('F:/projects');
      await expect(files.getByRole('searchbox')).toHaveValue('用于验证');
      await expect(files.locator('.tiles .files-entry')).toHaveCount(1);
    }
    await screenshot(page, info, `web-${mode}-restored-files`);
    await page.keyboard.press('Escape');
    await expect(files.getByRole('searchbox')).toBeHidden();
    await files.getByRole('button', { name: '向上一级' }).click();
    await expect(files.locator('.files-path')).toHaveText('F:/');
  });

  test(`mobile Discover entries return and reopen in ${mode} mode`, async ({ page, request }, info) => {
    await page.route('**/api/mailbox/providers', route => route.fulfill({ json: { providers: ['qq', 'gmail'] } }));
    await page.route('**/api/mailbox/accounts', route => route.fulfill({ json: { accounts: [] } }));
    await request.post(`${fixtureUrl}/test/reset`);
    await page.route('**/sync/ssh-profiles**', route => route.fulfill({ json: [] }));
    await login(page);
    await connect(page);
    await page.evaluate(theme => window.dispatchEvent(new StorageEvent('storage', {
      key: 'codex-switch.web.theme.v1', newValue: theme,
    })), mode);
    await navigate(page, '发现');
    const list = page.locator('.discovery-list');
    const entries = await list.locator('button').allTextContents();
    expect(entries).toHaveLength(8);
    expect(entries.map(label => label.trim())).toContain('邮箱');
    for (const [index, label] of entries.entries()) {
      for (let repeat = 0; repeat < 2; repeat++) {
        await list.getByRole('button', { name: label.trim(), exact: true }).click();
        if (label.trim() === '邮箱') {
          await expect(page.getByRole('button', { name: '添加邮箱', exact: true })).toBeVisible();
        }
        const back = page.getByRole('button', {
          name: label.trim() === 'Token 汇总' ? '返回上一层' : '返回发现', exact: true,
        });
        await expect(back).toBeVisible();
        if (!repeat) await screenshot(page, info, `web-mobile-${mode}-${index}-open`);
        await back.click();
        await expect(back).toBeHidden();
        await expect(list).toBeVisible();
        await expect(list.locator('button')).toHaveCount(8);
      }
    }
    await screenshot(page, info, `web-mobile-${mode}-returned-discover`);
  });
}
