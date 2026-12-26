import { expect, test, type Locator, type Page } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { testText } from '../../../scripts/i18n-fixture.mjs';
import { connect, fixtureUrl, login, openChatList, send } from './chat-helpers';

test.use({ launchOptions: testBrowserLaunchOptions({ args: ['--blink-settings=caretBrowsingEnabled=true'] }) });

for (const dark of [false, true]) {
  const style = dark ? 'dark' : 'light';
  const font = dark ? 20 : 14;
  test(`desktop WebSocket settings stay independent during an active reply in ${style}`, async ({ page, request }, info) => {
    test.skip(info.project.name !== 'desktop', 'The device proxy settings are part of the desktop workspace.');
    await request.post(fixtureUrl + '/test/reset');
    await page.setViewportSize({ width: dark ? 1050 : 1360, height: dark ? 820 : 900 });
    await page.addInitScript(({ font, style }) => {
      localStorage.setItem('codex-switch.web.theme.v1', style);
      localStorage.setItem('codex-switch:global-font-size', String(font));
    }, { font, style });
    page.setDefaultNavigationTimeout(60_000);
    await login(page);
    await connect(page);
    await openChatList(page);
    await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
    await send(page, 'slow websocket settings');
    await expect(page.getByRole('button', { name: '暂停生成' })).toBeVisible();
    const open = async () => {
      await page.getByRole('button', { name: testText('client.workspaceSettings.codexGuiSettings'), exact: true }).click();
      await page.getByRole('tab', { name: testText('client.proxyWebSocket.tab'), exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCSS('transform', 'none');
    };
    const capture = (state: string) => page.screenshot({
      path: `../../.codex-tmp/proxy-websockets/web-${style}-${font}-${state}.png`,
      animations: 'disabled', caret: 'initial',
    });
    await open();
    const hub = page.getByRole('switch', { name: testText('client.proxyWebSocket.agentHub') });
    const local = page.getByRole('switch', { name: testText('client.proxyWebSocket.local') });
    const idle = page.getByLabel(testText('client.proxyWebSocket.idleDisconnect'), { exact: true });
    await expect(hub).toBeEnabled();
    await expect(local).toBeEnabled();
    await expect(hub).toBeChecked();
    await expect(local).toBeChecked();
    await expect(idle).toHaveValue('5');
    await expect(idle).toBeInViewport();
    await capture('default');
    await idle.fill('12');
    await idle.press('Tab');
    await expect(idle).toBeEnabled();
    await hub.click();
    await expect(hub).not.toBeChecked();
    await expect(idle).toHaveCount(0);
    await expect(local).toBeChecked();
    await local.click();
    await expect(local).not.toBeChecked();
    await expect(hub).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    await expect(page.getByRole('heading', { name: testText('client.proxyWebSocket.local') }))
      .toHaveCSS('font-size', font + 'px');
    const reuse = page.getByRole('switch', { name: testText('client.proxyImageReuse.agentHub') });
    const external = page.getByRole('switch', { name: testText('client.proxyImageReuse.local') });
    await expect(reuse).toBeChecked();
    await expect(external).toBeChecked();
    await expect(external).toBeInViewport();
    await capture('off');
    await reuse.click();
    await expect(reuse).not.toBeChecked();
    await expect(external).toBeChecked();
    await expect(hub).not.toBeChecked();
    await hub.click();
    await expect(hub).toBeChecked();
    await expect(idle).toHaveValue('12');
    await expect(local).not.toBeChecked();
    await capture('independent');
    await local.click();
    await expect(local).toBeChecked();
    await page.locator('.ant-modal-close').click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await open();
    await expect(hub).toBeChecked();
    await expect(local).toBeChecked();
    await expect(reuse).not.toBeChecked();
    await external.click();
    await expect(external).not.toBeChecked();
    await expect(idle).toHaveValue('12');
    await capture('on');
    await reuse.click();
    await expect(reuse).toBeChecked();
    await expect(external).not.toBeChecked();
    await external.click();
    await expect(external).toBeChecked();
    const images = page.getByRole('tab', { name: testText('client.imageGeneration.title'), exact: true });
    await images.click();
    await expect(images).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: testText('client.proxyWebSocket.tab'), exact: true }).click();
    await expect(hub).toBeChecked();
    await expect(local).toBeChecked();
    await hub.click();
    await expect(hub).not.toBeChecked();
    await expect(idle).toHaveCount(0);
    await expect(local).toBeChecked();
    await local.click();
    await expect(local).not.toBeChecked();
    await page.locator('.ant-modal-close').click();
    const draft = page.getByRole('textbox', { name: '聊天消息', exact: true });
    await draft.fill('检查光标');
    await draft.press('ArrowLeft');
    await expect(draft).toBeFocused();
    await expect(draft).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  });
}

