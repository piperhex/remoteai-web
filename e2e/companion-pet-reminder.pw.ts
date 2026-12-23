import { expect, test, type Locator, type Page } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { longPress } from '../../desktop/e2e/project-browser-touch';
import { fixtureUrl, login, navigate, screenshot } from './chat-helpers';
import { loadedBuiltinSprite, petSettings } from './companion-pet-helpers';

const dock = '.companion-pet-trigger';
const panel = '.companion-pet-reminder';
const bell = '.companion-pet-reminder-bell';
const longMessage = '起身去倒一杯温水，活动一下肩膀和手腕。走到窗边看看远处的树，给自己几分钟的休息时间。回来后，请记得保存并备份今天的工作。';
const firstMessage = '站起来喝杯水';

test.use({ launchOptions: testBrowserLaunchOptions({
  args: ['--blink-settings=caretBrowsingEnabled=true'], ignoreDefaultArgs: ['--hide-scrollbars'],
}) });

test.beforeEach(async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop');
  await request.post(fixtureUrl + '/test/reset');
});

async function startReminder(page: Page, options: { large?: boolean; positioned?: boolean; dark?: boolean } = {}) {
  page.setDefaultNavigationTimeout(90_000);
  await page.clock.install();
  await page.addInitScript(({ large, dark, positioned, message }) => {
    localStorage.setItem('codex-switch.web.theme.v1', dark ? 'dark' : 'light');
    localStorage.setItem('codex-switch:global-font-size', large ? '24' : '14');
    localStorage.setItem('remoteai:companion-pet-enabled', 'true');
    localStorage.setItem('remoteai:companion-pet-size', large ? '250' : '150');
    localStorage.setItem('remoteai:companion-pet-reminder', JSON.stringify({ enabled: true, minutes: 1, message }));
    if (positioned) localStorage.setItem('remoteai:companion-pet-position', JSON.stringify({ x: 550, y: 180 }));
  }, { ...options, message: options.large || options.positioned ? longMessage : firstMessage });
  await login(page);
  await expect(page.locator(dock)).toBeVisible();
  await expect(page.locator('.companion-pet-usage-tray')).toBeVisible();
  await loadedBuiltinSprite(page);
}

async function showBell(page: Page, message: string) {
  await page.clock.fastForward(60_010);
  await expect(page.locator(panel).getByRole('status')).toHaveText(message);
  await expect(page.locator(panel)).toBeInViewport({ ratio: 1 });
  await page.clock.fastForward(30_010);
  await expect(page.locator(bell)).toBeVisible();
  await expect(page.locator(panel)).toBeHidden();
}

async function expectLastLine(region: Locator) {
  await expect.poll(() => region.evaluate(node => {
    const last = node.querySelector('p')!.getBoundingClientRect().bottom;
    return last <= node.getBoundingClientRect().bottom && last <= innerHeight;
  })).toBe(true);
}

test('fits the default dock at maximum pet size and keeps the preview open over its text', async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await startReminder(page, { large: true });
  await showBell(page, longMessage);
  await page.locator(bell).hover();
  const reminder = page.locator(panel);
  await expect(reminder).toBeInViewport({ ratio: 1 });
  const body = (await reminder.getByRole('status').boundingBox())!;
  await page.mouse.move(body.x + body.width / 2, body.y + body.height / 2, { steps: 24 });
  await page.clock.fastForward(500);
  await expect(reminder).toBeVisible();
  await expectLastLine(reminder);
  await screenshot(page, info, 'web-reminder-light-24-dock', 'initial');
  await page.mouse.move(1, 1);
  await expect(reminder).toBeHidden();
  await expect(page.locator(bell)).toBeVisible();
});

