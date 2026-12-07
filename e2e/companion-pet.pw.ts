import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';
import { computers, provideComputers } from './chat-device-fixture';
import { connect, fixtureUrl, login, navigate, operationCount, screenshot, state } from './chat-helpers';
import { PET_USAGE_READ, PET_USAGE_REFRESH } from '../../../shared/companionPet/usage';

async function petSettings(page: Page) {
  await navigate(page, '设置');
  await page.getByRole('region', { name: '宠物', exact: true })
    .getByRole('button', { name: '宠物', exact: true }).click();
  return page.getByRole('dialog', { name: '宠物', exact: true });
}

const builtinSprite = '.companion-pet-sprite[data-appearance="builtin"]';
const importedSprite = '.companion-pet-sprite[data-appearance="imported"]';
const dock = '.companion-pet-trigger';

async function expectDeviceName(page: Page, name: string) {
  const title = page.locator('.companion-pet-usage-heading strong');
  await expect(title).toHaveText(name);
  await expect.poll(() => title.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
}

async function petSize(page: Page, percent: number) {
  const button = page.locator(`${dock} .companion-pet-artwork`);
  await expect(button).toHaveCSS('width', `${60 * percent / 100}px`);
  await expect(button).toHaveCSS('height', `${65 * percent / 100}px`);
}

async function loadedBuiltinSprite(page: Page) {
  const portrait = page.locator(builtinSprite);
  await expect(portrait).toBeVisible();
  return portrait.evaluate(async element => {
    const match = /^url\("(.*)"\)$/.exec(getComputedStyle(element).backgroundImage);
    if (!match) throw new Error('Missing built-in pet image');
    const image = new Image();
    image.src = match[1];
    await image.decode();
    return image.currentSrc;
  });
}

test('pet menu and keyboard shortcut share the desktop web visibility setting', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop');
  await request.post(fixtureUrl + '/test/reset');
  await provideComputers(page, computers);
  await login(page);
  await connect(page);
  const settings = await petSettings(page);
  const enabled = settings.getByRole('switch', { name: '显示宠物' });
  await settings.getByRole('button', { name: '未设置' }).click();
  await page.keyboard.press('Control+Alt+KeyP');
  await expect(settings.getByRole('button', { name: 'Ctrl + Alt + P' })).toBeVisible();
  await expect(enabled).not.toBeChecked();
  await screenshot(page, info, 'web-pet-shortcut');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Alt+KeyP');
  const portrait = page.locator(dock);
  await expect(portrait).toBeVisible();
  await portrait.click({ button: 'right' });
  const showPet = page.getByRole('menuitemcheckbox', { name: '显示宠物', exact: true });
  await expect(showPet).toBeChecked();
  await loadedBuiltinSprite(page);
  await screenshot(page, info, 'web-pet-visibility-menu');
  await showPet.click();
  await expect(portrait).toHaveCount(0);
  await page.reload();
  await petSettings(page);
  await expect(enabled).not.toBeChecked();
  await page.keyboard.press('Control+Alt+KeyP');
  await expect(enabled).toBeChecked();
  await page.keyboard.press('Control+Alt+KeyP');
  await expect(enabled).not.toBeChecked();
  await settings.getByRole('button', { name: /清\s*除/ }).click();
  await page.keyboard.press('Control+Alt+KeyP');
  await expect(enabled).not.toBeChecked();
});

