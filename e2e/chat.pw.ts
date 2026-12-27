import { test, expect } from '@playwright/test';
import { openChatList, startNewChat, connect, navigate, send, settled, screenshot, state, fixtureUrl,
  openChatSettings, operationCount } from './chat-helpers';
import { chatJourney } from './chat-journey';
import { checkBrowserRecovery, reliabilityJourney } from './chat-reliability';
import { historyJourney } from './chat-history';
import { attachmentJourney, fileCancelJourney, originalImageFiles, pastedOriginalImages } from './chat-attachments';
import { imageEditorJourney } from './chat-image-editor';
import { composerLayout, desktopComposer, mobileModelWidth } from './chat-composer';
import { projectPickerJourney } from './chat-project-picker';
import { clipboardJourney } from './chat-clipboard';
import { backgroundJourney } from './chat-background';
import { sessionRecoveryJourney } from './chat-session-recovery';
import { modelPickerJourney } from './chat-model-picker';
import { chooseSetting, closeChatSettings, isDesktop } from './chat-settings';
import { checkModelAvailability } from '../../desktop/e2e/model-availability-checks';
import { checkModelRefresh } from '../../desktop/e2e/model-refresh-checks';

test.beforeEach(async ({ page, request }, info) => {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  // Login can open chat immediately; install the network fault before any peer is created.
  if (info.title.endsWith('over relay') || info.title.startsWith('falls back after direct discovery')) {
    await page.addInitScript(() => {
      window.RTCPeerConnection = class {
        constructor() { throw new Error('Direct transport disabled for the relay regression'); }
      } as unknown as typeof RTCPeerConnection;
    });
  }
  const dual = info.title.startsWith('shares two P2P connections');
  await request.post(`${fixtureUrl}/test/reset`, dual ? { data: { transportVersion: 2 } } : {});
  await expect.poll(async () => (await state(request)).operations.length).toBe(0);
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('name@example.com').fill('mobile-test@example.test');
  await page.getByPlaceholder('输入登录密码').fill('local-test');
  await page.getByRole('button', { name: '登录并查看' }).click();
  await page.getByRole('button', { name: '同意并登录' }).click();
  await expect(page.locator('.app-shell')).toBeVisible();
  // The shell appears before sign-in finishes loading dashboard data; reloading then cancels login.
  await expect(page.getByText('欢迎回来', { exact: true })).toBeVisible();
});


test('keeps composer icons below single and multiline drafts', async ({ page }, info) => composerLayout(page, info));
test('keeps the mobile new chat welcome readable as the keyboard resizes the message pane', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone welcome layout');
  await connect(page);
  await expect(page.getByText('欢迎回来', { exact: true })).toBeHidden();
  const messages = page.locator('.chat-messages:visible');
  const welcome = messages.locator('.chat-empty');
  const input = page.getByRole('textbox', { name: '聊天消息' });
  await input.focus();
  const viewport = page.viewportSize()!;
  const surroundingHeight = viewport.height - (await messages.boundingBox())!.height;
  for (const [height, parts] of [[124, 3], [93, 2], [48, 1], [20, 0], [300, 3]] as const) {
    await page.setViewportSize({ width: viewport.width, height: Math.round(surroundingHeight + height) });
    const visible = welcome.locator('> :visible');
    await expect(visible).toHaveCount(parts);
    if (parts) await expect(welcome.locator('h2')).toBeInViewport({ ratio: 1 });
    if (parts >= 2) await expect(welcome.locator('p')).toBeInViewport({ ratio: 1 });
    await expect.poll(() => messages.evaluate(node => node.scrollHeight - node.clientHeight)).toBe(0);
    await expect(input).toBeFocused();
  }
  await page.setViewportSize({ width: 320, height: viewport.height });
  await page.evaluate(() => {
    localStorage.setItem('codex-switch:global-font-size', '24');
    window.dispatchEvent(new Event('codex-switch:gui-appearance-changed'));
  });
  await expect.poll(() => welcome.locator('p').evaluate(node => node.clientHeight)).toBeGreaterThan(50);
  const enlargedHeight = viewport.height - (await messages.boundingBox())!.height;
  await page.setViewportSize({ width: 320, height: Math.round(enlargedHeight + 110) });
  await expect(welcome.locator('h2')).toBeInViewport({ ratio: 1 });
  await expect.poll(() => messages.evaluate(node => node.scrollHeight - node.clientHeight)).toBe(0);
});

