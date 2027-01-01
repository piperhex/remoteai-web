import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { connect, fixtureUrl, login, navigate, openChatList, screenshot, settled, state } from './chat-helpers';
import { computers, provideComputers } from './chat-device-fixture';

async function expectFullWindow(page: Page) {
  const viewport = page.viewportSize()!;
  await expect.poll(async () => page.locator('.app-shell').boundingBox()).toEqual({
    x: 0, y: 0, width: viewport.width, height: viewport.height,
  });
  await expect(page.getByRole('textbox', { name: '聊天消息' })).toBeInViewport();
  await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function expectPickerWidth(page: Page, maxWidth = 440) {
  const viewport = page.viewportSize()!;
  const width = Math.min(viewport.width, maxWidth);
  const sheet = page.locator('.mobile-popup').last();
  await expect(sheet).toBeVisible();
  await expect.poll(() => sheet.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return { left: bounds.left, width: bounds.width, overflow: element.scrollWidth > element.clientWidth };
  })).toEqual({ left: (viewport.width - width) / 2, width, overflow: false });
}

test('keeps the settings surface and nested pickers centered with tappable side margins',
  async ({ page, request }, info) => {
    test.skip(info.project.name !== 'mobile');
    page.setDefaultNavigationTimeout(90_000);
    await connectTablet(page, request);
    await page.setViewportSize({ width: 390, height: 844 });
    await openChatList(page);
    await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
    await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /聊天设置/ }).click();
    await expectPickerWidth(page);
    await page.setViewportSize({ width: 720, height: 1024 });
    await expectPickerWidth(page);
    for (const name of ['对话上下文设置', '切换电脑', '切换账户', '选择 CLI', '图像设置', '设置模型']) {
      await page.getByRole('button', { name, exact: true }).tap();
      await expect(page.locator('.mobile-popup')).toHaveCount(2);
      await expectPickerWidth(page);
      await page.touchscreen.tap(20, 980);
      await expect(page.locator('.mobile-popup')).toHaveCount(1);
      await expect(page.locator('.chat-settings-sheet')).toBeVisible();
    }
    await page.touchscreen.tap(700, 980);
    await expect(page.locator('.mobile-popup')).toHaveCount(0);
  });

test('bounds the project list, branch chooser, directory browser and Git form on a tablet',
  async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile');
    await page.setViewportSize({ width: 720, height: 1024 });
    await page.goto('e2e/mobile-project-picker-harness.html?dark&font=18', { timeout: 90_000 });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('切换分支 · main').tap();
    await expectPickerWidth(page);
    await page.touchscreen.tap(20, 980);
    for (const name of ['新建项目', '新建 Git 项目']) {
      await button('选择项目').tap();
      await expectPickerWidth(page);
      await button(name).tap();
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
      await expectPickerWidth(page, name === '新建项目' ? 440 : 540);
      if (name === '新建 Git 项目') {
        await button('选择目录').tap();
        await expect(page.getByRole('heading', { name: '选择目录', exact: true })).toBeVisible();
        await expectPickerWidth(page);
        await page.touchscreen.tap(700, 980);
        await expectPickerWidth(page, 540);
      }
      await page.touchscreen.tap(20, 980);
      await expect(page.locator('.mobile-popup')).toHaveCount(0);
    }
    await expect(messageInput(page)).toHaveValue('保留这条尚未发送的消息');
  });

test('fills the tablet window and preserves the draft across rotation', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'mobile', 'Requires touch input');
  await page.setViewportSize({ width: 800, height: 1280 });
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page);
  await expect(page.getByText('欢迎回来', { exact: true })).toBeVisible();
  await connect(page);
  const draft = page.getByRole('textbox', { name: '聊天消息' });
  await draft.fill('平板横竖屏切换后继续编辑');
  await expectFullWindow(page);
  await screenshot(page, info, 'tablet-portrait');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expectFullWindow(page);
  await expect(draft).toHaveValue('平板横竖屏切换后继续编辑');
  await expect(page.locator('.desktop-sidebar')).toBeVisible();
  await screenshot(page, info, 'tablet-landscape');
  await page.setViewportSize({ width: 800, height: 1280 });
  await expectFullWindow(page);
  await expect(draft).toHaveValue('平板横竖屏切换后继续编辑');
  await expect(page.locator('.mobile-tabbar')).toBeVisible();
});