async function checkNarrowWidths(page: Page, warning: Locator, capture: (width: number) => Promise<unknown>) {
  const initial = page.viewportSize()!;
  for (const width of [861, 990]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => warning.evaluate(row => {
      const time = row.querySelector('time')!.getBoundingClientRect();
      const actions = row.querySelector('.chat-error-actions')!.getBoundingClientRect();
      const aligned = Math.abs(time.y + time.height / 2 - actions.y - actions.height / 2) < 3;
      return aligned && row.scrollWidth <= row.clientWidth
        && Math.abs(actions.right - row.getBoundingClientRect().right) < 1;
    })).toBe(true);
    await capture(width);
  }
  await page.setViewportSize(initial);
}

for (const style of ['light', 'dark']) {
  test(`WebSocket interruption offers a cancellable countdown in ${style}`, async ({ page, request }, info) => {
    const mobile = info.project.name === 'mobile';
    const font = style === 'light' ? 14 : mobile ? 18 : 20;
    await page.addInitScript(({ style, font }) => {
      localStorage.setItem('codex-switch.web.theme.v1', style);
      localStorage.setItem('codex-switch:global-font-size', String(font));
    }, { style, font });
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    page.setDefaultNavigationTimeout(60_000);
    await request.post(`${fixtureUrl}/test/reset`);
    await login(page);
    await connect(page);
    await openChatList(page);
    await page.getByText('移动端聊天体验', { exact: true }).click();
    await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
    await expect(page.getByText('欢迎回来', { exact: true })).toHaveCount(0);
    const threadId = 'demo-chat';
    const turnId = 'socket-drop';
    const key = 'client.proxyWebSocket.interrupted';
    const notice = testText(key);
    const emit = (method: string, params: Record<string, unknown>) =>
      request.post(`${fixtureUrl}/test/chat-event`, { data: { method, params: { threadId, ...params } } });
    await emit('turn/started', { turn: { id: turnId, status: 'inProgress', items: [
      { id: 'question', type: 'userMessage', text: '检查连接。' },
    ] } });
    const error = {
      eventId: 'socket-error',
      occurredAtMs: new Date(2026, 11, 26, 23, 2, 41).getTime(),
      message: JSON.stringify({ type: 'error', status: 400, error: {
        message: key, code: 'upstream_disconnected', proxy_reason: 'service_restart',
      } }),
    };
    await emit('error', { turnId, willRetry: false, error });
    await emit('turn/completed', { turn: { id: turnId, status: 'failed', error, items: [],
      connectionRetry: { errorId: error.eventId, attempt: 5, retryAtMs: Date.now() + 10_000 } } });
    const capture = (state: string) => page.screenshot({
      path: `../../.codex-tmp/proxy-websockets/web-${info.project.name}-${style}-${font}-${state}.png`,
      animations: 'disabled', caret: 'initial',
    });
    const stop = page.getByRole('button', { name: testText('client.composer.stopAutomaticRetries') });
    await expect(stop).toBeEnabled();
    await expect(page.getByText(testText('client.chat.connectionInterruptedCodexIsRetrying'))).toBeVisible();
    await expect(page.getByText(notice, { exact: true })).toHaveCount(0);
    const unfinished = page.getByText(testText('client.chatReliability.taskUnfinished'), { exact: true });
    await expect(unfinished).toHaveCount(0);
    await expect(page.getByText('欢迎回来', { exact: true })).toHaveCount(0);
    const warning = page.locator('.chat-turn-error[data-interrupted]');
    expect(await warning.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await capture('automatic');
    if (!mobile) await checkNarrowWidths(page, warning, width => capture(`automatic-width-${width}`));
    await stop.click();
    await expect(stop).toHaveCount(0);
    await expect(unfinished).toBeVisible();
    await expect(page.getByRole('button', { name: '重试', exact: true })).toBeEnabled();
    await expect(page.getByText('欢迎回来', { exact: true })).toHaveCount(0);
    await expect(page.getByText(notice, { exact: true })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(key);
    await expect(warning.locator('time')).toHaveText('23:02:41');
    expect(await warning.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    if (mobile) {
      await expect(warning).toHaveCSS('color', style === 'dark' ? 'rgb(239, 189, 105)' : 'rgb(201, 108, 61)');
    } else {
      const row = (await page.locator('.chat-entry-error').boundingBox())!;
      const actions = (await warning.locator('.chat-error-actions').boundingBox())!;
      expect(actions.x + actions.width).toBeCloseTo(row.x + row.width, 0);
    }
    await capture('interrupted');
    if (!mobile) await checkNarrowWidths(page, warning, width => capture(`width-${width}`));
    await page.getByRole('button', { name: '查看报错详情' }).click();
    const details = page.locator('.chat-interruption-details');
    await expect(details).toHaveText(testText('client.proxyWebSocket.serviceRestart'));
    expect(await details.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(details.getByRole('button', { name: testText('client.chat.copyErrorDetails') })).toBeVisible();
    if (!mobile) {
      const dialog = page.getByRole('dialog');
      await expect(dialog).not.toHaveClass(/(?:zoom|fade)-(?:enter|appear)/);
      await expect(dialog).toHaveCSS('opacity', '1');
      await expect(dialog).toHaveCSS('transform', 'none');
    }
    await expect(details).toBeInViewport();
    await expect(page.locator('body')).not.toContainText(key);
    await capture('details');
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.getByText(notice, { exact: true })).toBeVisible();
  });
}