async function verifyCompanionVisibility(page: Page) {
  const pet = page.locator('.companion-pet-trigger');
  await page.locator('.desktop-sidebar nav').getByRole('button', { name: '远程桌面', exact: true }).click();
  await expect(pet).toHaveCount(0);
  await navigate(page, '聊天');
  await expect(pet).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pet).toHaveCount(0);
  await navigate(page, '设置');
  await expect(page.getByRole('button', { name: '宠物', exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(pet).toBeVisible();
}

test('desktop companion loads on demand and opens the task on its own computer', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop');
  const runtimeRequests: string[] = [];
  const requestedImages = new Set<string>();
  page.on('request', req => {
    if (req.resourceType() === 'image') requestedImages.add(req.url());
    // The enable switch needs its settings layout even while the companion runtime is disabled.
    if (new URL(req.url()).pathname.endsWith('/petDisplaySettings.css')) return;
    if (/\/(?:WebCompanionPet|CompanionPet|PetPortrait|SkinSettings|PetDisplaySettings|PetPosePreview|PetStatusBubble)(?=[.-])/i
      .test(req.url()) || /\/(?:PetUsageView|petUsage)(?=[.-])/i.test(req.url())) {
      runtimeRequests.push(req.url());
    }
  });
  await request.post(fixtureUrl + '/test/reset');
  await provideComputers(page, computers);
  await login(page);
  await connect(page);
  await navigate(page, '设置');
  await expect(page.getByRole('region', { name: '宠物' }).getByRole('button', { name: '宠物' })).toBeVisible();
  await screenshot(page, info, 'web-desktop-pet-settings-category');
  const dialog = await petSettings(page);
  const enabled = dialog.getByRole('switch', { name: '显示宠物' });
  await expect(enabled).not.toBeChecked();
  await expect(page.locator('.companion-pet')).toHaveCount(0);
  expect(runtimeRequests).toEqual([]);
  await screenshot(page, info, 'web-desktop-settings-disabled');
  const disabledImages = new Set(requestedImages);
  await expect(dialog.getByRole('button', { name: '预览动作' })).toHaveCount(0);
  await enabled.click();
  await expect(enabled).toBeChecked();
  await expect.poll(() => runtimeRequests.some(url => url.includes('WebCompanionPet'))).toBe(true);
  const builtinUrl = await loadedBuiltinSprite(page);
  expect(new URL(builtinUrl).pathname).toMatch(/\/gpt-dragon(?:-[\w-]+)?\.webp$/);
  expect(disabledImages.has(builtinUrl)).toBe(false);
  expect(requestedImages.has(builtinUrl)).toBe(true);
  const licensePath = await page.locator(builtinSprite).getAttribute('data-license');
  expect(licensePath).toBeTruthy();
  const license = await request.get(new URL(licensePath!, page.url()).href);
  expect(license.ok()).toBe(true);
  expect(await license.text()).toContain('Copyright (c) 2026 GPT Pet contributors');
  const appearance = dialog.getByRole('radiogroup', { name: '外观' });
  await expect(appearance.getByRole('radio', { name: '白龙娘', exact: true })).toBeChecked();
  await appearance.getByText('鲸鱼娘', { exact: true }).click();
  const whale = page.locator('[data-builtin="whale"]');
  await expect(whale).toHaveCSS('background-image', /deepseek-whale.*\.webp/);
  await screenshot(page, info, 'web-desktop-whale-settings');
  const whaleLicense = await whale.getAttribute('data-license');
  const notice = await (await request.get(new URL(whaleLicense!, page.url()).href)).text();
  expect(notice).toContain('Copyright (c) 2026 Ricardo');
  expect(notice).toContain('Copyright (c) 2026 keleus');
  await appearance.getByText('大小姐', { exact: true }).click();
  const claude = page.locator('[data-builtin="claude"]');
  await expect(claude).toHaveCSS('background-size', '800% 900%');
  expect(new URL(await loadedBuiltinSprite(page)).pathname).toMatch(/claude.*\.webp$/);
  const attribution = await claude.getAttribute('data-license');
  expect(await (await request.get(new URL(attribution!, page.url()).href)).text()).toContain('CC BY-SA 4.0');
  await screenshot(page, info, 'web-desktop-claude-settings');
  await appearance.getByText('白龙娘', { exact: true }).click();
  await expect(page.locator(builtinSprite)).toHaveCSS('background-image', /gpt-dragon.*\.webp/);
  await expect(dialog.getByRole('radio', { name: '150%', exact: true })).toBeChecked();
  await petSize(page, 150);
  await screenshot(page, info, 'web-desktop-settings-enabled');
  await page.keyboard.press('Escape');
  await navigate(page, '聊天');
  const portrait = page.locator(builtinSprite);
  const firstFrame = await portrait.screenshot();
  await expect.poll(async () => (await portrait.screenshot()).equals(firstFrame)).toBe(false);
  await screenshot(page, info, 'web-desktop-builtin-pet');
  const selectComputer = page.getByRole('button', { name: '选择电脑', exact: true });
  await selectComputer.click();
  await page.getByRole('button', { name: '另一台电脑 在线', exact: true }).click();
  await expect(selectComputer).toContainText('另一台电脑');
  await expect(page.getByRole('status').filter({ hasText: /P2P|Relay/ })).toBeVisible();
  await request.post(fixtureUrl + '/test/chat-event', { data: {
    id: 'fixture-approval', method: 'item/commandExecution/requestApproval', params: {
      threadId: 'demo-chat', turnId: 'welcome', command: 'npm test', availableDecisions: ['accept', 'decline'],
    },
  } });
  const pet = page.locator('.companion-pet-trigger');
  await expect(pet.locator('[data-status="waiting"]')).toBeVisible();
  await expect(pet.locator('.companion-pet-status')).toHaveText('2 项待处理');
  await pet.click();
  const tasks = page.getByRole('dialog', { name: '任务' });
  await expect(tasks.getByRole('button', { name: /我的工作电脑/ })).toBeVisible();
  await screenshot(page, info, 'web-desktop-device-task-list');
  await tasks.getByRole('button', { name: /我的工作电脑/ }).click();
  await expect(selectComputer).toContainText('我的工作电脑');
  await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
  await screenshot(page, info, 'web-desktop-opened-task');
  await verifyCompanionVisibility(page);
  const settingsAgain = await petSettings(page);
  await settingsAgain.getByRole('switch', { name: '显示宠物' }).click();
  await expect(pet).toHaveCount(0);
  requestedImages.clear();
  runtimeRequests.length = 0;
  await page.reload();
  await expect((await petSettings(page)).getByRole('switch', { name: '显示宠物' })).not.toBeChecked();
  expect(requestedImages.has(builtinUrl)).toBe(false);
  expect(runtimeRequests).toEqual([]);
});

test('sends a finished task suggestion to its original computer without switching views', async ({ page, request }, info) => {
  await request.post(fixtureUrl + '/test/reset');
  await provideComputers(page, computers);
  await login(page);
  await connect(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await page.getByRole('textbox', { name: '聊天消息' }).fill('保留这份草稿');
  const settings = await petSettings(page);
  await settings.getByRole('switch', { name: '显示宠物' }).click();
  await page.keyboard.press('Escape');
  await navigate(page, '聊天');
  const select = page.getByRole('button', { name: '选择电脑', exact: true });
  await select.click();
  await page.getByRole('button', { name: '另一台电脑 在线', exact: true }).click();
  const reply = page.locator('.companion-pet-send');
  await expect(reply).toHaveText('展开龙娘的用量详情我看看');
  await screenshot(page, info, 'web-desktop-followup');
  await reply.click();
  await expect(reply).toHaveCount(0);
  const observed = (await state(request)).operations.filter(op => op.operation === 'petReplySend');
  expect(observed).toHaveLength(1);
  expect(observed[0]).toMatchObject({ deviceId: 'computer', threadId: 'demo-chat', turnId: 'welcome' });
  await expect(select).toContainText('另一台电脑');
  await select.click();
  await page.getByRole('button', { name: '我的工作电脑 在线', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留这份草稿');
});

test('pet usage follows the selected computer, refreshes independently and stops when hidden', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop');
  await request.post(fixtureUrl + '/test/reset');
  const laptopName = '另一台电脑 · 工作室长名称设备 ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  await provideComputers(page, () => computers().map(device =>
    device.deviceId === 'laptop' ? { ...device, name: laptopName } : device));
  await login(page);
  await connect(page);
  expect(await operationCount(request, PET_USAGE_READ)).toBe(0);

  const settings = await petSettings(page);
  await settings.getByRole('switch', { name: '显示宠物' }).click();
  await expect(settings.getByRole('switch', { name: '数据卡片' })).toBeChecked();
  await page.keyboard.press('Escape');
  await navigate(page, '聊天');

  const tray = page.locator('.companion-pet-usage-tray');
  await expect(tray).toContainText('61%');
  await expect(tray).toContainText('42%');
  await expectDeviceName(page, '我的工作电脑');
  await expect(tray.getByRole('img', { name: /重置卡/ })).toHaveText('2');
  await screenshot(page, info, 'web-desktop-pet-usage-tray');
  const trigger = page.locator(dock);
  const point = await trigger.boundingBox();
  if (!point) throw new Error('Pet bounds unavailable');
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: point.x + point.width / 2, y: point.y + point.height / 2 }] });
  const pin = page.getByRole('menuitemcheckbox', { name: '数据卡片' });
  await expect(pin).toBeChecked();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(pin).toBeVisible();
  await expect(page.getByRole('menuitemcheckbox', { name: '显示宠物', exact: true })).toBeChecked();
  await screenshot(page, info, 'web-desktop-touch-menu');
  await pin.click();
  await expect(tray).toHaveCount(0);
  const details = page.getByRole('dialog', { name: '数据详情', exact: true });
  await expect(details).toHaveCount(0);
  await trigger.click({ button: 'right' });
  await expect(pin).not.toBeChecked();
  await pin.click();
  await tray.click();
  await expect(details).toContainText('我的工作电脑');
  await expect(details).toContainText('61%');
  expect(await details.evaluate(panel => panel.scrollHeight - panel.clientHeight)).toBeLessThanOrEqual(1);
  await screenshot(page, info, 'web-desktop-pet-usage-details');
  const fontSize = () => details.evaluate(panel => parseFloat(getComputedStyle(panel).fontSize));
  const defaultSize = await fontSize();
  await page.setViewportSize({ width: 960, height: 720 });
  await page.evaluate(() => {
    localStorage.setItem('codex-switch:global-font-size', '24');
    window.dispatchEvent(new StorageEvent('storage', { key: 'codex-switch:global-font-size' }));
  });
  await expect.poll(fontSize).toBeCloseTo(defaultSize * 24 / 14);
  await expectDeviceName(page, '我的工作电脑');
  expect(await details.evaluate(panel => panel.scrollHeight - panel.clientHeight)).toBeLessThanOrEqual(1);
  expect(await tray.locator('.companion-pet-usage-metric strong').evaluateAll(nodes =>
    nodes.every(node => node.scrollWidth <= node.clientWidth))).toBe(true);
  await screenshot(page, info, 'web-desktop-pet-usage-details-large');
  await page.evaluate(() => {
    localStorage.removeItem('codex-switch:global-font-size');
    window.dispatchEvent(new StorageEvent('storage', { key: 'codex-switch:global-font-size' }));
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await details.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(details).toContainText('63%');
  await expect.poll(async () => (await state(request)).operations.filter(entry =>
    entry.operation === PET_USAGE_REFRESH && entry.deviceId === 'computer').length).toBe(1);
  await details.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(tray).toBeVisible();

  const selectComputer = page.getByRole('button', { name: '选择电脑', exact: true });
  await selectComputer.click();
  await page.getByRole('button', { name: laptopName + ' 在线', exact: true }).click();
  await expect(tray).toContainText('75%');
  await expectDeviceName(page, laptopName);
  await screenshot(page, info, 'web-desktop-long-device-name');
  await expect(tray).not.toContainText('42%');
  await expect(tray.getByRole('img', { name: /重置卡/ })).toHaveCount(0);
  await expect.poll(async () => (await state(request)).operations.filter(entry =>
    entry.operation === PET_USAGE_READ && entry.deviceId === 'laptop').length).toBe(1);
  await tray.click();
  await expect(details).toContainText('另一台电脑');
  await screenshot(page, info, 'web-desktop-pet-usage-legacy-host');
  const beforeFallbackRefresh = await operationCount(request, 'usageSummary');
  await details.getByRole('button', { name: '刷新', exact: true }).click();
  await expect.poll(() => operationCount(request, 'usageSummary')).toBeGreaterThan(beforeFallbackRefresh);
  expect(await operationCount(request, PET_USAGE_REFRESH)).toBe(1);
  await details.getByRole('button', { name: '关闭', exact: true }).click();

  const settingsAgain = await petSettings(page);
  await settingsAgain.getByRole('switch', { name: '数据卡片' }).click();
  await expect(tray).toHaveCount(0);
  await expect(page.locator(dock)).toBeVisible();
  await page.keyboard.press('Escape');
  await navigate(page, '聊天');
  const beforeDisabled = await operationCount(request, PET_USAGE_READ);
  await selectComputer.click();
  await page.getByRole('button', { name: '我的工作电脑 在线', exact: true }).click();
  await expect(selectComputer).toContainText('我的工作电脑');
  await expect(tray).toHaveCount(0);
  await request.post(fixtureUrl + '/test/chat-event', { data: { method: 'guiAccounts/changed', params: {} } });
  expect(await operationCount(request, PET_USAGE_READ)).toBe(beforeDisabled);
});

