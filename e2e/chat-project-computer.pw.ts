import { expect, test } from '@playwright/test';
import { assertSurfaceReadable } from '../../desktop/e2e/chat-surface-theme-checks';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { connect, fixtureUrl, login, state } from './chat-helpers';
import { openChatTool } from './chat-tool-actions';

const viewer = '00000000-0000-4000-8000-000000000001';
// This suite can start alone, before Vite has transformed the desktop chat bundle.
test.use({ navigationTimeout: 120_000, launchOptions: testBrowserLaunchOptions({
  args: ['--enable-caret-browsing', '--blink-settings=caretBrowsingEnabled=true'],
  ignoreDefaultArgs: ['--hide-scrollbars'],
}) });

for (const dark of [false, true]) for (const font of [14, 20]) {
  for (const engine of ['Codex', 'Claude']) {
    test(`${engine} project computer on Web ${dark ? 'dark' : 'light'} ${font}px`, async ({ page, request }, info) => {
      const codex = engine === 'Codex';
      const prefix = codex ? 'codex-web' : 'web';
      test.skip(info.project.name !== 'desktop', 'The composer project bar is for desktop layouts');
      const many = dark !== (font === 20);
      const reset = await request.post(fixtureUrl + '/test/reset', { data: { webProject: many ? 'many' : true } });
      expect(reset.ok()).toBe(true);
      const capture = (name: string) => page.screenshot({ animations: 'disabled', caret: 'initial',
        path: process.env.PROJECT_TEST_SCREENSHOTS
          ? `${process.env.PROJECT_TEST_SCREENSHOTS}/${prefix}-${dark ? 'dark' : 'light'}-${font}-${name}.png`
          : info.outputPath(name + '.png') });
      await page.setViewportSize({ width: font === 14 ? 1440 : 1060, height: 930 });
      await page.addInitScript(({ dark, font }) => {
        localStorage.setItem('codex-switch.web.theme.v1', dark ? 'dark' : 'light');
        localStorage.setItem('codex-switch:global-font-size', String(font));
      }, { dark, font });
      await login(page);
      await connect(page);
      const selector = page.locator('.cli-gui-engine:visible');
      await expect(selector).toContainText('Codex GUI');
      if (!codex) {
        await selector.click();
        await page.getByRole('menuitem', { name: 'Claude GUI' }).click();
        await expect(selector).toContainText('Claude GUI');
      }
      const more = page.getByRole('button', { name: '更多项目选项' });
      if (await more.isVisible()) await more.click();
      await page.getByRole('button', { name: '项目电脑', exact: true }).click();
      const menu = page.getByRole('menu', { name: '项目电脑' });
      const windows = menu.getByRole('menuitemradio', { name: /Windows 工作站/ });
      await expect(windows).toBeEnabled();
      await expect(menu.getByRole('menuitemradio', { name: /MacBook/ })).toBeDisabled();
      const search = page.getByRole('textbox', { name: '搜索主机' });
      await expect(search).toBeFocused();
      await expect(windows).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
      await expect(search).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
      await capture('computers');
      expect(await menu.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(many);
      expect(await menu.evaluate(el => Math.round(el.parentElement!.getBoundingClientRect().right
        - el.getBoundingClientRect().right))).toBe(0);
      if (many) {
        await menu.hover(); await page.mouse.wheel(0, 3000);
        await expect(menu.getByRole('menuitemradio').last()).toBeInViewport();
        await capture('last');
      }
      await search.fill('Windows');
      await windows.click();
      const dialog = page.getByRole('dialog', { name: /在 Windows 工作站 上选择项目/ });
      await dialog.getByRole('option', { name: /storefront/ }).click();
      await capture('folder');
      await dialog.getByRole('button', { name: '选择文件夹' }).click();
      await expect(dialog).toBeHidden();
      const bound = page.getByRole('button', { name: '项目 · Windows 工作站', exact: true });
      if (await more.isVisible() && !await bound.isVisible()) await more.click();
      await expect(bound).toBeEnabled();
      await expect(page.getByText('windows-main', { exact: true }).first()).toBeVisible();
      await assertSurfaceReadable(bound);
      await capture('bound');
      if (await more.isVisible() && await more.getAttribute('aria-expanded') === 'true') await more.click();
      const input = page.getByRole('textbox', { name: '聊天消息', exact: true });
      await input.fill('%README');
      const mentions = page.getByRole('menu', { name: '项目文件', exact: true });
      await expect(mentions.getByRole('menuitem', { name: /README.md/ }).first()).toBeVisible();
      await mentions.getByRole('menuitem', { name: /README.md/ }).first().click();
      await expect(mentions).toBeHidden();
      await input.fill('请在 Windows 工作站上检查 storefront。');
      await page.getByRole('button', { name: '发送消息', exact: true }).click();
      if (!codex) await expect(page.getByText(/已经检查现有代码/).first()).toBeVisible();
      if (await more.isVisible() && !await bound.isVisible()) await more.click();
      await expect(bound).toBeDisabled();
      if (await more.isVisible() && await more.getAttribute('aria-expanded') === 'true') await more.click();
      const prompt = page.getByText('文件修改', { exact: true }).first();
      await expect(prompt).toBeVisible();
      await expect(page.locator('.chat-approval pre').first()).toContainText('+ npm run dev');
      await assertSurfaceReadable(page.locator('.chat-approval pre').first());
      await capture('chat');
      await page.getByRole('button', { name: '允许这一次', exact: true }).click();
      await expect(prompt).toBeHidden();
      if (codex && font === 14) {
        await expect(page.getByText(/已编辑 1 个文件/).first()).toBeVisible({ timeout: 12_000 });
        await page.getByRole('button', { name: '新对话', exact: true }).first().click();
        await expect(bound).toBeHidden();
        await page.getByText('检查 storefront 项目', { exact: true }).first().click();
        await expect(bound).toBeDisabled({ timeout: 12_000 });
        await expect(page.getByText(/已编辑 1 个文件/).first()).toBeVisible({ timeout: 12_000 });
        await capture('restored');
        await page.getByRole('button', { name: '验收结果', exact: true }).first().click();
        const panel = page.locator('.chat-review-panel');
        await expect(panel).toContainText('windows-ci', { timeout: 15_000 });
        await expect(panel.getByRole('button', { name: '预览恢复' })).toHaveCount(0);
        await capture('checks');
        await page.getByRole('button', { name: '关闭详情抽屉', exact: true }).click();
      }
      if (font === 14) {
        await page.getByRole('button', { name: '文件浏览', exact: true }).first().click();
        await page.getByRole('treeitem', { name: 'notes.txt', exact: true }).click();
        const file = page.getByRole('textbox', { name: '文件内容', exact: true });
        await expect(file).toContainText('Windows project notes');
        await file.fill('Saved on Windows');
        await page.getByRole('button', { name: '保存', exact: true }).click();
        await expect(page.getByText('已保存', { exact: true }).first()).toBeVisible();
        await capture('saved');
        await page.getByRole('button', { name: '关闭详情抽屉', exact: true }).click();
      }
      await openChatTool(page, '终端');
      await expect(page.locator('.xterm-rows')).toContainText('Windows PowerShell', { timeout: 15_000 });
      await capture('terminal');
      const { operations } = await state(request);
      const cwd = 'remoteai-project://' + viewer + '/F:/projects/storefront';
      if (codex) {
        expect(operations).toContainEqual(expect.objectContaining({ operation: 'start', cwd }));
        expect(operations).toContainEqual(expect.objectContaining({ operation: 'send',
          attachments: [expect.objectContaining({ name: 'README.md', path: cwd + '/README.md' })] }));
      } else expect(operations).toContainEqual(expect.objectContaining({ operation: 'cliGui',
        request: expect.objectContaining({ action: 'create', engine: 'claude', cwd }) }));
      expect(operations).toContainEqual(expect.objectContaining({ operation: 'agentProjectForward', deviceId: viewer,
        input: expect.objectContaining({ operation: 'guiTerminalOpen', cwd: 'F:/projects/storefront' }) }));
      if (font === 14) expect(operations).toContainEqual(expect.objectContaining({ operation: 'agentProjectForward',
        deviceId: viewer,
        input: expect.objectContaining({ operation: 'projectFileWrite', text: 'Saved on Windows' }) }));
      expect(operations.some(op =>
        op.operation === 'guiTerminalOpen' || op.operation === 'projectFileWrite')).toBe(false);
    });
  }
}