test('only clips a mobile model label when the action row runs out of space', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone composer layout');
  await mobileModelWidth(page, request, info);
});
test('preserves draft and attachments when file selection is canceled and retried',
  async ({ page }) => fileCancelJourney(page));
test('sends animated GIF and transparent PNG files byte-for-byte over relay',
  async ({ page, request }, info) => originalImageFiles(page, request, info));
test('pastes editable images and sends their original bytes without annotations over relay',
  async ({ page, request }, info) => pastedOriginalImages(page, request, info));
test('shows only task issues and connection health over relay', async ({ page, request }, info) => {
  await reliabilityJourney(page, request, info);
});
test('shows only task issues and connection health over direct', async ({ page, request }, info) => {
  await reliabilityJourney(page, request, info);
});
test('shares two P2P connections and shows both measured paths', async ({ page }, info) => {
  await connect(page);
  const status = page.locator('.chat-connection-status:visible');
  await expect(status).toContainText('P2P 2/2', { timeout: 30_000 });
  await screenshot(page, info, 'dual-header', 'initial');
  await status.click();
  const direct = page.locator('.connection-health-direct');
  await expect(direct.locator('h3')).toContainText('2/2');
  await expect(direct.locator('.connection-health-path .connection-health-transport'))
    .toHaveText(['WebRTC', 'WebRTC']);
  await expect(direct.locator('.connection-health-path-rtt')).toHaveText([/^\d+ ms$/, /^\d+ ms$/]);
  await expect(direct.locator('dd')).toHaveCount(4);
  await expect(direct.locator('.connection-health-path-title').last()).toBeInViewport();
  await screenshot(page, info, 'dual-health', 'initial');
  await checkBrowserRecovery(page, info);
  await page.getByRole('button', { name: '关闭', exact: true }).last().click();
  await send(page, 'dual-path-chat');
  await settled(page);
  await expect(status).toContainText('P2P 2/2');
});
test('connects independently over WebRTC without the retired TCP handshake field', async ({ page }) => {
  const capabilities: boolean[] = [];
  page.on('websocket', socket => {
    if (!socket.url().endsWith('/device-chat')) return;
    socket.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return;
      const frame = JSON.parse(payload) as { type?: string };
      if (frame.type === 'authenticate') capabilities.push('tcpPunch' in frame);
    });
  });
  await page.reload();
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 15_000 });
  expect(capabilities.length).toBeGreaterThan(0);
  expect(capabilities.every(enabled => !enabled)).toBe(true);
});

test('hides initial and delayed relay failures after P2P connects', async ({ page, request }, info) => {
  await request.post(`${fixtureUrl}/test/relay-issue`, { data: { reason: 'unavailable', initial: true } });
  await page.reload();
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 20_000 });
  const notice = page.getByText('服务器转发暂不可用，请稍后重试或使用 P2P 直连。', { exact: true });
  await expect(notice).toHaveCount(0);
  await request.post(`${fixtureUrl}/test/relay-issue`, { data: { reason: 'unavailable' } });
  await expect(notice).toHaveCount(0);
  await screenshot(page, info, 'p2p-with-relay-unavailable');
  await send(page, 'Verify direct chat after relay failure');
  await settled(page);
  await expect(notice).toHaveCount(0);
});
test('uses the PC model picker and keeps the mobile settings unchanged', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop model picker interaction');
  await modelPickerJourney(page, request, info);
});