const messageInput = (page: Page) => page.getByRole('textbox', { name: '聊天消息' });
const fileName = (index: number) => `note-${index}.txt`;
const fileData = (index: number) => Buffer.from(`note for thread ${index}`);
const draftText = (index: number) => `第 ${index} 个未发送草稿，保留附件。`;
const image = '../desktop/src-tauri/icons/128x128.png';

async function selectThread(page: Page, index: number) {
  const name = `最近聊天 ${index}`;
  const mobile = (page.viewportSize()?.width ?? 0) <= 860;
  if (mobile) {
    await openChatList(page);
    // The touch drawer mounts before its compositor animation commits the open state.
    const panel = page.locator('.chat-drawer .ant-drawer-content-wrapper');
    await expect.poll(() => panel.evaluate(node =>
      node.getBoundingClientRect().left === 0 && !node.getAnimations().some(a => a.playState === 'running')))
      .toBe(true);
  } else await expect(page.locator('.chat-sidebar')).toBeVisible();
  const thread = page.getByRole('button', { name, exact: true });
  await expect(thread).toBeEnabled();
  await thread.press('Enter');
  if (mobile) await expect(page.locator('.chat-drawer')).toBeHidden();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}

async function choose(page: Page, name: string) {
  await page.getByRole('button', { name: '添加内容', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name, exact: true }).click();
  return chooser;
}

async function fillDraft(page: Page, index: number) {
  await expect(messageInput(page)).toHaveValue('');
  await messageInput(page).fill(draftText(index));
  const file = await choose(page, '文件');
  await file.setFiles({ name: fileName(index), mimeType: 'text/plain', buffer: fileData(index) });
  await expect(page.getByRole('button', { name: `移除附件：${fileName(index)}` })).toBeEnabled();
  if (index === 1) await (await choose(page, '相册')).setFiles(image);
  await expectDraft(page, index);
}

async function expectDraft(page: Page, index: number) {
  const active = page.locator('.chat-device-session:not([hidden])');
  await expect(messageInput(page)).toHaveValue(draftText(index));
  await expect(active.locator('.chat-composer-capsules .cs-composer-attachment')).toHaveCount(1);
  await expect(page.getByRole('button', { name: `移除附件：${fileName(index)}` })).toBeVisible();
  await expect(active.locator('.chat-attachment-preview img')).toHaveCount(index === 1 ? 1 : 0);
}

async function resize(page: Page, width: number) {
  // Change only the width at 860/861, and both dimensions for tablet rotation.
  await page.setViewportSize({ width, height: width > 861 ? 800 : 1280 });
  await expect(page.locator(width > 860 ? '.desktop-sidebar' : '.mobile-tabbar')).toBeVisible();
}

async function submissions(request: APIRequestContext) {
  return (await state(request)).operations.filter(entry =>
    ['send', 'steer', 'queueEnqueue'].includes(String(entry.operation)));
}

async function sendDraft(page: Page, request: APIRequestContext) {
  expect(await submissions(request)).toEqual([]);
  const src = await page.locator('.chat-attachment-preview img').getAttribute('src');
  const thread = (await state(request)).threads.find(item => item.name === '最近聊天 1');
  await page.getByRole('button', { name: '发送消息', exact: true }).click();
  await settled(page);
  const operations = await submissions(request);
  expect(operations.map(entry => entry.operation)).toEqual(['queueEnqueue', 'send']);
  expect(operations[0].clientId).toBeTruthy();
  for (const entry of operations) expect(entry).toMatchObject({
    clientId: operations[0].clientId, threadId: thread!.id, text: draftText(1), images: [src],
    attachments: [{ name: fileName(1), data: fileData(1).toString('base64') }],
  });
}

