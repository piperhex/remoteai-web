import { expect, type Locator, type Page, type APIRequestContext, type TestInfo } from '@playwright/test';
import { connect, send, settled, screenshot, fixtureUrl } from './chat-helpers';

async function checkTransport(panel: Locator, relay: boolean) {
  const transport = panel.locator('.connection-health-direct h3 .connection-health-transport');
  if (relay) return expect(transport).toHaveCount(0);
  await expect(transport).toHaveText('WebRTC');
  await transport.evaluate(node => node.scrollIntoView({ block: 'center' }));
  await expect(transport).toBeInViewport({ ratio: 1 });
}

export async function reliabilityJourney(page: Page, request: APIRequestContext, info: TestInfo) {
  await connect(page);
  await expect(page.locator('.chat-task-status')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 16_000 });
  await expect(page.locator('.chat-header').getByText('连接体检', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^(P2P|Relay) · 连接体检$/ }).click();
  await expect(page.getByRole('listitem', { name: '账号登录 · 正常', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: '电脑在线 · 正常', exact: true })).toBeVisible();
  await expect(page.getByRole('listitem', { name: '电脑聊天 · 正常', exact: true })).toBeVisible();
  const relay = info.title.endsWith('over relay');
  await expect(page.getByText(relay ? '已通过中转连接' : '已直连电脑', { exact: true })).toBeVisible();
  const panel = page.locator('.connection-health');
  const desktop = page.viewportSize()!.width >= 768;
  await expect(panel.locator('.connection-health-steps')).toHaveCSS('display', desktop ? 'grid' : 'flex');
  // Desktop uses two columns; each text area stays compact after the opening animation settles.
  const copy = panel.locator('.connection-health-copy p, .connection-health-addresses p');
  await expect.poll(() => copy.evaluateAll(nodes =>
    Math.max(...nodes.map(node => node.getBoundingClientRect().width)))).toBeLessThanOrEqual(400);
  await expect.poll(() => panel.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await expect(panel.getByText('正常', { exact: true })).toHaveCount(4);
  await expect(panel.getByText('连接正常，可以发送任务', { exact: true })).toBeVisible();
  await expect(panel.getByText('本机公网 IP 和端口', { exact: true })).toBeVisible();
  await expect(panel.getByText('电脑公网 IP 和端口', { exact: true })).toBeVisible();
  await checkTransport(panel, relay);
  await screenshot(page, info, 'connection-health', 'initial');
  await checkAttempts(page, info, relay);
  await send(page, 'approval accept');
  await expect(page.getByRole('button', { name: '允许这一次' })).toBeVisible();
  await expect(page.locator('.chat-task-status')).toHaveCount(0);
  await page.getByRole('button', { name: '允许这一次' }).click();
  await settled(page);
  await expect(page.locator('.chat-task-status')).toHaveCount(0);
  await screenshot(page, info, 'result-ready');
  await send(page, 'approval accept again');
  await expect(page.getByRole('button', { name: '允许这一次' })).toBeVisible();
  await expect(page.locator('.chat-task-status')).toHaveCount(0);
  await request.post(`${fixtureUrl}/test/connection-block`, { data: { blocked: true } });
  try {
    await checkRecovery(page, info);
  } finally {
    await request.post(`${fixtureUrl}/test/connection-block`, { data: { blocked: false } });
  }
  await expect(page.getByRole('button', { name: '允许这一次' })).toBeEnabled({ timeout: 40_000 });
  await expect(page.locator('.chat-task-status')).toHaveCount(0);
  await page.getByRole('button', { name: '允许这一次' }).click();
  await settled(page);
  await expect(page.locator('.chat-task-status')).toHaveCount(0);
}