test('web desktop preserves an unavailable model and restores sending after account recovery over relay',
  async ({ page, request }, info) => {
    test.skip(info.project.name !== 'desktop', 'Desktop model availability');
    await connect(page);
    await expect(page.locator('.chat-connection-status')).toContainText('Relay', { timeout: 20_000 });
    const original = (await state(request)).composer;
    await checkModelAvailability(page, {
      restrict: async () => {
        await request.post(`${fixtureUrl}/test/composer`, { data: { models: original.models.slice(1) } });
      },
      restore: async () => {
        await request.post(`${fixtureUrl}/test/composer`, { data: { models: original.models } });
      }, screenshot: '../../.codex-tmp/model-unavailable-web.png',
    });
    expect((await state(request)).composer.settings).toEqual(original.settings);
    expect(await operationCount(request, 'send')).toBe(0);
  });

test('restarts model refresh from a busy picker and preserves the list on timeout over relay',
  async ({ page, request }, info) => {
    await connect(page);
    await checkModelRefresh(page, {
      count: () => operationCount(request, 'modelsRefresh'),
      delay: async milliseconds => {
        await request.post(`${fixtureUrl}/test/settings-delay`, { data: { milliseconds } });
      },
      timeout: async () => {
        await request.post(`${fixtureUrl}/test/composer`, { data: { catalogTimedOut: true } });
      },
      screenshot: name => screenshot(page, info, `model-refresh-${name}`),
      openMobileSettings: isDesktop(page) ? undefined : () => openChatSettings(page),
    });
  });

test('refreshes an empty model catalog explicitly on mobile and desktop over relay',
  async ({ page, request }, info) => {
  await connect(page);
  const input = page.getByRole('textbox', { name: '聊天消息' });
  await input.fill('刷新后继续发送');
  await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeEnabled({ timeout: 20_000 });
  await request.post(`${fixtureUrl}/test/composer`, { data: { models: [] } });
  await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeDisabled();
  if (!isDesktop(page)) {
    await openChatSettings(page);
    await expect(page.getByRole('button', { name: '刷新模型', exact: true })).toHaveCount(0);
    await screenshot(page, info, 'settings-without-model-refresh');
    await page.getByRole('button', { name: '设置模型', exact: true }).click();
    await expect(page.locator('.sheet-title-row').getByRole('button', { name: '刷新模型' })).toBeVisible();
  }
  const refresh = page.getByRole('button', { name: '刷新模型', exact: true });
  await expect(refresh).toBeEnabled();
  expect(await operationCount(request, 'modelsRefresh')).toBe(0);
  await screenshot(page, info, 'empty-model-refresh');
  await refresh.click();
  await expect.poll(() => operationCount(request, 'modelsRefresh')).toBe(1);
  if (!isDesktop(page)) {
    await expect(page.getByRole('radio', { name: '测试模型', exact: true })).toBeVisible();
    await screenshot(page, info, 'model-list-refresh');
    await page.getByRole('button', { name: '返回上一层', exact: true }).click();
    await closeChatSettings(page);
  }
  await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeEnabled();
  await expect(input).toHaveValue('刷新后继续发送');
  if (isDesktop(page)) {
    await page.getByRole('button', { name: /^模型与推理强度：/ }).click();
    const panel = page.getByRole('dialog', { name: '模型与推理强度', exact: true });
    await expect(panel.getByRole('button', { name: '刷新模型', exact: true })).toHaveCount(0);
    await panel.getByRole('button', { name: '选择模型', exact: true }).click();
    const refreshIcon = panel.locator('.composer-model-list-header').getByRole('button', { name: '刷新模型' });
    await expect(refreshIcon).toBeEnabled();
    await refreshIcon.click();
    await expect.poll(() => operationCount(request, 'modelsRefresh')).toBe(2);
    await expect(page.getByRole('menuitemradio', { name: '测试模型', exact: true })).toBeVisible();
    expect((await panel.boundingBox())!.width).toBeLessThanOrEqual(400);
    await screenshot(page, info, 'recovered-model-picker');
  }
});

test('automatically replaces an unavailable resumed session over relay', async ({ page, request }) => {
  await sessionRecoveryJourney(page, request);
});

