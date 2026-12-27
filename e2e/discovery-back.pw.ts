import { expect, test, type Locator, type Page } from '@playwright/test';
import { computers, provideComputers } from './chat-device-fixture';
import { connect, fixtureUrl, login, navigate, screenshot } from './chat-helpers';
import { demoFileShortcuts } from '../../desktop/e2e/demo-project-directories';

test('file actions stay available by gesture when tiles hide the list buttons', async ({ page, request }, info) => {
  // The first page load includes Vite's cold start in a fresh standalone workspace.
  page.setDefaultNavigationTimeout(90_000);
  await request.post(fixtureUrl + '/test/reset');
  await provideComputers(page, computers);
  await login(page); await connect(page); await navigate(page, '发现');
  await page.getByRole('button', { name: '文件浏览', exact: true }).click();
  const files = page.getByRole('region', { name: '文件浏览' });
  await files.locator('.files-entry').first().click();
  const entryActions = files.getByRole('button', { name: /^文件操作：/ });
  const currentFolder = files.getByRole('button', { name: '文件操作', exact: true });
  const switchLayout = async (name: string) => {
    await files.getByRole('button', { name: '排序' }).click();
    await files.getByRole('button', { name, exact: true }).click();
  };
  await expect(entryActions.first()).toBeVisible();
  await checkFolderGestures(page, files);
  await switchLayout('平铺');
  await expect(files.locator('.tiles .files-entry').first()).toBeVisible();
  await expect(entryActions).toHaveCount(0);
  await expect(currentFolder).toBeVisible();
  await screenshot(page, info, 'web-mobile-file-tiles');
  await checkFolderGestures(page, files);
  await switchLayout('列表');
  await expect(entryActions.first()).toBeVisible();
});

async function checkFolderGestures(page: Page, files: Locator) {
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
  await touch.detach();
  await expect(menu.getByRole('menuitem')).toHaveText(commands);
  await expect(files.locator('.files-path')).toHaveText(directory!);
  await page.keyboard.press('Escape');
}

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

async function prepareDiscovery(page: Page, mode: 'light' | 'dark') {
  await provideComputers(page, () => []);
  await page.addInitScript(theme => {
    if (window !== window.top) return;
    localStorage.setItem('codex-switch.web.theme.v1', theme);
    localStorage.setItem('codex-switch:global-font-size', theme === 'dark' ? '18' : '14');
  }, mode);
  await login(page);
  await page.getByRole('tab', { name: '发现', exact: true }).tap();
  await expect(page.locator('.adm-toast-mask')).toHaveCount(0);
}

