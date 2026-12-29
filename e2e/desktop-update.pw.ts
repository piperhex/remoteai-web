import { expect, test, type Locator } from '@playwright/test';

const harness = 'e2e/desktop-update-harness.html';
test.beforeEach(async ({ request }) => { await request.get('http://127.0.0.1:1459/reset'); });

async function dragToEnd(list: Locator) {
  const page = list.page();
  const box = (await list.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const position = (step: number) => [{ x: box.x + box.width / 2, y: box.y + box.height * (.9 - step / 10) }];
  const atEnd = () => list.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
  try {
    for (let attempt = 0; attempt < 6 && !await atEnd(); attempt++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: position(0) });
      for (let step = 1; step <= 8; step++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: position(step) });
      }
      // Hold the finger still before lifting so the next tap selects a device instead of stopping a fling.
      await page.waitForTimeout(200);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await expect.poll(atEnd).toBe(true);
  } finally {
    await touch.detach();
  }
}

test('reads versions over WS and confirms the installed version', async ({ page, request }) => {
  await page.goto(harness);
  await expect(page.getByText('1.5.0', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查更新', exact: true }).click();
  await expect(page.getByText('v1.6.0', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '安装更新', exact: true }).click();
  await expect(page.getByText(/安装后电脑端会重启/)).toBeVisible();
  let state = await (await request.get('http://127.0.0.1:1459')).json();
  expect(state.requests.filter((entry: { action: string }) => entry.action === 'install')).toHaveLength(0);
  const width = await page.locator('.desktop-version').evaluate((element) => element.getBoundingClientRect().width);
  expect(width).toBeLessThanOrEqual(400);
  await page.screenshot({ path: `../../.codex-tmp/desktop-update-${test.info().project.name}.png`, caret: 'initial' });
  await page.getByRole('button', { name: '安装并重启', exact: true }).click();
  await expect(page.getByText('电脑端已更新。', { exact: true })).toBeVisible();
  await expect(page.getByText('1.6.0', { exact: true })).toBeVisible();
  state = await (await request.get('http://127.0.0.1:1459')).json();
  expect(state.requests.filter((entry: { action: string }) => entry.action === 'install')).toHaveLength(1);
});

test('disables offline and legacy computers and avoids stale versions after selection', async ({ page, isMobile }) => {
  await page.goto(harness);
  if (isMobile) await page.getByRole('radio', { name: /离线电脑/ }).tap();
  else await page.getByLabel('选择电脑').selectOption('offline');
  await expect(page.getByText('电脑已离线，请打开电脑端后重试。')).toBeVisible();
  await expect(page.getByRole('button', { name: '检查更新', exact: true })).toBeDisabled();
  if (isMobile) await page.getByRole('radio', { name: /旧版电脑/ }).tap();
  else await page.getByLabel('选择电脑').selectOption('old');
  await expect(page.getByText('请先在电脑上更新 Remote AI，再使用远程更新。')).toBeVisible();
  await expect(page.getByText('1.3.0', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeDisabled();
});

for (const colorScheme of ['light', 'dark'] as const) {
  for (const size of [14, 18]) {
    test(`mobile computer list scrolls at the sheet edge - ${colorScheme} ${size}`,
      async ({ page, request, isMobile }) => {
        test.skip(!isMobile, 'Desktop uses a select inside a dialog.');
        const capture = (state: string) => page.screenshot({ caret: 'initial', animations: 'disabled',
          path: `../../.codex-tmp/desktop-version/web-${colorScheme}-${size}-${state}.png` });
        await page.emulateMedia({ colorScheme });
        await page.addInitScript(font => localStorage.setItem('codex-switch:global-font-size', String(font)), size);
        await page.goto(harness);
        const list = page.locator('.desktop-version-scroll');
        const actions = page.locator('.desktop-version-actions');
        await expect(page.getByText('1.5.0', { exact: true })).toBeVisible();
        await expect(actions).toBeInViewport({ ratio: 1 });
        expect(await list.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
        await capture('short');
        await request.get('http://127.0.0.1:1459/reset?scenario=many');
        await page.reload();
        await expect(page.getByRole('radio')).toHaveCount(15);
        await expect(actions).toBeInViewport({ ratio: 1 });
        const sheet = (await page.locator('.desktop-version-sheet').boundingBox())!;
        const viewport = (await list.boundingBox())!;
        const card = (await list.locator('label').first().boundingBox())!;
        expect(viewport.x + viewport.width).toBeCloseTo(sheet.x + sheet.width);
        expect(card.x - sheet.x).toBeCloseTo(20);
        expect(sheet.x + sheet.width - card.x - card.width).toBeCloseTo(20);
        expect(await list.evaluate(el => getComputedStyle(el, '::-webkit-scrollbar').width)).toBe('8px');
        expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
        const footer = await actions.boundingBox();
        await capture('top');
        await dragToEnd(list);
        const last = page.getByRole('radio', { name: /办公电脑 12/ });
        await expect(last).toBeInViewport({ ratio: 1 });
        await last.tap();
        await expect(last).toBeChecked();
        expect(await actions.boundingBox()).toEqual(footer);
        await capture('end');
      });
  }
}

test('shows no update and keeps installation unavailable', async ({ page, request }) => {
  await request.get('http://127.0.0.1:1459/reset?scenario=latest');
  await page.goto(harness);
  await page.getByRole('button', { name: '检查更新', exact: true }).click();
  await expect(page.getByText('电脑端已是最新版本。')).toBeVisible();
  await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeDisabled();
});

test('receives download progress and failure without polling and restores retry controls', async ({ page, request }) => {
  await request.get('http://127.0.0.1:1459/reset?scenario=failure');
  await page.goto(harness);
  await page.getByRole('button', { name: '检查更新', exact: true }).click();
  await page.getByRole('button', { name: '安装更新', exact: true }).click();
  await page.getByRole('button', { name: '安装并重启', exact: true }).click();
  await expect(page.getByRole('progressbar')).toHaveAttribute('value', '67');
  await page.screenshot({ path: `../../.codex-tmp/desktop-update-progress-${test.info().project.name}.png` });
  await expect(page.getByText('安装更新失败，请稍后重试。')).toBeVisible();
  await expect(page.getByRole('button', { name: '检查更新', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: '安装更新', exact: true })).toBeEnabled();
  await page.screenshot({ path: `../../.codex-tmp/desktop-update-retry-${test.info().project.name}.png` });
  const { requests } = await (await request.get('http://127.0.0.1:1459')).json();
  expect(requests.map(({ action }: { action: string }) => action)).toEqual(['status', 'check', 'install']);
  expect(requests.every(({ watch }: { watch: boolean }) => watch === true)).toBe(true);
});
