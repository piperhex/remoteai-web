import { expect, test, type Locator, type Page } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import type { connectionHealthFixture } from './connection-health-harness';

declare global { interface Window { connectionHealthFixture: typeof connectionHealthFixture } }

test.use({ launchOptions: testBrowserLaunchOptions({ args: ['--blink-settings=caretBrowsingEnabled=true'] }) });

async function scrollToStartOfHistory(page: Page, log: Locator, mobile: boolean) {
  if (!mobile) {
    await log.hover();
    await page.mouse.wheel(0, 5000);
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const { x, y, width, height } = (await log.boundingBox())!;
  const point = (fraction: number) => ({ x: x + width / 2, y: y + height * fraction });
  try {
    for (let swipe = 0; swipe < 9; swipe++) {
      if (await log.evaluate(node => node.scrollTop + node.clientHeight >= node.scrollHeight - 1)) return;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(.9)] });
      for (const fraction of [.75, .5, .25, .1]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(fraction)] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  } finally { await cdp.detach(); }
}

for (const dark of [false, true]) for (const font of [14, 20]) {
  const theme = dark ? 'dark' : 'light';
  test(`dual P2P status updates in ${theme} at ${font}`, async ({ page }, info) => {
    const mobile = info.project.name === 'mobile';
    await page.setViewportSize(mobile ? { width: 393, height: 873 } : { width: 920, height: 820 });
    await page.goto(`e2e/connection-health-harness.html?direct&font=${font}${dark ? '&dark' : ''}`);
    const direct = page.locator('.connection-health-direct');
    await expect(direct).toBeVisible();
    for (const retry of [false, true]) {
      await page.evaluate(value => window.connectionHealthFixture.dual(value), retry);
      await expect(direct.locator('h3')).toContainText(retry ? '1/2' : '2/2');
      const paths = direct.locator('.connection-health-path');
      await expect(paths.locator('.connection-health-transport')).toHaveText(['WebRTC', 'EasyTier']);
      await expect(paths.locator('.connection-health-path-status'))
        .toHaveText(['已连接', retry ? '正在重新连接' : '已连接']);
      await expect(paths.locator('.connection-health-path-rtt')).toHaveText(retry ? ['18 ms'] : ['18 ms', '31 ms']);
      await expect(paths.locator('dd')).toHaveCount(retry ? 2 : 4);
      await direct.evaluate(node => node.scrollIntoView({ block: 'center' }));
      expect(await direct.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(retry ? 'retry.png' : 'dual.png'),
        animations: 'disabled', caret: 'initial' });
    }
    await page.evaluate(() => window.connectionHealthFixture.outage());
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.locator('.connection-health-summary')).toContainText('已通过中转连接');
    await expect(direct.locator('h3')).toContainText('0/2');
    await expect(direct.locator('dd')).toHaveCount(0);
    await expect(direct.locator('.connection-health-path-status')).toHaveText(['正在重新连接', '正在重新连接']);
    await expect(direct.locator('.connection-health-path .connection-health-transport'))
      .toHaveText(['WebRTC / EasyTier', 'WebRTC / EasyTier']);
    expect(await direct.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.locator('.connection-health-summary').evaluate(node => node.scrollIntoView({ block: 'start' }));
    await expect(direct.locator('.connection-health-path').last()).toBeInViewport();
    await page.screenshot({ path: info.outputPath('outage.png'), animations: 'disabled', caret: 'initial' });
  });
  test(`connection attempts wrap IPv6 and update live in ${theme} at ${font}`, async ({ page }, info) => {
    const mobile = info.project.name === 'mobile';
    if (mobile) await page.setViewportSize({ width: 393, height: 873 });
    else if (font > 14) await page.setViewportSize({ width: 920, height: 740 });
    await page.goto(`e2e/connection-health-harness.html?direct&font=${font}${dark ? '&dark' : ''}`);
    const entry = page.getByRole('button', { name: 'Relay 和 P2P 尝试日志' });
    await entry.scrollIntoViewIfNeeded();
    const capture = (name: string) => page.screenshot({
      path: info.outputPath(name + '.png'), animations: 'disabled', caret: 'initial',
    });
    await capture('health');
    await entry.click();
    const log = page.getByRole('region', { name: '连接尝试日志' });
    await expect(log).toContainText('暂无连接尝试记录');
    expect(await log.evaluate(node => node.scrollHeight <= node.clientHeight)).toBe(true);
    await capture('empty');
    await page.evaluate(() => window.connectionHealthFixture.addHistory());
    await expect(log.locator('li').first()).toContainText('已切换到此线路');
    const badges = log.locator('.connection-attempt-path');
    await expect(badges.first()).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    await expect(badges.first()).toHaveText('P2P · EasyTier');
    await expect(badges.nth(1)).toHaveText('P2P · WebRTC');
    expect(await badges.evaluateAll(items => items.every(item => {
      const bounds = item.parentElement!.getBoundingClientRect();
      return item.getBoundingClientRect().right <= bounds.right + 1 && item.scrollWidth <= item.clientWidth;
    }))).toBe(true);
    await expect(log).toContainText('正在测试地址是否可达');
    await expect(log).toContainText('此地址连接失败');
    await expect(log).toContainText('[2001:db8:1234:5678:abcd:ef01:2345:6789]:65535 · TCP');
    await expect(log).not.toContainText('private');
    expect(await log.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    expect(await log.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
    expect(await log.evaluate(node => getComputedStyle(node, '::-webkit-scrollbar').width)).toBe('8px');
    await capture('all');
    await scrollToStartOfHistory(page, log, mobile);
    await expect(log.locator('li').last()).toBeInViewport({ ratio: 1 });
    await capture('last');
    await page.getByRole('button', { name: 'Relay', exact: true }).click();
    await expect(badges).toHaveText(['Relay · WebSocket', 'Relay · WebSocket']);
    await expect(log).toContainText('wss://example.test:9443');
    expect(await log.evaluate(node => node.scrollHeight <= node.clientHeight)).toBe(true);
    await capture('relay');
    await page.getByRole('button', { name: 'P2P', exact: true }).click();
    await expect(log).not.toContainText('wss://');
    await expect(badges.first()).toHaveText('P2P · EasyTier');
    await expect(badges.last()).toHaveText('P2P · WebRTC');
    await expect(log.locator('li').first()).toBeInViewport({ ratio: 1 });
    await capture('p2p');
    await page.getByRole('button', { name: '返回上一层' }).click();
    await expect(entry).toBeFocused();
    await expect(page.locator('.connection-health-transport')).toHaveText('EasyTier');
  });

  test(`current P2P transport follows the selected path in ${theme} at ${font}`, async ({ page }, info) => {
    const mobile = info.project.name === 'mobile';
    if (mobile) await page.setViewportSize({ width: 393, height: 873 });
    else if (font > 14) await page.setViewportSize({ width: 920, height: 740 });
    await page.goto(`e2e/connection-health-harness.html?direct&font=${font}${dark ? '&dark' : ''}`);
    const direct = page.getByRole('region', { name: '当前 P2P 连接' });
    const badge = direct.locator('h3 .connection-health-transport');
    await expect(direct).toBeVisible();
    await expect(badge).toHaveCount(0);
    for (const [transport, name] of [['rtc', 'WebRTC'], ['mesh', 'EasyTier']] as const) {
      await page.evaluate(value => window.connectionHealthFixture.selectTransport(value), transport);
      await expect(badge).toHaveText(name);
      await expect(badge).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
      await direct.evaluate(node => node.scrollIntoView({ block: 'center' }));
      await expect(badge).toBeInViewport({ ratio: 1 });
      expect(await badge.evaluate(node => {
        const heading = node.parentElement!;
        return node.scrollWidth <= node.clientWidth && heading.scrollWidth <= heading.clientWidth
          && node.getBoundingClientRect().left > heading.getBoundingClientRect().left;
      })).toBe(true);
      await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled', caret: 'initial' });
    }
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.locator('.connection-health-transport')).toHaveCount(0);
  });
}

