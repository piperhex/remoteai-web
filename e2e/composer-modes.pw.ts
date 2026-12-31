import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { connect, fixtureUrl, login, screenshot, send, settled, state } from './chat-helpers';

test.use({ launchOptions: testBrowserLaunchOptions({ args: ['--blink-settings=caretBrowsingEnabled=true'] }) });

async function checkToolbar(row: Locator, input: Locator, title: string, mobile: boolean) {
  const mode = row.locator('[data-composer-mode]');
  await expect(mode).toHaveText(title);
  await expect(mode.getByRole('button')).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await expect(input).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  const add = (await row.locator('.chat-composer-add').boundingBox())!;
  const previous = mobile ? add : (await row.locator('.chat-composer-access').boundingBox())!;
  const bounds = (await mode.boundingBox())!;
  expect(bounds.x - previous.x - previous.width).toBeGreaterThanOrEqual(-1);
  expect(bounds.x - previous.x - previous.width).toBeLessThan(12);
  expect(bounds.width).toBeLessThan(100);
  expect(Math.abs(bounds.y + bounds.height / 2 - add.y - add.height / 2)).toBeLessThan(3);
  expect(await row.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
}

async function checkSavedGoal(page: Page, info: TestInfo) {
  const objective = '在手机和电脑上检查目标详情';
  await send(page, '/goal ' + objective);
  const row = page.locator('.chat-composer-actions');
  const view = row.getByRole('button', { name: '查看目标', exact: true });
  await expect(view).toBeVisible();
  expect(await row.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  await screenshot(page, info, 'goal-saved-dark-large', 'initial');
  if (info.project.use.hasTouch) await view.tap(); else await view.click();
  const details = page.locator('.chat-goal-details .chat-goal-objective');
  await expect(details).toHaveText(objective);
  await expect(details).toBeInViewport({ ratio: 1 });
  const sheet = page.locator('.chat-goal-sheet');
  await expect(sheet).toHaveCSS('opacity', '1');
  await expect(sheet).toHaveCSS('--app-ink', /\S/);
  await screenshot(page, info, 'goal-details-dark-large', 'initial');
}

test('keeps mode controls inline at large font sizes and sends only the task in the selected mode',
  async ({ page, request }, info) => {
    const mobile = !!info.project.use.hasTouch;
    await page.setViewportSize({ width: mobile ? 360 : 980, height: mobile ? 800 : 900 });
    await page.addInitScript(() => {
      localStorage.setItem('codex-switch:global-font-size', '18');
      localStorage.setItem('codex-switch.web.theme.v1', 'dark');
    });
    await request.post(fixtureUrl + '/test/reset');
    await login(page);
    await connect(page);
    await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 16_000 });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const input = page.getByRole('textbox', { name: '聊天消息' });
    const row = page.locator('.chat-composer-actions');
    const messages = async () => (await state(request)).operations
      .filter(item => item.operation === 'send' || item.operation === 'goalSet')
      .map(item => [item.text, item.planMode]);
    for (const [command, title] of [['goal', '目标'], ['plan', '计划']]) {
      await input.fill('／' + command);
      const item = page.getByRole('menuitem', { name: title + '模式', exact: true });
      await expect(item).toBeEnabled();
      if (command === 'goal') {
        if (mobile) await item.tap(); else await item.click();
      } else if (mobile) {
        // Simulate keyboards that insert a line break without dispatching a keydown.
        await page.keyboard.insertText('\n');
      } else await input.press('Enter');
      await expect(input).toHaveValue('');
      await expect(input).toBeFocused();
      await checkToolbar(row, input, title, mobile);
      await screenshot(page, info, command + '-dark-large', 'initial');
    }
    expect(await messages()).toEqual([]);
    await send(page, '整理工作清单');
    await settled(page);
    await expect.poll(messages).toEqual([['整理工作清单', true]]);
    await row.getByRole('button', { name: '退出计划模式', exact: true }).click();
    await send(page, '开始第一项');
    await expect.poll(messages).toEqual([['整理工作清单', true], ['开始第一项', false]]);
    await settled(page);
    await send(page, '/plan 检查结果');
    await expect.poll(messages).toEqual([['整理工作清单', true], ['开始第一项', false], ['检查结果', true]]);
    await settled(page);
    await checkSavedGoal(page, info);
  });

test('keeps the send button usable with a saved goal on a small phone', async ({ page, request }, info) => {
  test.skip(!info.project.use.hasTouch, 'Phone layout');
  await page.setViewportSize({ width: 320, height: 680 });
  await page.addInitScript(() => localStorage.setItem('codex-switch:global-font-size', '24'));
  await request.post(fixtureUrl + '/test/reset');
  await login(page);
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 16_000 });
  await send(page, '/goal 检查小屏幕');
  const row = page.locator('.chat-composer-actions');
  const view = row.getByRole('button', { name: '查看目标', exact: true });
  const input = page.getByRole('textbox', { name: '聊天消息' });
  await expect(view).toBeVisible();
  const voice = row.getByRole('button', { name: '语音输入', exact: true });
  await expect(voice).toBeVisible();
  await input.fill('/plan');
  await input.press('Enter');
  await input.fill('保留这条草稿');
  const submit = row.getByRole('button', { name: '发送消息', exact: true });
  for (const mode of ['plan', 'goal']) {
    const control = row.locator('[data-composer-mode="' + mode + '"]');
    await expect(control).toBeVisible();
    await expect(submit).toBeEnabled();
    await expect(voice).toHaveCount(0);
    const model = row.locator('.chat-model span').first();
    expect(await model.evaluate(el => el.clientWidth >= parseFloat(getComputedStyle(el).fontSize))).toBe(true);
    const tag = (await control.boundingBox())!;
    const button = (await submit.boundingBox())!;
    expect(tag.x + tag.width).toBeLessThan(button.x);
    expect(Math.abs(tag.y + tag.height / 2 - button.y - button.height / 2)).toBeLessThan(2);
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await screenshot(page, info, mode + '-small-phone', 'initial');
    if (mode === 'plan') await control.getByRole('button', { name: '退出计划模式' }).tap();
  }
  await expect(view).toBeVisible();
  await expect(input).toHaveValue('保留这条草稿');
  await submit.tap();
  await settled(page);
  await expect(voice).toBeVisible();
  const sends = (await state(request)).operations.filter(item => item.operation === 'send');
  expect(sends.map(item => [item.text, item.planMode])).toEqual([['保留这条草稿', false]]);
});