test('scrolls an overflowing preview by pointer and keyboard beside a moved pet', async ({ page }, info) => {
  await page.setViewportSize({ width: 1120, height: 660 });
  await startReminder(page, { large: true, dark: true, positioned: true });
  await showBell(page, longMessage);
  const reminder = page.locator(panel);
  await page.locator(bell).hover();
  await expect(reminder).toBeInViewport({ ratio: 1 });
  expect(await reminder.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  await reminder.hover();
  await page.clock.fastForward(500);
  await page.mouse.wheel(0, 500);
  await expectLastLine(reminder);
  await screenshot(page, info, 'web-reminder-dark-24-wheel', 'initial');
  await page.mouse.move(1, 1);
  await expect(reminder).toBeHidden();
  await page.locator('.companion-pet-usage-tray').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator(bell)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(reminder).toBeFocused();
  expect(await reminder.evaluate(node => node.scrollTop)).toBe(0);
  await page.keyboard.press('PageDown');
  await expectLastLine(reminder);
  await screenshot(page, info, 'web-reminder-dark-24-keyboard', 'initial');
  await page.clock.fastForward(30_010);
  await expect(page.locator(bell)).toBeHidden();
  await expect(reminder.getByRole('status')).toHaveText(longMessage);
  expect(await reminder.evaluate(node => node.scrollTop)).toBe(0);
  await reminder.focus();
  await page.keyboard.press('Escape');
  await expect(page.locator(dock)).toBeFocused();
  await expect(reminder).toBeHidden();
  await expect(page.locator(bell)).toBeHidden();
});

test('keeps the bell message after editing settings and shows the new text next time', async ({ page }, info) => {
  await startReminder(page);
  await showBell(page, firstMessage);
  const settings = await petSettings(page);
  const nextMessage = '去会议室开会';
  await settings.getByRole('textbox', { name: '消息内容' }).fill(nextMessage);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await navigate(page, '聊天');
  await page.locator(bell).hover();
  const status = page.locator(panel).getByRole('status');
  await expect(status).toHaveText(firstMessage);
  await screenshot(page, info, 'web-reminder-previous-message', 'initial');
  await page.clock.fastForward(30_010);
  await expect(status).toHaveText(nextMessage);
  await expect(page.locator(bell)).toBeHidden();
  await screenshot(page, info, 'web-reminder-next-message', 'initial');
});

test.describe('touchscreen desktop', () => {
  test.use({ hasTouch: true });
  test('first tap previews the bell and second tap dismisses it', async ({ page }, info) => {
    await startReminder(page, { dark: true });
    await showBell(page, firstMessage);
    const toggle = page.locator(bell);
    await toggle.tap();
    await expect(page.locator(panel).getByRole('status')).toHaveText(firstMessage);
    await screenshot(page, info, 'web-reminder-dark-touch', 'initial');
    await toggle.tap();
    await expect(toggle).toBeHidden();
    await expect(page.locator(panel)).toBeHidden();
  });
});

async function observeDeliveries(page: Page) {
  await page.locator('.companion-pet').evaluate((pet, selector) => {
    const observer = new MutationObserver(records => {
      for (const { addedNodes } of records) {
        if (Array.from(addedNodes).some(node => node instanceof Element && node.matches(selector))) {
          pet.dataset.deliveries = String(Number(pet.dataset.deliveries ?? 0) + 1);
        }
      }
    });
    observer.observe(pet, { childList: true });
  }, panel);
}

for (const locks of [true, false]) {
  test(`delivers once across windows with Web Locks ${locks ? 'enabled' : 'unavailable'}`,
    async ({ page, context }) => {
      if (!locks) await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await startReminder(page);
      const other = await context.newPage();
      await other.goto('/web/');
      await expect(other.locator(dock)).toBeVisible();
      await Promise.all([observeDeliveries(page), observeDeliveries(other)]);
      const count = async () => (await page.locator(panel).count()) + (await other.locator(panel).count());
      await page.clock.fastForward(60_010);
      await expect.poll(count).toBe(1);
      const [winner, sibling] = await page.locator(panel).count() ? [page, other] : [other, page];
      await winner.locator(panel).getByRole('button', { name: '关闭' }).click();
      await sibling.evaluate(() => document.documentElement.requestFullscreen());
      await page.clock.fastForward(60_010);
      await expect(winner.locator(panel)).toBeVisible();
      await winner.locator(panel).getByRole('button', { name: '关闭' }).click();
      await sibling.evaluate(() => document.exitFullscreen());
      await page.clock.fastForward(1_000);
      expect(await count()).toBe(0);
      await page.clock.fastForward(59_010);
      await expect.poll(count).toBe(1);
      // Counting insertions catches even a brief duplicate reconciled by a later storage event.
      const deliveries = await Promise.all([page, other].map(tab =>
        tab.locator('.companion-pet').getAttribute('data-deliveries')));
      expect(Number(deliveries[0]) + Number(deliveries[1])).toBe(3);
      await other.close();
    });
}

test('desktop pet remembers reminders and shows the custom message after one minute', async ({ page }, info) => {
  test.slow();
  page.setDefaultNavigationTimeout(150_000);
  await login(page);
  const settings = await petSettings(page);
  await settings.getByRole('switch', { name: '显示宠物' }).click();
  const enabled = settings.getByRole('switch', { name: '时间提醒' });
  const interval = settings.getByRole('spinbutton', { name: '间隔分钟' });
  const message = settings.getByRole('textbox', { name: '消息内容' });
  const text = '起来站一站，喝口水吧！';
  await expect(enabled).not.toBeChecked();
  await enabled.click();
  await expect(interval).toHaveValue('45');
  await message.fill(text);
  await interval.fill('60');
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await page.reload();
  await petSettings(page);
  await expect(enabled).toBeChecked();
  await expect(interval).toHaveValue('60');
  await expect(message).toHaveValue(text);
  await loadedBuiltinSprite(page);
  await screenshot(page, info, 'web-desktop-pet-reminder-settings');

  const started = Date.now();
  await interval.fill('1');
  await interval.press('Tab');
  await expect(interval).toHaveValue('1');
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await navigate(page, '聊天');
  const reminder = page.locator('.companion-pet-reminder');
  const bell = page.locator('button.companion-pet-reminder-bell');
  await expect(reminder).toBeVisible({ timeout: 75_000 });
  expect(Date.now() - started).toBeGreaterThanOrEqual(59_000);
  await expect(bell).toBeHidden();
  await expect(reminder).toContainText(text);
  await expect(reminder).toBeInViewport({ ratio: 1 });
  await screenshot(page, info, 'web-desktop-pet-reminder-due');
  await expect(bell).toBeVisible({ timeout: 35_000 });
  expect(Date.now() - started).toBeGreaterThanOrEqual(89_000);
  await expect(reminder).toBeHidden();
  await expect(bell).toBeInViewport({ ratio: 1 });
  await screenshot(page, info, 'web-desktop-pet-reminder-bell');
  await bell.hover();
  await expect(reminder).toBeVisible();
  await expect(reminder).toContainText(text);
  await screenshot(page, info, 'web-desktop-pet-reminder-hover');
  await page.mouse.move(2, 2);
  await expect(reminder).toBeHidden();
  await expect(bell).toBeVisible();
  await bell.click();
  await expect(bell).toBeHidden();
  await expect(reminder).toBeHidden();

  await expect(reminder).toBeVisible({ timeout: 45_000 });
  await expect(reminder).toContainText(text);
  await reminder.getByRole('button', { name: '关闭' }).click();
  await expect(reminder).toBeHidden();
  await expect(bell).toBeHidden();

  const trigger = page.locator(dock);
  const menuToggle = page.getByRole('menuitemcheckbox', { name: '时间提醒' });
  await trigger.click({ button: 'right' });
  await expect(menuToggle).toBeChecked();
  await screenshot(page, info, 'web-desktop-pet-reminder-menu');
  await page.keyboard.press('Escape');
  await expect(menuToggle).toBeHidden();
  await longPress(page, trigger, '宠物');
  await expect(menuToggle).toBeChecked();
  await screenshot(page, info, 'web-desktop-pet-reminder-touch-menu');
  await menuToggle.click();
  await expect(menuToggle).toBeHidden();
  await petSettings(page);
  await expect(enabled).not.toBeChecked();
  await expect(settings.getByRole('switch', { name: '显示宠物' })).toBeChecked();
});