/** The standalone browser never has a native traversal grant, including during a dual outage. */
export async function checkBrowserRecovery(page: Page, info: TestInfo) {
  const resume = await page.evaluateHandle(() => {
    const original = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, data: unknown) {
      if (this.label !== 'codex-chat-v1') Reflect.apply(original, this, [data]);
    };
    return () => { RTCDataChannel.prototype.send = original; };
  });
  const direct = page.locator('.connection-health-direct');
  const summary = page.locator('.connection-health-summary');
  const names = direct.locator('.connection-health-path .connection-health-transport');
  try {
    await expect(direct.locator('h3')).toContainText('0/2', { timeout: 10_000 });
    await expect(summary).toContainText('已通过中转连接');
    await expect(names).toHaveText(['WebRTC', 'WebRTC']);
    await expect(direct.locator('.connection-health-path-status')).toHaveText(['正在重新连接', '正在重新连接']);
    await expect(direct.locator('dd')).toHaveCount(0);
    await screenshot(page, info, 'browser-retry', 'initial');
  } finally {
    await resume.evaluate(restore => restore());
    await resume.dispose();
  }
  await expect(direct.locator('h3')).toContainText('2/2', { timeout: 20_000 });
  await expect(summary).toContainText('已直连电脑', { timeout: 10_000 });
  await expect(names).toHaveText(['WebRTC', 'WebRTC']);
  await expect(direct.locator('dd')).toHaveCount(4);
  await screenshot(page, info, 'browser-recovered', 'initial');
}

async function checkRecovery(page: Page, info: TestInfo) {
  await expect(page.locator('.chat-task-status')).toContainText('任务状态待更新');
  await page.locator('.chat-connection-status').click();
  await expect(page.getByRole('listitem', { name: '连接线路 · 待确认', exact: true })).toBeVisible();
  await expect(page.locator('.connection-health-summary')).not.toHaveClass(/health-ok/);
  await expect(page.locator('.connection-health-transport')).toHaveCount(0);
  const entry = page.getByRole('button', { name: 'Relay 和 P2P 尝试日志' });
  await entry.click({ trial: true });
  await screenshot(page, info, 'connection-recovery', 'initial');
  await entry.click();
  const log = page.getByRole('region', { name: '连接尝试日志' });
  await expect(log).toContainText('开始尝试直连');
  await expect(log).toContainText(/连接已中断|连接失败|正在重新连接/);
  await expect(log.locator('[data-path=relay] dd').first()).toHaveText(/^wss?:\/\/[^/]+:\d+$/);
  await screenshot(page, info, 'connection-interrupted', 'initial');
  await page.getByRole('button', { name: '关闭', exact: true }).last().click();
}

async function checkAttempts(page: Page, info: TestInfo, relay: boolean) {
  const entry = page.getByRole('button', { name: 'Relay 和 P2P 尝试日志' });
  const transparent = 'rgba(0, 0, 0, 0)';
  await expect(entry).toHaveCSS('caret-color', transparent);
  await entry.click();
  const log = page.getByRole('region', { name: '连接尝试日志' });
  await expect(log).toContainText('开始尝试直连');
  await expect(log).toContainText('开始连接中转服务器');
  await expect(log.locator('[data-path=relay] .connection-attempt-path').first()).toHaveText('Relay · WebSocket');
  await expect(log.locator('[data-path=direct] .connection-attempt-path').first()).toHaveText('P2P · WebRTC');
  await expect(log.locator('[data-path=relay] dd').first()).toHaveText(/^wss?:\/\/[^/]+:\d+$/);
  if (relay) {
    // Either side can request fallback first. Only locally initiated requests appear in this log.
    await expect(log).toContainText('无法与电脑建立直连');
    await expect(log.locator('[data-path=relay]').first()).toContainText('已连接');
  } else {
    const connected = log.locator('[data-path=direct]').filter({ hasText: /已连接|直连地址已更新/ }).first();
    await expect(connected.locator('dd')).toHaveCount(2);
    await expect(connected.locator('dd').first()).toContainText('UDP');
  }
  const address = log.locator('dd').first();
  await expect(address).toHaveCSS('caret-color', transparent);
  await expect(address).toHaveCSS('user-select', 'text');
  await screenshot(page, info, 'connection-attempts', 'initial');
  await address.selectText();
  expect(await address.evaluate(() => window.getSelection()?.toString())).toBe(await address.textContent());
  await page.getByRole('button', { name: '返回上一层' }).click();
  await expect(entry).toBeFocused();
  await page.getByRole('button', { name: '关闭', exact: true }).last().click();
  const input = page.getByRole('textbox', { name: '聊天消息', exact: true });
  await input.fill('检查输入光标');
  await input.press('ArrowLeft');
  await expect(input).toBeFocused();
  await expect(input).not.toHaveCSS('caret-color', transparent);
  await page.screenshot({ path: info.outputPath('connection-composer.png'), animations: 'disabled', caret: 'initial',
    style: 'textarea, [contenteditable] { caret-animation: manual; }' });
}
