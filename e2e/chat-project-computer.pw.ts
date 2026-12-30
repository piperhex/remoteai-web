import { expect, test } from '@playwright/test';
import { checkProjectReview } from '../../desktop/e2e/project-computer-review';
import { checkBrowsingOutsideProject, selectStorefront } from '../../desktop/e2e/project-computer-files';
import { assertSurfaceReadable } from '../../desktop/e2e/chat-surface-theme-checks';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { connect, fixtureUrl, login, state } from './chat-helpers';
import { openChatTool } from './chat-tool-actions';
import { computers, provideComputers } from './chat-device-fixture';
import type { RemoteDevice } from '../src/types';

const viewer = '00000000-0000-4000-8000-000000000001';
// This suite can start alone, before Vite has transformed the desktop chat bundle.
test.use({ navigationTimeout: 120_000, launchOptions: testBrowserLaunchOptions({
  args: ['--enable-caret-browsing', '--blink-settings=caretBrowsingEnabled=true'],
  ignoreDefaultArgs: ['--hide-scrollbars'],
}) });

test('Android display keeps its own computer alongside a remote project and agent', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop', 'Android display is available in desktop layouts');
  const reset = await request.post(fixtureUrl + '/test/reset', { data: { webProject: true } });
  expect(reset.ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 930 });
  const [, host, other] = computers();
  const agent = { ...host, capabilities: ['remote-command'] };
  await provideComputers(page, () => [agent, { ...agent, deviceId: viewer, name: 'Windows 工作站' }, other]);
  await login(page);
  await connect(page);
  const hub = page.getByRole('button', { name: /^切换主机：/ });
  await hub.click();
  await page.locator(`[data-agent-for="${viewer}"]:visible`).click();
  await page.getByRole('menuitemradio', { name: /我的工作电脑/ }).click();
  const dialog = page.getByRole('dialog', { name: /在 Windows 工作站 上选择项目/ });
  await selectStorefront(dialog);
  await dialog.getByRole('button', { name: '选择文件夹' }).click();
  const project = page.getByRole('button', { name: '选择远程项目', exact: true });
  await expect(project).toContainText('storefront');
  const draft = page.getByRole('textbox', { name: '聊天消息', exact: true });
  await draft.fill('检查项目配置');
  const navigate = (name: string) => page.locator('.desktop-sidebar').getByRole('button', { name, exact: true }).click();
  await navigate('发现');
  await page.getByRole('button', { name: '连接手机', exact: true }).click();
  const display = page.getByRole('region', { name: 'Android 副屏' }).getByRole('button', { name: '选择电脑' });
  await display.click();
  await page.getByRole('menuitemradio', { name: '另一台电脑 在线' }).click();
  await expect(display).toContainText('另一台电脑');
  await navigate('Agent Hub');
  await expect(hub).toHaveAccessibleName('切换主机：Windows 工作站 · 我的工作电脑');
  await expect(project).toContainText('storefront');
  await expect(draft).toHaveValue('检查项目配置');
  await navigate('发现');
  await page.getByRole('button', { name: '连接手机', exact: true }).click();
  await expect(display).toContainText('另一台电脑');
});