test('keeps independent drafts and attachment bytes in both directions across the layout boundary',
  async ({ page, request }, info) => {
    await connectTablet(page, request);
    await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'group-preview' } });
    for (const index of [1, 2]) {
      await selectThread(page, index);
      await fillDraft(page, index);
    }
    await selectThread(page, 1);
    const textarea = await messageInput(page).elementHandle();
    for (const width of [835, 860, 861, 1280, 1100, 800]) {
      await resize(page, width);
      await expectDraft(page, 1);
      expect(await textarea.evaluate(node => node.isConnected)).toBe(true);
      if (width === 860 || width === 861) await screenshot(page, info, `two-drafts-${width}`);
    }
    await messageInput(page).press('End');
    await page.keyboard.type('OK');
    await resize(page, 1280);
    await expect(messageInput(page)).toHaveValue(draftText(1) + 'OK');
    await messageInput(page).press('Backspace');
    await messageInput(page).press('Backspace');
    await resize(page, 800);
    await expectDraft(page, 1);
    await selectThread(page, 2);
    await expectDraft(page, 2);
    for (const width of [861, 860, 1280]) {
      await resize(page, width);
      await expectDraft(page, 2);
      if (width === 860) await screenshot(page, info, 'second-draft-return-860');
    }
    await page.getByRole('button', { name: '移除附件：note-2.txt' }).click();
    await resize(page, 800);
    await expect(page.locator('.chat-composer-capsules .cs-composer-attachment')).toHaveCount(0);
    await expect(messageInput(page)).toHaveValue(draftText(2));
    await selectThread(page, 1);
    await expectDraft(page, 1);
    await sendDraft(page, request);
    await resize(page, 1280);
    await expect(messageInput(page)).toHaveValue('');
    await expect(page.locator('.chat-composer-capsules .cs-composer-attachment, .chat-attachment-preview'))
      .toHaveCount(0);
    await selectThread(page, 2);
    await expect(messageInput(page)).toHaveValue(draftText(2));
  });

async function connectTablet(page: Page, request: APIRequestContext) {
  await page.setViewportSize({ width: 800, height: 1280 });
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page);
  await connect(page);
}

async function changeComputer(page: Page, name: string) {
  const picker = page.getByRole('button', { name: '选择电脑', exact: true });
  await picker.click();
  await page.getByRole('button', { name: `${name} 在线`, exact: true }).click();
  await expect(picker).toContainText(name);
  await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 20_000 });
}

async function signOut(page: Page, request: APIRequestContext) {
  await navigate(page, '设置');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '退出登录', exact: true }).click();
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(0);
  await expect(page.locator('.chat-device-session')).toHaveCount(0);
}

test('isolates identical new chats by computer and releases every draft at account sign-out',
  async ({ page, request }) => {
    await provideComputers(page, computers);
    await connectTablet(page, request);
    await fillDraft(page, 1);
    await resize(page, 861);
    await changeComputer(page, '另一台电脑');
    await resize(page, 860);
    await fillDraft(page, 2);
    await changeComputer(page, '我的工作电脑');
    await expectDraft(page, 1);
    await resize(page, 1280);
    await changeComputer(page, '另一台电脑');
    await expectDraft(page, 2);
    await signOut(page, request);
    const user = { id: 'second-owner', email: 'second-owner@example.test', role: 'user' };
    await page.route('**/auth/login', route => route.fulfill({ json: {
      accessToken: 'other-test-token', refreshToken: 'other-test-refresh', user,
    } }));
    await page.route('**/auth/me', route => route.fulfill({ json: user }));
    await page.getByPlaceholder('name@example.com').fill(user.email);
    await page.getByPlaceholder('输入登录密码').fill('local-test');
    await page.getByPlaceholder('输入登录密码').press('Enter');
    await page.getByRole('button', { name: '同意并登录' }).press('Enter');
    await expect(page.locator('.app-shell')).toBeVisible();
    await connect(page);
    await resize(page, 800);
    await expect(messageInput(page)).toHaveValue('');
    await expect(page.locator('.cs-composer-attachment, .chat-attachment-preview')).toHaveCount(0);
    expect(await submissions(request)).toEqual([]);
  });

test('preserves the active picker and composition across a resize without submitting',
  async ({ page, request }) => {
    await connectTablet(page, request);
    const input = messageInput(page);
    await input.fill('还没输入完');
    const picker = await choose(page, '相册');
    await resize(page, 1280);
    await picker.setFiles(image);
    await expect(page.locator('.chat-attachment-preview')).toHaveCount(1);
    await input.focus();
    await input.dispatchEvent('compositionstart');
    await resize(page, 860);
    await resize(page, 861);
    await input.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true });
    await resize(page, 860);
    await input.dispatchEvent('compositionend');
    await expect(input).toHaveValue('还没输入完');
    await page.locator('.chat-attachment-remove').click();
    await resize(page, 860);
    await expect(page.locator('.chat-attachment-preview')).toHaveCount(0);
    await expect(input).toHaveValue('还没输入完');
    expect(await submissions(request)).toEqual([]);
  });