test('waits for the new relay model before enabling send', async ({ page, request }, info) => {
  await connect(page);
  const input = page.getByRole('textbox', { name: '聊天消息' });
  const submit = page.getByRole('button', { name: '发送消息', exact: true });
  await input.fill('切换完成后再发送');
  await expect(submit).toBeEnabled();
  await request.post(`${fixtureUrl}/test/composer`, { data: { syncing: true } });
  await expect(submit).toBeDisabled();
  await input.press('Enter');
  expect(await operationCount(request, 'send')).toBe(0);
  const second = (await state(request)).composer.models[1];
  await request.post(`${fixtureUrl}/test/composer`, {
    data: { syncing: false, models: [second], model: second.model },
  });
  await expect(submit).toBeEnabled();
  await expect(input).toHaveValue(isDesktop(page) ? '切换完成后再发送' : '切换完成后再发送\n');
  if (isDesktop(page)) {
    await expect(page.getByRole('button', { name: /^模型与推理强度：/ })).toHaveAccessibleName(/第二模型/);
  } else {
    await openChatSettings(page);
    await expect(page.getByRole('button', { name: '设置模型', exact: true })).toContainText('第二模型');
    await closeChatSettings(page);
  }
  await screenshot(page, info, 'model-source-synchronized');
});
test('uses desktop composer controls and Enter shortcuts while streaming', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop composer interaction');
  await desktopComposer(page, request, info);
});
test('pastes text, images and files without replacing the draft',
  async ({ page, request }) => clipboardJourney(page, request));

test('annotates photos before sending and preserves cancelled edits',
  async ({ page, request }, info) => imageEditorJourney({ page, request, info }));

for (const [code, message] of [[4004, '电脑的聊天连接尚未就绪。'], [4008, '这台电脑的聊天连接数已满，']] as const) {
  test(`explains connection failure ${code} in a compact message and recovers`, async ({ page }, info) => {
    let rejectConnection = true;
    await page.routeWebSocket('**/device-chat', (socket) => {
      if (!rejectConnection) { socket.connectToServer(); return; }
      socket.onMessage(() => socket.close({ code, reason: 'Private server details must not be displayed' }));
    });
    // Login opens chat immediately, so recreate that socket after installing the failure route.
    await page.reload();
    await connect(page);
    const alert = page.getByRole('alert').filter({ hasText: message });
    await expect(alert).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('连接未完成');
    const box = await alert.boundingBox();
    expect(box?.width).toBeLessThanOrEqual(400);
    await screenshot(page, info, `connection-failure-${code}`);
    rejectConnection = false;
    await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 20_000 });
    await expect(alert).toHaveCount(0);
  });
}

test('restores speed independently for two conversations and the draft', async ({ page, request }, info) => {
  await request.post(fixtureUrl + '/test/composer', { data: { scopedSpeed: true } });
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 16_000 });
  const desktop = isDesktop(page);
  const labels = { normal: '普通模式', fast: '快速模式', ultrafast: '超快模式' };
  const trigger = page.getByRole('button', { name: /^模型与推理强度：/ });
  const speed = page.locator('.request-speed-button');
  const open = async (name?: string) => {
    await openChatList(page);
    if (name) await page.getByRole('button', { name, exact: true }).click();
    else await startNewChat(page);
    await expect(page.getByRole('heading', { name: name ?? '新聊天', exact: true })).toBeVisible();
    if (desktop) await trigger.click();
    else await openChatSettings(page);
  };
  const close = () => desktop ? trigger.click() : closeChatSettings(page);
  const check = async (mode: keyof typeof labels, change = false) => {
    if (change && desktop) await speed.click();
    if (change && !desktop) await chooseSetting(page, '速度模式', labels[mode]);
    if (desktop) {
      await expect(speed).toHaveAttribute('data-speed', mode);
      await expect(page.locator('.ant-popover').filter({ has: speed })).toHaveCSS('opacity', '1');
      await page.mouse.move(5, 5);
    } else {
      const radio = page.getByRole('radio', { name: labels[mode], exact: true });
      await expect(radio).toBeChecked();
      await radio.evaluate(element => element.scrollIntoView({ block: 'center' }));
    }
    await expect.poll(async () => (await state(request)).composer.settings.speed).toBe(mode);
  };
  await open('移动端聊天体验');
  await check('normal'); await check('fast', true); await close();
  await open();
  await check('normal'); await check('fast', true); await check('ultrafast', true); await close();
  await send(page, '整理下周的工作安排'); await settled(page);
  await expect(page.getByRole('heading', { name: '手机新聊天', exact: true })).toBeVisible();
  await open('移动端聊天体验');
  await check('fast');
  await screenshot(page, info, 'speed-a-fast', 'initial');
  await close();
  await open('手机新聊天');
  await check('ultrafast');
  await screenshot(page, info, 'speed-b-ultrafast', 'initial');
  await check('normal', true); await close();
  await open(); await check('ultrafast'); await close();
  await open('移动端聊天体验'); await check('fast'); await close();
  await open('手机新聊天'); await check('normal');
});