for (const dark of [false, true]) for (const font of [14, 20]) {
  for (const engine of ['Codex', 'Claude', 'Gemini']) {
    test(`${engine} project computer on Web ${dark ? 'dark' : 'light'} ${font}px`, async ({ page, request }, info) => {
      const codex = engine === 'Codex';
      const prefix = engine === 'Claude' ? 'web' : engine.toLowerCase() + '-web';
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
      const [offline, host, other] = computers();
      const agent: RemoteDevice = { ...host, capabilities: ['remote-command'] };
      await provideComputers(page, () => [
        agent, { ...agent, deviceId: viewer, name: 'Windows 工作站' }, offline, other,
        ...Array.from({ length: many ? 18 : 0 }, (_, index) =>
          ({ ...agent, deviceId: 'studio-' + index, name: 'Studio ' + (index + 1) })),
      ]);
      await login(page);
      await connect(page);
      const selector = page.locator('.cli-gui-engine:visible');
      await expect(selector).toContainText('Codex GUI');
      if (!codex) {
        await selector.click();
        await page.getByRole('menuitem', { name: engine + ' GUI' }).click();
        await expect(selector).toContainText(engine + ' GUI');
      }
      const more = page.getByRole('button', { name: '更多项目选项' });
      const trigger = page.getByRole('button', { name: /^切换主机：/ });
      await expect(page.getByRole('button', { name: '项目电脑', exact: true })).toHaveCount(0);
      await trigger.click();
      const mode = page.locator(`[data-agent-for="${viewer}"]:visible`);
      await expect(mode).toHaveText('本地');
      const search = page.getByRole('textbox', { name: '搜索主机' });
      await expect(search).toBeFocused();
      await expect(page.locator('.adm-toast-mask')).toHaveCount(0);
      await assertSurfaceReadable(mode);
      await capture('hosts');
      await mode.locator('svg').click();
      const menu = page.getByRole('menu', { name: '选择运行 Agent 的电脑' });
      const windows = menu.getByRole('menuitemradio', { name: /Windows 工作站/ });
      await expect(windows).toBeEnabled();
      await expect(menu.getByRole('menuitemradio').first()).toHaveAccessibleName(/Windows 工作站/);
      await expect(windows).toContainText('本地');
      await expect(windows).toHaveAttribute('aria-checked', 'true');
      await expect(menu.getByRole('menuitemradio', { name: /离线电脑/ })).toBeDisabled();
      await expect(menu.getByRole('menuitemradio', { name: /另一台电脑/ })).toBeDisabled();
      await expect(windows).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
      await expect(search).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
      await expect(page.locator('.adm-toast-mask')).toHaveCount(0);
      await capture('computers');
      expect(await menu.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(many);
      expect(await menu.evaluate(el => Math.round(el.parentElement!.getBoundingClientRect().right
        - el.getBoundingClientRect().right))).toBe(0);
      if (many) {
        await menu.hover(); await page.mouse.wheel(0, 3000);
        await expect(menu.getByRole('menuitemradio').last()).toBeInViewport();
        await capture('last');
      }
      await search.fill('我的工作电脑');
      const agentRow = menu.getByRole('menuitemradio', { name: /我的工作电脑/ });
      await agentRow.click();
      const dialog = page.getByRole('dialog', { name: /在 Windows 工作站 上选择项目/ });
      await selectStorefront(dialog);
      await capture('folder');
      await dialog.getByRole('button', { name: '选择文件夹' }).click();
      await expect(dialog).toBeHidden();
      const bound = page.getByRole('button', { name: '选择远程项目', exact: true }).filter({ hasText: 'storefront' });
      if (await more.isVisible() && !await bound.isVisible()) await more.click();
      await expect(bound).toBeEnabled();
      await expect(page.getByText('windows-main', { exact: true }).first()).toBeVisible();
      await assertSurfaceReadable(bound);
      await capture('bound');
      if (await more.isVisible() && await more.getAttribute('aria-expanded') === 'true') await more.click();
      await trigger.click();
      await expect(search).toBeFocused();
      await expect(mode).toHaveText('远程');
      await assertSurfaceReadable(mode);
      await capture('remote');
      await mode.locator('span').click();
      await expect(agentRow).toHaveAttribute('aria-checked', 'true');
      await agentRow.press('Escape');
      await expect(mode).toBeFocused();
      await mode.press('Escape');
      await expect(trigger).toBeFocused();
      const input = page.getByRole('textbox', { name: '聊天消息', exact: true });
      if (font === 20) {
        await more.click();
        await expect(bound).toBeEnabled();
        if (dark) await input.focus();
        else await input.click();
        await expect(more).toHaveAttribute('aria-expanded', 'false');
      }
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
      if (font === 14) await checkProjectReview(page, { bound, engine, selector, capture });
      if (font === 14) {
        await page.getByRole('button', { name: '文件浏览', exact: true }).first().click();
        await page.getByRole('treeitem', { name: 'notes.txt', exact: true }).click();
        const file = page.getByRole('textbox', { name: '文件内容', exact: true });
        await expect(file).toContainText('Windows project notes');
        await file.fill('Saved on Windows');
        await page.getByRole('button', { name: '保存', exact: true }).click();
        await expect(page.getByText('已保存', { exact: true }).first()).toBeVisible();
        await capture('saved');
        if (codex) await checkBrowsingOutsideProject(page, capture);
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
      } else {
        const cli = engine.toLowerCase();
        expect(operations).toContainEqual(expect.objectContaining({ operation: 'cliGui',
          request: expect.objectContaining({ action: 'create', engine: cli, cwd }) }));
        expect(operations).toContainEqual(expect.objectContaining({ operation: 'cliGui',
          request: expect.objectContaining({ action: 'send', engine: cli,
            attachments: [expect.objectContaining({ name: 'README.md', path: cwd + '/README.md' })] }) }));
        expect(operations).toContainEqual(expect.objectContaining({ operation: 'cliGui',
          request: expect.objectContaining({ action: 'approve', engine: cli,
            actionId: engine === 'Gemini' ? 'proceed_once' : 'once:exact' }) }));
      }
      expect(operations).toContainEqual(expect.objectContaining({ operation: 'agentProjectForward', deviceId: viewer,
        input: expect.objectContaining({ operation: 'guiTerminalOpen', cwd: 'F:/projects/storefront' }) }));
      if (font === 14) expect(operations).toContainEqual(expect.objectContaining({ operation: 'agentProjectForward',
        deviceId: viewer,
        input: expect.objectContaining({ operation: 'projectFileWrite', text: 'Saved on Windows' }) }));
      expect(operations.some(op =>
        op.operation === 'guiTerminalOpen' || op.operation === 'projectFileWrite'
        || op.operation === 'guiTaskReview')).toBe(false);
      if (font === 14) {
        await page.getByRole('button', { name: '关闭终端 1', exact: true }).click();
        await trigger.click();
        await expect(mode).toHaveText('远程');
        const row = page.getByRole('menuitemradio', { name: /我的工作电脑/ });
        await row.getByText('我的工作电脑').click();
        await expect(menu).toHaveCount(0);
        await expect(trigger).toHaveAccessibleName('切换主机：我的工作电脑');
        await expect(bound).toBeHidden();
        await trigger.click();
        await expect(search).toBeFocused();
        await expect(mode).toHaveText('本地');
        await expect(row).toHaveAttribute('aria-checked', 'true');
        await capture('direct');
      }
    });
  }
}