test('translates existing attempt messages on language switch while offline', async ({ page, context }) => {
  await page.goto('e2e/connection-health-harness.html');
  await page.getByRole('button', { name: 'Relay 和 P2P 尝试日志' }).click();
  await context.setOffline(true);
  await page.evaluate(() => {
    window.connectionHealthFixture.addHistory();
    window.connectionHealthFixture.setLanguage('en');
  });
  const log = page.getByRole('region', { name: 'Connection attempts' });
  await expect(log).toContainText('Connecting to the relay server');
  for (const label of ['P2P · WebRTC', 'P2P · EasyTier', 'Relay · WebSocket']) await expect(log).toContainText(label);
  await expect(log).toContainText('wss://example.test:9443');
  await expect(log).not.toContainText('client.connectionAttempts.');
});

test('shows both public endpoints, wraps IPv6 and clears addresses on reconnect', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('e2e/connection-health-harness.html');
  const panel = page.locator('.connection-health');
  const endpoints = panel.locator('.connection-health-addresses');
  await expect(endpoints.getByText('本机公网 IP 和端口', { exact: true })).toBeVisible();
  await expect(endpoints.getByText('电脑公网 IP 和端口', { exact: true })).toBeVisible();
  await expect(endpoints).toContainText('203.0.113.8:42123 · UDP');
  await expect(endpoints).toContainText('[2001:db8:1234:5678:abcd:ef01:2345:6789]:65535 · TCP');
  expect((await panel.locator('.connection-health-step').first().boundingBox())!.width).toBeLessThanOrEqual(400);
  expect(await endpoints.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await endpoints.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('public-endpoints.png') });
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(endpoints.getByText('尚未识别', { exact: true })).toHaveCount(2);
  await expect(endpoints).not.toContainText('203.0.113.8');
});