test('desktop imports a sprite pack and restores its appearance on reload', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await page.setViewportSize({ width: 960, height: 800 });
  await page.addInitScript(() => {
    localStorage.setItem('codex-switch.web.theme.v1', 'dark');
    localStorage.setItem('codex-switch:global-font-size', '20');
  });
  await login(page);
  const dialog = await petSettings(page);
  await dialog.getByRole('switch', { name: '显示宠物' }).click();
  const builtinUrl = await loadedBuiltinSprite(page);
  await dialog.getByRole('radiogroup', { name: '大小' }).getByText('250%', { exact: true }).click();
  await petSize(page, 250);
  const input = dialog.locator('input[type=file][accept]');
  const pack = process.env.COMPANION_PET_TEST_PACK;
  if (pack) {
    await input.setInputFiles([path.join(pack, 'pet.json'), path.join(pack, 'spritesheet.webp')]);
  } else {
    const png = await page.evaluate(() => {
      const atlas = document.createElement('canvas');
      atlas.width = 1536;
      atlas.height = 2288;
      const ctx = atlas.getContext('2d')!;
      ctx.fillStyle = '#558fba';
      for (let row = 0; row < 11; row++) for (let col = 0; col < 8; col++) {
        ctx.fillRect(col * 192 + 60, row * 208 + 60, 72, 72);
      }
      return atlas.toDataURL('image/png').split(',')[1];
    });
    await input.setInputFiles([
      { name: 'pet.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
        id: 'fixture', displayName: 'Fixture', spritesheetPath: 'atlas.png', spriteVersionNumber: 2,
      })) },
      { name: 'atlas.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') },
    ]);
  }
  await expect(page.locator(importedSprite)).toBeVisible();
  await screenshot(page, info, 'web-desktop-dark-large-imported-settings');
  const previewToggle = dialog.getByRole('button', { name: '预览动作' });
  await previewToggle.click();
  const preview = dialog.locator('.companion-pet-preview');
  await preview.locator('.ant-select-selector').click();
  await page.locator('.ant-select-dropdown:visible').getByText('工作中', { exact: true }).click();
  await expect(preview.locator('.companion-pet-status')).toHaveText('工作中');
  await expect(preview.locator(importedSprite)).toBeVisible();
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
  await screenshot(page, info, 'web-desktop-dark-large-imported-status');
  await previewToggle.click();
  await page.keyboard.press('Escape');
  await navigate(page, '聊天');
  const builtinRequests: string[] = [];
  page.on('request', req => { if (req.url() === builtinUrl) builtinRequests.push(req.url()); });
  await page.reload();
  await expect(page.locator(importedSprite)).toBeVisible();
  await petSize(page, 250);
  const tray = page.locator('.companion-pet-usage-tray');
  await expect(tray).toContainText('61%');
  await expect.poll(() => tray.locator('.companion-pet-usage-metric strong').evaluateAll(values =>
    values.length === 2 && values.every(value => value.scrollWidth <= value.clientWidth))).toBe(true);
  expect(builtinRequests).toEqual([]);
  const pet = await page.locator('.companion-pet').boundingBox();
  const composer = await page.locator('.chat-composer:visible').boundingBox();
  expect(pet && composer && pet.y + pet.height < composer.y).toBe(true);
  await screenshot(page, info, 'web-desktop-dark-large-imported-pet');
  await page.setViewportSize({ width: 900, height: 620 });
  await expect(tray).toContainText('61%');
  await tray.click();
  const usageDetails = page.getByRole('dialog', { name: '数据详情', exact: true });
  await expect(usageDetails).toBeVisible();
  const detailsBounds = await usageDetails.boundingBox();
  expect(detailsBounds && detailsBounds.y >= 2 && detailsBounds.x >= 2
    && detailsBounds.x + detailsBounds.width <= 900 && detailsBounds.height >= 180).toBe(true);
  await usageDetails.locator('dd').last().scrollIntoViewIfNeeded();
  await expect(usageDetails.locator('dd').last()).toBeInViewport();
  await screenshot(page, info, 'web-desktop-short-large-imported-usage');
  await usageDetails.getByRole('button', { name: '关闭', exact: true }).click();
  await page.setViewportSize({ width: 960, height: 800 });
  const settingsAgain = await petSettings(page);
  const picker = settingsAgain.getByRole('radiogroup', { name: '外观' });
  await picker.getByText('鲸鱼娘', { exact: true }).click();
  await expect(page.locator('[data-builtin="whale"]')).toBeVisible();
  await page.reload();
  const reopened = await petSettings(page);
  const rememberedPicker = reopened.getByRole('radiogroup', { name: '外观' });
  await expect(rememberedPicker.getByRole('radio', { name: '鲸鱼娘' })).toBeChecked();
  await rememberedPicker.locator('label').filter({ has: page.locator('input[value="imported"]') }).click();
  await expect(page.locator(importedSprite)).toBeVisible();
  await settingsAgain.getByRole('button', { name: '恢复默认外观' }).click();
  expect(await loadedBuiltinSprite(page)).toBe(builtinUrl);
  await expect(settingsAgain.getByRole('button', { name: '导入文件夹' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(settingsAgain).toBeHidden();
  await navigate(page, '聊天');
  await page.reload();
  expect(await loadedBuiltinSprite(page)).toBe(builtinUrl);
  await screenshot(page, info, 'web-desktop-dark-large-restored-pet');
});

test('resizes the companion and previews task animations independently', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop');
  await request.post(fixtureUrl + '/test/reset');
  await login(page);
  const dialog = await petSettings(page);
  await dialog.getByRole('switch', { name: '显示宠物' }).click();
  await dialog.getByRole('radiogroup', { name: '大小' }).getByText('200%', { exact: true }).click();
  await petSize(page, 200);
  const realPet = page.locator(dock);
  const liveLabel = await realPet.getAttribute('aria-label');
  const preview = dialog.locator('.companion-pet-preview');
  const toggle = dialog.getByRole('button', { name: '预览动作' });
  await toggle.click();
  const automatic = dialog.getByRole('switch', { name: '自动轮播' });
  await expect(automatic).toBeChecked();
  const first = await preview.getAttribute('data-status');
  await expect.poll(() => preview.getAttribute('data-status')).not.toBe(first);

  const poses = [
    ['工作中', 'running', '70%'], ['等待回复', 'waiting', '60%'], ['已完成', 'completed', '40%'],
    ['出错', 'error', '50%'], ['待机', 'idle', '0%'],
  ];
  for (const [label, status, row] of poses) {
    await preview.locator('.ant-select-selector').click();
    await page.locator('.ant-select-dropdown:visible').getByText(label, { exact: true }).click();
    await expect(automatic).not.toBeChecked();
    await expect(preview).toHaveAttribute('data-status', status);
    await expect(preview.locator('.companion-pet-status')).toHaveText(label);
    await expect(preview.locator(builtinSprite)).toHaveCSS('background-position-y', row);
    await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
    await screenshot(page, info, `web-desktop-200-${status}-preview`);
  }
  await expect(automatic).not.toBeChecked();
  await expect(realPet).toHaveAttribute('aria-label', liveLabel!);
  await toggle.click();
  await expect(preview).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toggle.click();
  await expect(automatic).not.toBeChecked();
  await expect(preview.locator(builtinSprite)).toHaveCSS('animation-name', 'none');
});