test('keeps speed controls in settings and syncs speed while responding', async ({ page, request }, info) => {
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 16_000 });
  await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
  const desktop = isDesktop(page);
  const speed = page.locator('.request-speed-button');
  await expect(speed).toHaveCount(0);
  if (desktop) await page.getByRole('button', { name: /^模型与推理强度：/ }).click();
  else await openChatSettings(page);
  for (const [mode, label] of [['fast', '快速模式'], ['ultrafast', '超快模式'], ['normal', '普通模式']] as const) {
    if (desktop) await speed.click();
    else await chooseSetting(page, '速度模式', label);
    await expect.poll(async () => (await state(request)).composer.settings.speed, { timeout: 15_000 }).toBe(mode);
    if (desktop) {
      await expect(speed).toHaveAttribute('data-speed', mode);
      await expect(speed.locator('.is-lit')).toHaveCount({ normal: 0, fast: 1, ultrafast: 2 }[mode]);
    } else {
      await expect(page.getByRole('radiogroup', { name: '速度模式' })
        .getByRole('radio', { name: label, exact: true })).toBeChecked();
      await expect(speed).toHaveCount(0);
    }
    await screenshot(page, info, 'speed-' + mode);
  }
  await request.post(fixtureUrl + '/test/composer', { data: { speed: 'ultrafast' } });
  if (desktop) await expect(speed).toHaveAttribute('data-speed', 'ultrafast');
  else await expect(page.getByRole('radio', { name: '超快模式', exact: true })).toBeChecked();
  if (desktop) await page.getByRole('button', { name: /^模型与推理强度：/ }).click();
  else await closeChatSettings(page);
  await expect(speed).toHaveCount(0);
  await request.post(fixtureUrl + '/test/sidebar', { data: { action: 'start' } });
  await expect(page.getByRole('button', { name: '暂停生成' })).toBeVisible();
  await expect(page.getByText(/处理中…/).last()).toBeVisible();
  if (desktop) {
    await page.getByRole('button', { name: /^模型与推理强度：/ }).click();
    await speed.click();
  } else {
    await openChatSettings(page);
    await chooseSetting(page, '速度模式', '普通模式');
  }
  await expect.poll(async () => (await state(request)).composer.settings.speed).toBe('normal');
  if (desktop) await page.getByRole('button', { name: /^模型与推理强度：/ }).click();
  else await closeChatSettings(page);
  await expect(speed).toHaveCount(0);
  await expect(page.getByRole('button', { name: '暂停生成' })).toBeVisible();
  await screenshot(page, info, 'composer-without-speed-icons');
  await page.getByRole('button', { name: '暂停生成' }).click();
});

test('syncs PC chats over direct transport, supports actions and reconnects without duplicate sends',
  async ({ page, request }, info) => chatJourney({ page, request, info }));

