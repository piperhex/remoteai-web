import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { connect, login } from './chat-helpers';
import { checkRemoteAccountPrompt } from '../../desktop/e2e/gui-account-prompt-check';

test('Agent Hub Web prompts to choose a GUI account even with cached models', async ({ page, request }, info) => {
  const fixture = process.env.CHAT_TEST_FIXTURE_URL ?? 'http://127.0.0.1:1498';
  await page.setViewportSize({ width: 1280, height: 800 });
  try {
    expect((await request.post(fixture + '/test/reset', { data: { noGuiAccount: true } })).ok()).toBe(true);
    await login(page);
    await connect(page);
    await checkRemoteAccountPrompt(page, info, 'web', expect);
  } finally {
    await request.post(fixture + '/test/reset');
  }
});

for (const large of [false, true]) {
  test(`Agent Hub Web navigation ${large ? 'dark enlarged narrow' : 'light default'}`, async ({ page }, info) => {
    await page.setViewportSize({ width: large ? 1024 : 1440, height: 900 });
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.route('https://fonts.gstatic.com/**', route => route.abort());
    await page.addInitScript(large => {
      localStorage.setItem('codex-switch.web.theme.v1', large ? 'dark' : 'light');
      localStorage.setItem('codex-switch:global-font-size', large ? '20' : '14');
    }, large);
    await login(page);
    const navigation = page.locator('.desktop-sidebar nav');
    await expect(navigation.getByText('Agent Hub', { exact: true })).toBeVisible();
    await connect(page);
    await expect(page.locator('.chat-sidebar-heading h2')).toHaveText('Agent Hub');
    await expect(page.getByRole('radio', { name: '最近', exact: true })).toBeChecked();
    await expect(page.locator('.adm-toast-mask')).toHaveCount(0);
    await expect(page.locator('.cli-gui-engine:visible')).toContainText('0.155.0');
    const sidebar = page.locator('.chat-sidebar');
    await checkConversationSync(page, info);
    await sidebar.getByRole('button', { name: '管理分组', exact: true }).click();
    const manager = page.getByRole('dialog', { name: '管理分组' });
    await expect(manager).toBeVisible();
    await manager.locator('.ant-modal-close').click();
    await expect(manager).toBeHidden();
    await sidebar.locator('.ant-segmented-item').filter({ hasText: '已归档' }).click();
    await expect(sidebar.getByRole('radio', { name: '已归档', exact: true })).toBeChecked();
    await page.screenshot({ path: info.outputPath('archived.png'), animations: 'disabled' });
    await sidebar.locator('.ant-segmented-item').filter({ hasText: '最近' }).click();
    const search = sidebar.getByRole('button', { name: '搜索聊天' });
    await search.click();
    await expect(sidebar.getByRole('textbox', { name: '搜索聊天' })).toBeFocused();
    await page.screenshot({ path: info.outputPath('search.png'), animations: 'disabled' });
    await search.click();
    await expect(sidebar.getByRole('textbox')).toHaveCount(0);
    await sidebar.getByRole('button', { name: '新对话', exact: true }).click();
    const input = page.getByRole('textbox', { name: '聊天消息' });
    await input.fill('保留草稿 Focus draft');
    await navigation.getByText('设置', { exact: true }).click();
    await navigation.getByText('Agent Hub', { exact: true }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('保留草稿 Focus draft');
    const evidence = resolve('../../.codex-tmp/agent-hub-focus');
    await mkdir(evidence, { recursive: true });
    const prefix = `web-app-${large ? 'dark-large-narrow' : 'light-default'}`;
    await page.screenshot({ path: resolve(evidence, `${prefix}-menu.png`), animations: 'disabled' });
    await page.locator('.cli-gui-engine:visible').focus();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(input).toBeFocused();
    await page.screenshot({ path: resolve(evidence, `${prefix}-activation.png`),
      animations: 'disabled' });

    await checkChatFocusMode(page, info, !large);
  });
}

async function checkConversationSync(page: Page, info: TestInfo) {
  const navigation = page.locator('.chat-sidebar').getByRole('navigation');
  await expect(navigation.getByRole('button')).toHaveText(['新对话', '对话同步']);
  const syncButton = { name: '对话同步', exact: true };
  await expect(page.locator('.chat-header').getByRole('button', syncButton)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('sync-navigation.png'), animations: 'disabled' });
  const trigger = navigation.getByRole('button', syncButton);
  await trigger.click();
  const dialog = page.getByRole('dialog', syncButton);
  const projects = dialog.getByRole('region', syncButton);
  await expect(projects.getByText('F:/projects/remoteai', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('sync-dialog.png'), animations: 'disabled' });
  await dialog.locator('.ant-modal-close').click();
  await expect(dialog).toBeHidden();
}

async function checkChatFocusMode(page: Page, info: TestInfo, iconMenu: boolean) {
  const menu = page.locator('.desktop-sidebar');
  if (iconMenu) await menu.locator('.main-menu-toggle').click();
  const originalWidth = (await menu.boundingBox())!.width;
  const heading = page.locator('.chat-sidebar-heading');
  const enter = heading.getByRole('button', { name: '进入专注模式' });
  const exit = page.getByRole('button', { name: '退出专注模式' });
  const enterBox = (await enter.boundingBox())!;
  const refreshBox = (await heading.getByRole('button', { name: '刷新聊天' }).boundingBox())!;
  expect(enterBox.x + enterBox.width).toBeLessThanOrEqual(refreshBox.x);
  expect(enterBox.y + enterBox.height / 2).toBeCloseTo(refreshBox.y + refreshBox.height / 2, 0);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: info.outputPath('menu-visible.png'), animations: 'disabled' });
  await enter.click();
  await expect(menu).toBeHidden();
  await expect(exit).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.content-shell')).toHaveCSS('margin-left', '0px');
  expect((await page.locator('.chat-sidebar').boundingBox())!.x).toBe(0);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: info.outputPath('menu-hidden.png'), animations: 'disabled' });
  await exit.click();
  await expect(menu).toBeVisible();
  expect((await menu.boundingBox())!.width).toBe(originalWidth);
  await enter.click();
  await page.getByRole('button', { name: '收起聊天列表', exact: true }).click();
  await expect(page.locator('.chat-sidebar')).toBeHidden();
  await expect(page.locator('.chat-header').getByRole('button', { name: '退出专注模式' })).toBeVisible();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: info.outputPath('menu-and-chat-list-hidden.png'), animations: 'disabled' });
  await exit.press('Enter');
  await expect(menu).toBeVisible();
  expect((await menu.boundingBox())!.width).toBe(originalWidth);
  await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留草稿 Focus draft');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.mobile-tabbar')).toBeVisible();
  await expect(page.getByRole('button', { name: /专注模式/ })).toHaveCount(0);
}
