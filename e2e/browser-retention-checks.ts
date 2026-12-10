import { expect, type Page, type TestInfo } from '@playwright/test';

async function prepareBrowser(page: Page, dark: boolean) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(dark => {
    if (window !== window.top) return;
    localStorage.setItem('codex-switch.web.theme.v1', dark ? 'dark' : 'light');
    localStorage.setItem('codex-switch:global-font-size', dark ? '20' : '14');
    localStorage.setItem('codex-switch.web.session.v1', JSON.stringify({
      baseUrl: `${location.origin}/renderer-account`, email: 'browser@example.test',
      accessToken: 'fixture', refreshToken: 'fixture',
    }));
  }, dark);
  await page.route('**/renderer-account/**', route => route.fulfill({ json: {
    accounts: [], devices: [], providers: [], email: 'browser@example.test', id: 'browser', ticket: 'fixture',
  } }));
  const loads = new Map<string, number>();
  await page.route('**/renderer-page/*', route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!;
    loads.set(name, (loads.get(name) ?? 0) + 1);
    return route.fulfill({ contentType: 'text/html', body: `
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <h1>Page ${name}</h1><input aria-label="Draft" value="original">
      <a href="/renderer-page/detail-two">Open details</a>` });
  });
  await page.goto('./');
  await page.locator('.mobile-tabbar').getByRole('tab', { name: '浏览器', exact: true }).click();
  return loads;
}

export async function verifyMobileBrowserRetention(page: Page, info: TestInfo, dark: boolean) {
  const loads = await prepareBrowser(page, dark);
  const browser = page.locator('.browser-main-page');
  const address = browser.getByLabel('页面地址', { exact: true });
  const selected = () => browser.locator('.browser-tab-selected iframe').contentFrame();
  const select = async (index: number, count = 5) => {
    await browser.getByRole('button', { name: `管理标签页（${count}）` }).click();
    await browser.locator('.browser-tab-select').nth(index).click();
  };
  const visit = async (number: number) => {
    if (number > 1) await browser.getByRole('button', { name: '新标签页', exact: true }).click();
    await address.fill(`${new URL(info.project.use.baseURL!).origin}/renderer-page/${number}`);
    await address.press('Enter');
    await expect(selected().getByRole('heading')).toHaveText(`Page ${number}`);
  };
  for (const number of [1, 2, 3, 4, 5]) {
    await visit(number);
    if (number === 2) {
      await selected().getByRole('link').click();
      await expect(selected().getByRole('heading')).toHaveText('Page detail-two');
    }
    await selected().getByRole('textbox').fill(`unsaved-${number}`);
    await expect(browser.locator('iframe')).toHaveCount(number);
  }
  const before = [...loads];
  const navigation = page.locator('.mobile-tabbar');
  await navigation.getByRole('tab', { name: '发现', exact: true }).click();
  await expect(browser.locator('iframe')).toHaveCount(5);
  await navigation.getByRole('tab', { name: '浏览器', exact: true }).click();
  for (const index of [0, 1, 2, 3, 4]) {
    await select(index);
    await expect(selected().getByRole('textbox')).toHaveValue(`unsaved-${index + 1}`);
  }
  expect([...loads]).toEqual(before);
  const prefix = `web-mobile-${dark ? 'dark-20px' : 'light-14px'}`;
  await expect(page.locator('.adm-toast-mask')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`${prefix}-five-retained-page.png`) });
  await browser.getByRole('button', { name: '管理标签页（5）' }).click();
  await expect(browser.locator('.browser-tab-select')).toHaveCount(5);
  await page.screenshot({ path: info.outputPath(`${prefix}-five-retained-tabs.png`) });
  await browser.locator('.browser-tab-select').first().click();
  await visit(6);
  await expect(browser.locator('iframe')).toHaveCount(5);
  await select(0, 6);
  await expect(selected().getByRole('textbox')).toHaveValue('unsaved-1');
  await select(1, 6);
  await expect(address).toHaveValue(/\/renderer-page\/detail-two$/);
  await expect(selected().getByRole('textbox')).toHaveValue('original');
  expect(loads.get('detail-two')).toBe(2);
  expect(loads.get('1')).toBe(1);
  await page.screenshot({ path: info.outputPath(`${prefix}-sixth-tab-eviction.png`) });
  await browser.getByRole('button', { name: '管理标签页（6）' }).click();
  await browser.locator('.pm-browser-page').nth(5).locator('.browser-tab-card-header button').click();
  await browser.locator('.browser-tab-select').nth(1).click();
  await visit(7);
  await expect(browser.locator('iframe')).toHaveCount(5);
  await select(3, 6);
  await expect(selected().getByRole('textbox')).toHaveValue('unsaved-4');
  expect(loads.get('4')).toBe(1);
}