test('the map can finish loading while another tab is selected', async ({ page, request }) => {
  await request.post(`${fixtureUrl}/test/reset`);
  await page.route('**/api/v1/mind-maps', route => route.fulfill({ json: { files: [] } }));
  await prepareDiscovery(page, 'light');
  let release!: () => void;
  const paused = new Promise<void>(resolve => { release = resolve; });
  let requested = false;
  await page.route('**/mind-elixir/runtime.js*', async route => {
    requested = true;
    await paused;
    await route.continue();
  });
  const frame = page.locator('.map-decoder iframe[title="思维导图"]');
  try {
    await page.getByRole('button', { name: '思维导图', exact: true }).tap();
    await expect.poll(() => requested).toBe(true);
    await navigate(page, '账号');
    await expect(frame).toBeHidden();
  } finally { release(); }
  await expect(frame.contentFrame().getByText('所有导图', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('tab', { name: '账号', exact: true })).toHaveAttribute('aria-selected', 'true');
  await navigate(page, '发现');
  await expect(page.getByRole('tree', { name: '思维导图' })).toBeVisible();
});

async function provideProjectMap(page: Page, topic = '周五评审') {
  const file = { id: 'main', name: '项目规划', revision: 1, modified: 1 };
  let document = { id: 'root', topic };
  await page.route('**/api/v1/mind-maps', route => route.fulfill({ json: { files: [file] } }));
  await page.route('**/api/v1/mind-maps/main', route => {
    const update = route.request().postDataJSON();
    if (update.document) { document = update.document; file.revision++; }
    return route.fulfill({ json: { ...file, document, conflict: false, replicas: {} } });
  });
  return file;
}

test('switching through Browser preserves the open map and its undo history', async ({ page, request }, info) => {
  await request.post(`${fixtureUrl}/test/reset`);
  const file = await provideProjectMap(page, '待确认');
  await prepareDiscovery(page, 'light');
  await page.getByRole('button', { name: '思维导图', exact: true }).locator('svg').first().tap();
  await page.getByRole('button', { name: file.name, exact: true }).tap();
  const map = page.frameLocator('.map-frame iframe[title="思维导图"]');
  const topic = map.locator('.me-root .text');
  await expect(topic).toHaveText('待确认');
  await map.locator('#edit').tap();
  await map.locator('#input-box').fill('周五评审');
  await page.keyboard.press('Enter');
  await expect(topic).toHaveText('周五评审');
  await expect(map.locator('#undo')).toBeEnabled();
  await navigate(page, '浏览器');
  await navigate(page, '发现');
  await expect(topic).toHaveText('周五评审');
  await expect(map.locator('#undo')).toBeEnabled();
  await screenshot(page, info, 'web-light-map-editor');
  await map.locator('#undo').tap();
  await expect(topic).toHaveText('待确认');
  await map.getByRole('button', { name: '返回导图列表' }).tap();
  await expect(page.getByRole('tree', { name: '思维导图' })).toBeVisible();
});

for (const mode of ['light', 'dark'] as const) {
  test(`mobile Discover resumes the mind map and returns to the list only on reselect in ${mode} mode`,
    async ({ page, request }, info) => {
      await request.post(`${fixtureUrl}/test/reset`);
      const file = await provideProjectMap(page);
      await prepareDiscovery(page, mode);
      const list = page.locator('.discovery-list');
      const tab = (name: string) => page.locator('.mobile-tabbar').getByRole('tab', { name, exact: true });
      const discover = tab('发现');
      const frame = page.locator('.map-frame iframe[title="思维导图"]');
      const maps = frame.contentFrame();
      const library = page.getByRole('tree', { name: '思维导图' });
      const row = list.getByRole('button', { name: '思维导图' });
      await row.locator('svg').first().tap();
      await expect(library).toBeVisible();
      const project = library.getByRole('button', { name: file.name, exact: true });
      await expect(project).toBeVisible();
      await screenshot(page, info, `web-${mode}-map-open`);
      await tab('账号').tap();
      await expect(tab('账号')).toHaveAttribute('aria-selected', 'true');
      await expect(library).toBeHidden();
      await screenshot(page, info, `web-${mode}-accounts`);
      await discover.tap();
      await expect(discover).toHaveAttribute('aria-selected', 'true');
      await expect(library).toBeVisible();
      await expect(project).toBeVisible();
      await expect(list).toBeHidden();
      await screenshot(page, info, `web-${mode}-map-resumed`);
      await page.getByRole('button', { name: '新建导图', exact: true }).tap();
      const dialog = page.getByRole('dialog');
      const title = dialog.getByRole('textbox', { name: '导图名称' });
      await title.fill('周五评审');
      await expect(title).toHaveValue('周五评审');
      await screenshot(page, info, `web-${mode}-map-draft`);
      // The library's modal blocks the tab bar. Keep the in-page search across tab changes.
      await dialog.getByRole('button', { name: '取消', exact: true }).tap();
      await expect(dialog).toBeHidden();
      const search = page.getByRole('searchbox', { name: '搜索导图名称' });
      await search.fill('项目');
      for (const name of ['浏览器', '设置', 'Agent Hub', '账号']) {
        await tab(name).tap();
        await expect(tab(name)).toHaveAttribute('aria-selected', 'true');
      }
      await discover.tap();
      await expect(search).toHaveValue('项目');
      await expect(project).toBeVisible();
      await project.tap();
      await tab('账号').tap();
      await expect(frame).toBeHidden();
      await discover.tap();
      await expect(maps.locator('.me-root .text')).toHaveText('周五评审');
      await screenshot(page, info, `web-${mode}-map-editor-resumed`);
      await maps.getByRole('button', { name: '返回导图列表' }).tap();
      await expect(library).toBeVisible();
      await discover.tap();
      await expect(page.locator('#discovery-title')).toBeInViewport();
      await expect(page.locator('.mind-map-page')).toHaveCount(0);
      await screenshot(page, info, `web-${mode}-map-reselected`);
      await tab('设置').tap();
      await discover.tap();
      await expect(list).toBeVisible();
      await row.tap();
      await page.getByRole('button', { name: '返回发现' }).tap();
      await tab('账号').tap();
      await discover.tap();
      await expect(list).toBeVisible();
    });

  test(`Discover keeps the mailbox form across tabs in ${mode} mode`, async ({ page, request }, info) => {
    await request.post(`${fixtureUrl}/test/reset`);
    await page.route('**/api/mailbox/providers', route => route.fulfill({ json: { providers: ['qq'] } }));
    await page.route('**/api/mailbox/accounts', route => route.fulfill({ json: { accounts: [] } }));
    await prepareDiscovery(page, mode);
    await page.getByRole('button', { name: '邮箱', exact: true }).tap();
    await page.getByRole('button', { name: '添加邮箱', exact: true }).tap();
    const email = page.getByRole('textbox', { name: '邮箱地址' });
    await email.fill('team@example.test');
    await navigate(page, '账号');
    await expect(email).toBeHidden();
    await navigate(page, '发现');
    await expect(email).toHaveValue('team@example.test');
    await screenshot(page, info, `web-${mode}-mail-resumed`);
    await navigate(page, '发现');
    await expect(page.locator('.discovery-list')).toBeVisible();
  });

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
      if (tab === '发现') {
        await expect(entry).toBeVisible();
        await screenshot(page, info, `web-${mode}-discover-list`);
        await entry.click();
      } else {
        await navigate(page, '发现');
        await expect(entry).toBeHidden();
      }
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
    page.setDefaultNavigationTimeout(90_000);
    await page.route('**/api/mailbox/providers', route => route.fulfill({ json: { providers: ['qq', 'gmail'] } }));
    await page.route('**/api/mailbox/accounts', route => route.fulfill({ json: { accounts: [] } }));
    await request.post(`${fixtureUrl}/test/reset`);
    await page.route('**/api/v1/notes', route => route.fulfill({ json: { entries: [] } }));
    await page.route('**/api/v1/mind-maps', route => route.fulfill({ json: { files: [] } }));
    await page.route('**/api/v1/boards', route => route.fulfill({ json: { entries: [] } }));
    await page.route('**/api/v1/workbooks', route => route.fulfill({ json: { entries: [] } }));
    await page.route('**/sync/ssh-profiles**', route => route.fulfill({ json: [] }));
    await login(page);
    await connect(page);
    await page.evaluate(theme => window.dispatchEvent(new StorageEvent('storage', {
      key: 'codex-switch.web.theme.v1', newValue: theme,
    })), mode);
    await navigate(page, '发现');
    const list = page.locator('.discovery-list');
    const entries = await list.locator('.discovery-label').allTextContents();
    expect(entries).toHaveLength(15);
    expect(entries).toContain('端口映射');
    expect(entries).toContain('PPT');
    expect(entries.map(label => label.trim())).toContain('表格');
    expect(entries.map(label => label.trim())).toContain('画板');
    expect(entries.map(label => label.trim())).toContain('端口管理');
    expect(entries.map(label => label.trim())).toContain('邮箱');
    for (const [index, label] of entries.entries()) {
      for (let repeat = 0; repeat < 2; repeat++) {
        await list.getByRole('button', { name: label.trim(), exact: true }).click();
        if (label.trim() === '邮箱') {
          await expect(page.getByRole('button', { name: '添加邮箱', exact: true })).toBeVisible();
        }
        const summary = label.trim() === 'Token 汇总';
        const back = page.getByRole('button', {
          name: summary ? '返回上一层' : '返回发现', exact: true,
        });
        await expect(back).toBeVisible();
        // Token Summary covers the tab bar with a full-screen popup.
        if (!repeat && !summary && await page.locator('.mobile-tabbar').isVisible()) {
          await navigate(page, '账号');
          await expect(back).toBeHidden();
          await navigate(page, '发现');
          await expect(back).toBeVisible();
          await expect(list).toBeHidden();
        }
        if (!repeat) await screenshot(page, info, `web-mobile-${mode}-${index}-open`);
        await back.click();
        await expect(back).toBeHidden();
        await expect(list).toBeVisible();
        await expect(list.locator('button')).toHaveCount(entries.length);
      }
    }
    await screenshot(page, info, `web-mobile-${mode}-returned-discover`);
  });
}
