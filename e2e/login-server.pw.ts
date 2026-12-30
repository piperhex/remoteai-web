import { expect, test, type Page } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { languageOption } from './language-settings';

test.use({ launchOptions: testBrowserLaunchOptions({
  args: ['--enable-caret-browsing', '--blink-settings=caretBrowsingEnabled=true'],
}) });

function controls(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  return {
    settings: button('设置'), address: page.getByLabel('云端服务器地址', { exact: true }),
    save: button('保存'), cancel: button('取消'), reset: button('恢复默认'),
    email: page.getByPlaceholder('name@example.com'), password: page.getByPlaceholder('输入登录密码'),
  };
}

test('server changes require a valid saved URL and survive a reload independently of sign-in', async ({ page }) => {
  const { settings, address, save, cancel, reset, email, password } = controls(page);
  await page.goto('./');
  await expect(settings).toBeVisible();
  await expect(address).toHaveCount(0);
  await expect(page.locator('.login-page')).not.toContainText(/令牌|云端服务器地址/);
  await expect(settings).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await email.fill('review@example.test');
  await password.fill('local-review');
  await settings.click();
  const original = await address.inputValue();
  await expect(address).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await address.fill('ftp://example.test');
  await expectServerFormToFit(page);
  await save.click();
  await expect(page.getByRole('alert')).toContainText('https://');
  await address.fill('https://user:pass@example.test');
  await save.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await cancel.click();
  await expect(address).toHaveCount(0);
  await expect(email).toHaveValue('review@example.test');
  await expect(password).toHaveValue('local-review');
  await settings.click();
  await expect(address).toHaveValue(original);
  await address.fill('https://cloud.example.test:8443/Team///');
  await address.press('Enter');
  await expect(address).toHaveCount(0);
  await expect(page.locator('.login-page')).not.toContainText('cloud.example.test');
  await page.reload();
  await settings.click();
  await expect(address).toHaveValue('https://cloud.example.test:8443/Team');
  await reset.click();
  await expect(address).toHaveValue(original);
  await cancel.click();
  await settings.click();
  await expect(address).toHaveValue('https://cloud.example.test:8443/Team');
  await reset.click();
  await save.click();
  await expect(address).toHaveCount(0);
  await page.reload();
  await settings.click();
  await expect(address).toHaveValue(original);
});

async function expectServerFormToFit(page: Page) {
  const body = page.locator('.login-sheet :is(.adaptive-sheet-content, .ant-modal-body)');
  await expect(body).toBeVisible();
  expect(await body.evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0);
  expect(await body.evaluate(node => node.getBoundingClientRect().right <= innerWidth)).toBe(true);
}

test('enlarged server settings fit with the reset action and a phone keyboard', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('codex-switch:global-font-size', '20'));
  const { settings, address, save, reset } = controls(page);
  await page.goto('./');
  await settings.click();
  await address.fill('https://example.test:8443/deployment');
  await expect(reset).toBeVisible();
  await expectServerFormToFit(page);
  if (info.project.name === 'desktop') {
    await expect(address).toHaveCSS('font-size', '20px');
    return;
  }
  const keyboardTop = 420;
  await page.evaluate(top => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, 'height', { configurable: true, value: top - 12 });
    Object.defineProperty(viewport, 'offsetTop', { configurable: true, value: 12 });
    viewport.dispatchEvent(new Event('resize'));
  }, keyboardTop);
  await expect.poll(() => save.evaluate(button => button.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(keyboardTop);
  await expect(address).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(address).toHaveCount(0);
});

test('dismissing settings discards edits and keeps the sign-in form accessible', async ({ page }) => {
  const { settings, address, email } = controls(page);
  await page.goto('./');
  await email.fill('review@example.test');
  await settings.click();
  const original = await address.inputValue();
  await address.fill('https://discard.example.test');
  await address.press('Escape');
  await expect(address).toHaveCount(0);
  await expect(settings).toBeFocused();
  await settings.click();
  await expect(address).toHaveValue(original);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(address).toHaveCount(0);
  await page.getByRole('button', { name: '注册', exact: true }).click();
  await expect(page.locator('.registration-guide')).toBeVisible();
  await page.getByRole('button', { name: '返回登录' }).click();
  await expect(email).toHaveValue('review@example.test');
});

test('the sign-in form stays usable when rotating a phone', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'These dimensions cover phone rotation.');
  const { email, password, settings } = controls(page);
  const [width, height] = info.project.name === 'narrow' ? [320, 568] : [390, 844];
  await page.setViewportSize({ width, height });
  await page.goto('./');
  await email.fill('review@example.test');
  await email.blur();
  const submit = page.locator('.login-form button[type="submit"]');
  await expect(submit).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: height, height: width });
  for (const control of [settings, email, password, submit]) {
    await expect(control).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(height);
  await page.setViewportSize({ width, height });
  await expect(email).toHaveValue('review@example.test');
  await expect(submit).toBeInViewport({ ratio: 1 });
  if (info.project.name !== 'narrow') return;
  for (const [language, locale] of [['English', 'en-US'], ['Русский', 'ru-RU']]) {
    await page.locator('.login-language').click();
    await languageOption(page, language).click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(submit).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: height, height: width });
    await expect(submit).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width, height });
  }
});

test('a short keyboard viewport keeps the password and submit action together', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'The phone keyboard adapts only in the mobile layout.');
  const { password } = controls(page);
  if (info.project.name === 'narrow') await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  const original = page.viewportSize()!;
  await password.focus();
  const brand = page.getByRole('heading', { name: 'Remote AI' });
  for (const height of [490, 360]) {
    await page.setViewportSize({ width: original.width, height });
    await expect(brand).toBeHidden();
    await expect(password).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: '登录并查看' })).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize(original);
  await expect(brand).toBeVisible();
});

test('sign-in targets only the saved deployment, and locks settings during the request', async ({ page }) => {
  const { settings, address, save, email, password } = controls(page);
  await page.goto('./');
  await settings.click();
  const server = new URL('./cloud', page.url()).href;
  await address.fill(server + '/');
  await save.click();
  await expect(address).toHaveCount(0);
  const requests: string[] = [];
  let respond!: () => void;
  const pending = new Promise<void>(resolve => { respond = resolve; });
  await page.route('**/auth/login', async route => {
    requests.push(route.request().url());
    await pending;
    await route.fulfill({ status: 401, json: { message: '登录失败，请重试' } });
  });
  await email.fill('review@example.test');
  await email.press('Enter');
  await expect(password).toBeFocused();
  await password.fill('local-review');
  await page.getByRole('button', { name: '显示密码' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: '隐藏密码' }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await page.getByRole('checkbox').check();
  await password.press('Enter');
  try {
    await expect.poll(() => requests).toEqual([server + '/auth/login']);
    await expect(settings).toBeDisabled();
  } finally {
    respond();
  }
  await expect(settings).toBeEnabled();
  await expect(page.locator('.form-error')).toBeVisible();
  await settings.click();
  await expect(address).toHaveValue(server);
});

test('storage failure keeps the editor open and preserves the current choice', async ({ page }) => {
  const { settings, address, save, cancel } = controls(page);
  await page.goto('./');
  await settings.click();
  const original = await address.inputValue();
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.includes('login-server')) throw new DOMException('storage disabled');
      set.call(this, key, value);
    };
  });
  await address.fill('https://new.example.test');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('保存失败');
  await expect(address).toHaveValue('https://new.example.test');
  await cancel.click();
  await settings.click();
  await expect(address).toHaveValue(original);
});