test('shows the selected P2P endpoints separately and hides them on relay', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('e2e/connection-health-harness.html?direct=1');
  const direct = page.getByRole('region', { name: '当前 P2P 连接' });
  await expect(direct).toContainText('192.168.1.4:45678 · UDP');
  await expect(direct).toContainText('[2001:db8:1234:5678:abcd:ef01:2345:6789]:65535 · UDP');
  await expect(direct).not.toContainText('203.0.113.8');
  await expect(page.locator('.connection-health-public')).toContainText('203.0.113.8:42123 · UDP');
  expect((await direct.locator('dl > div').first().boundingBox())!.width).toBeLessThanOrEqual(400);
  expect(await direct.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await direct.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('p2p-endpoints.png') });
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(direct).toHaveCount(0);
  await expect(page.locator('.connection-health-public')).toContainText('203.0.113.8:42123 · UDP');
});

test('keeps the selected transport visible without addresses across languages', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('e2e/connection-health-harness.html?direct&unknown&font=24');
  const direct = page.getByRole('region', { name: '当前 P2P 连接' });
  await expect(direct.getByText('暂无法获取', { exact: true })).toHaveCount(2);
  await expect(direct).not.toContainText('203.0.113.8');
  await page.evaluate(() => window.connectionHealthFixture.selectTransport('mesh'));
  await page.context().setOffline(true);
  const heading = page.locator('.connection-health-direct h3');
  const badge = heading.locator('.connection-health-transport');
  for (const locale of ['en', 'ja', 'ru', 'zh'] as const) {
    await page.evaluate(value => window.connectionHealthFixture.setLanguage(value), locale);
    await expect(page.locator('html')).toHaveAttribute('lang', new RegExp('^' + locale));
    await expect(badge).toHaveText('EasyTier');
    expect(await heading.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  await heading.evaluate(node => node.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: info.outputPath('large-unknown.png'), animations: 'disabled', caret: 'initial' });
});

test('shows the peer-confirmed public mapping for the current P2P connection', async ({ page }, info) => {
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('e2e/connection-health-harness.html?direct=1&confirmed=1');
  const direct = page.getByRole('region', { name: '当前 P2P 连接' });
  await expect(direct.getByText('本机公网 IP 和端口', { exact: true })).toBeVisible();
  await expect(direct).toContainText('203.0.113.8:54321 · UDP');
  await expect(direct).not.toContainText('192.168.1.4');
  await expect(direct).not.toContainText('203.0.113.8:42123');
  expect((await direct.locator('dl > div').first().boundingBox())!.width).toBeLessThanOrEqual(400);
  expect(await direct.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await direct.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('confirmed-public-endpoint.png') });
});