for (const [access, label] of [['danger-full-access', '完全访问'], ['read-only', '请求批准']] as const) {
  test(`inherits the last access choice ${access} in new chats and after reconnecting`,
    async ({ page, request }, info) => {
      await connect(page);
      await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 16_000 });
      await openChatList(page);
      await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
      await openChatSettings(page);
      await chooseSetting(page, '访问权限', label);
      await expect.poll(async () => (await state(request)).composer.settings.access).toBe(access);
      await closeChatSettings(page);
      await openChatList(page);
      await startNewChat(page);
      await expect(page.getByRole('heading', { name: '新聊天', exact: true })).toBeVisible();
      await page.reload();
      await connect(page);
      await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible({ timeout: 16_000 });
      await openChatSettings(page);
      if (isDesktop(page)) {
        await page.getByRole('button', { name: /^访问权限：/ }).click();
        await expect(page.getByRole('menuitemradio', { name: new RegExp(label) })).toBeChecked();
      } else {
        await expect(page.getByRole('radio', { name: label, exact: true })).toBeChecked();
      }
      await screenshot(page, info, `inherited-access-${access}`);
      if (!isDesktop(page)) await page.getByRole('radio', { name: label, exact: true }).click();
      await closeChatSettings(page);
      await send(page, 'Use my previous permission choice');
      await expect.poll(async () => (await state(request)).operations
        .filter((entry) => entry.operation === 'start').at(-1)?.access).toBe(access);
      await expect.poll(async () => (await state(request)).operations
        .filter((entry) => entry.operation === 'send').at(-1)?.access).toBe(access);
      await settled(page);
    });
}

for (const relay of [false, true]) {
  test(`keeps chat connected across browser tabs and app pages over ${relay ? 'relay' : 'direct'}`,
    async ({ page, request }) => backgroundJourney(page, request, relay));
  test(`switches existing projects and adds a project over ${relay ? 'relay' : 'direct'}`,
    async ({ page, request }) => projectPickerJourney({ page, request, relay }));
  test(`sends album photos over ${relay ? 'relay' : 'direct'}`,
    async ({ page, request }, info) => attachmentJourney({ page, request, info, relay }));
  test(`pages history and streams with a processing timer over ${relay ? 'relay' : 'direct'}`,
    async ({ page, request }, info) => historyJourney({ page, request, info, relay }));
}

test('keeps the PC chat after login renewal and disconnects on logout', async ({ page, request }) => {
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 15_000 });
  await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await navigate(page, '账号');
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(1);
  let expired = false;
  await page.route('**/auth/me', (route) => {
    if (expired) return route.continue();
    expired = true;
    return route.fulfill({ status: 401, json: {} });
  });
  const refreshed = page.waitForResponse((response) => response.url().endsWith('/auth/refresh'));
  await request.post(`${fixtureUrl}/test/disconnect`);
  await navigate(page, '聊天');
  expect((await refreshed).status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('codex-switch.web.session.v1') ?? '{}').accessToken))
    .toBe('renewed-test-token');
  await navigate(page, '设置');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await page.locator('.adm-dialog').getByRole('button', { name: '退出登录', exact: true }).click();
  await expect(page.getByRole('button', { name: '登录并查看' })).toBeVisible();
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(0);
});

test('falls back after direct discovery fails and keeps the composer within a smaller viewport',
  async ({ page, request }, info) => {
    await page.evaluate(() => {
      window.RTCPeerConnection = class {
        constructor() { throw new Error('Direct connection disabled for this regression'); }
      } as unknown as typeof RTCPeerConnection;
    });
    const started = Date.now();
    await connect(page);
    await expect(page.getByRole('status').filter({ hasText: 'Relay' })).toBeVisible({ timeout: 16_000 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(10_000);
    await openChatList(page);
    await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
    await send(page, 'encrypted relay from H5');
    await settled(page);
    await page.setViewportSize({ width: 390, height: 480 });
    await page.getByRole('textbox', { name: '聊天消息' }).focus();
    const bounds = await page.getByRole('button', { name: '添加内容', exact: true }).boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(480);
    expect((await state(request)).relayFrames).toBeGreaterThan(0);
    await screenshot(page, info, '04-short-viewport');
  });
