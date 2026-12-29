import { expect, test, type Locator, type Page } from '@playwright/test';
import { dragSheet } from './sheet-drag';

async function point(option: Locator) {
  await option.scrollIntoViewIfNeeded();
  const bounds = await option.boundingBox();
  if (!bounds) throw new Error('Missing setting option');
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

async function touchDrag(page: Page, from: Locator, to: Locator, cancel = false) {
  const start = await point(from);
  const end = await point(to);
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let step = 1; step <= 5; step++) {
      const x = start.x + (end.x - start.x) * step / 5;
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: start.y }] });
    }
    await expect(from).toBeChecked();
    await session.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  } finally { await session.detach(); }
  await expect(cancel ? from : to).toBeChecked();
}

test('Astra keeps persistent last with an accessible name and a compact phone symbol', async ({ page }, info) => {
  await page.goto('e2e/chat-settings-harness.html', { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const group = page.getByRole('radiogroup', { name: '推理强度' });
  const persistent = group.getByRole('radio', { name: '持续模式' });
  await expect(persistent).toHaveCount(0);
  await page.getByRole('button', { name: '设置模型' }).click();
  await page.getByRole('radio', { name: 'GPT-6.3-Astra' }).click();
  await expect(group.getByRole('radio').last()).toHaveAccessibleName('持续模式');
  await expect(persistent).toHaveText(info.project.name === 'mobile' ? '∞' : '持续模式');
  await touchDrag(page, group.getByRole('radio', { name: '极高' }), persistent);
  await page.screenshot({ path: info.outputPath('astra-persistent.png'), animations: 'disabled' });
  await persistent.press('ArrowLeft');
  await expect(group.getByRole('radio', { name: '超高' })).toBeChecked();
  await page.keyboard.press('End');
  await expect(persistent).toBeChecked();
  if (info.project.name === 'mobile') {
    await page.evaluate(() => document.documentElement.style.setProperty('--app-font-scale', '1.3'));
    await group.scrollIntoViewIfNeeded();
    expect(await group.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath('astra-large.png'), animations: 'disabled' });
  }
});

test('compact settings support touch dragging, cancellation, clicking and keyboard selection', async ({ page }, info) => {
  await page.goto('e2e/chat-settings-harness.html');
  if (info.project.name === 'mobile') {
    const credits = page.locator('.chat-usage-credits');
    await expect(credits).toHaveText('额度点数 56,879.423');
    await expect(credits).toBeVisible();
    await expect(page.locator('.sheet-header')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '关闭', exact: true })).toHaveCount(0);
  }
  await page.screenshot({ path: info.outputPath('settings-initial.png'), animations: 'disabled' });
  const effort = page.getByRole('radiogroup', { name: '推理强度' });
  const low = effort.getByRole('radio', { name: '低', exact: true });
  const ultra = effort.getByRole('radio', { name: '超高', exact: true });
  await expect(page.getByRole('radiogroup')).toHaveCount(3);
  await expect(page.getByText('推理强度', { exact: true })).toHaveCount(0);
  await low.click();
  await expect(effort.locator('.chat-setting-segments-thumb')).toHaveCSS('background-color', 'rgb(40, 111, 189)');
  await touchDrag(page, low, ultra, true);
  await touchDrag(page, low, ultra);
  await expect(effort.locator('.chat-setting-segments-thumb')).toHaveCSS('background-color', 'rgb(196, 75, 53)');
  await ultra.focus();
  await page.keyboard.press('Home');
  await expect(low).toBeChecked();
  await page.keyboard.press('End');
  await expect(ultra).toBeChecked();
  const speed = page.getByRole('radiogroup', { name: '速度模式' });
  const ultrafast = speed.getByRole('radio', { name: '超快模式', exact: true });
  await expect(ultra).toHaveText('超高');
  await expect(ultrafast).toHaveText(info.project.name === 'mobile' ? '超快' : '超快模式');
  await touchDrag(page, speed.getByRole('radio', { name: '普通模式', exact: true }), ultrafast);
  const access = page.getByRole('radiogroup', { name: '访问权限' });
  await touchDrag(page, access.getByRole('radio', { name: '完全访问' }), access.getByRole('radio', { name: '请求批准' }));
  await page.screenshot({ path: info.outputPath('compact-settings.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => document.documentElement.style.setProperty('--app-font-scale', '1.3'));
  for (const group of [effort, speed, access]) {
    expect(await group.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
  const context = page.locator('.chat-usage-card-context');
  await context.scrollIntoViewIfNeeded();
  await expect(context.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');
  await expect(page.locator('.chat-usage-cost').last()).toContainText('48.83 USD');
  await expect(page.locator('.chat-usage-card')).not.toContainText('预估');
  await expect(page.locator('.chat-usage-credits')).toHaveText('额度点数 56,879.423');
  expect(await context.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('compact-settings-large-font.png'), animations: 'disabled' });
  await access.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('compact-settings-large-font-options.png'), animations: 'disabled' });
  await context.getByRole('button', { name: '对话上下文设置' }).click();
  await expect(page.getByRole('textbox', { name: '上下文容量（K Token）' })).toBeVisible();
  await page.getByRole('button', { name: '返回上一层' }).last().click();
  await expect(context).toBeVisible();
});

test('bottom sheets follow handle drags, rebound and dismiss only the current sheet', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Bottom sheets are the mobile presentation');
  await page.goto('e2e/chat-settings-harness.html');
  const settings = page.locator('.chat-settings');
  const body = page.locator('.mobile-popup').last();
  await expect(settings).toBeVisible();
  await dragSheet(page, 30);
  await expect(body).toHaveCSS('translate', '0px');
  await expect(settings).toBeVisible();
  await dragSheet(page, -50);
  await expect(settings).toBeVisible();
  await dragSheet(page, 120, { cancel: true });
  await expect(body).toHaveCSS('translate', '0px');
  await expect(settings).toBeVisible();
  await page.getByRole('button', { name: '切换账户', exact: true }).click();
  const accountSheet = page.locator('.mobile-popup').last();
  await expect(accountSheet.getByRole('textbox', { name: '搜索账户' })).toBeVisible();
  await expect(accountSheet.locator('.sheet-header')).toHaveCount(0);
  await expect(accountSheet.getByRole('button', { name: 'preview@example.com' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('account-picker.png'), animations: 'disabled' });
  await dragSheet(page, 100);
  await expect(page.getByRole('textbox', { name: '搜索账户' })).toHaveCount(0);
  await expect(settings).toBeVisible();
  await page.getByRole('button', { name: '设置模型' }).click();
  await expect(page.getByRole('heading', { name: '选择模型', exact: true })).toBeVisible();
  const list = page.locator('.chat-setting-options');
  await list.evaluate(element => { element.scrollTop = 150; });
  expect(await list.evaluate(element => element.scrollTop)).toBe(150);
  await dragSheet(page, 120, { target: page.getByRole('radio', { name: 'Preview 6', exact: true }), follows: false });
  await expect(page.getByRole('heading', { name: '选择模型', exact: true })).toBeVisible();
  expect(await list.evaluate(element => element.scrollTop)).toBeLessThan(150);
  await list.evaluate(element => { element.scrollTop = 0; });
  await dragSheet(page, 120, { target: page.getByRole('radio', { name: 'GPT-6-Astra', exact: true }) });
  await expect(page.locator('.chat-setting-options')).toHaveCount(0);
  await expect(settings).toBeVisible();
  await page.getByRole('button', { name: '对话上下文设置' }).click();
  await expect(page.getByRole('textbox', { name: '上下文容量（K Token）' })).toBeVisible();
  await dragSheet(page, 120);
  await expect(page.getByRole('textbox', { name: '上下文容量（K Token）' })).toHaveCount(0);
  await expect(settings).toBeVisible();
  await dragSheet(page, 120);
  await expect(settings).toHaveCount(0);
  await page.getByRole('button', { name: '聊天设置', exact: true }).click();
  await expect(settings).toBeVisible();
  await page.locator('.adm-mask').last().click({ position: { x: 10, y: 10 } });
  await expect(settings).toHaveCount(0);
});

test('mobile usage meters retain quota thresholds and context uses the remaining percentage', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Card presentation is mobile only');
  for (const [context, remaining, contextColor, quotaColor] of [
    [155800, 78, 'rgb(53, 173, 167)', 'rgb(53, 173, 167)'],
    [180880, 20, 'rgb(208, 163, 64)', 'rgb(208, 163, 64)'],
    [232560, 5, 'rgb(210, 104, 91)', 'rgb(210, 104, 91)'],
    [258400, 0, 'rgb(210, 104, 91)', 'rgb(210, 104, 91)'],
  ] as const) {
    await page.goto(`e2e/chat-settings-harness.html?context=${context}&remaining=${remaining}`);
    const contextFill = page.locator('.chat-usage-card-context [role="progressbar"] > span');
    const quota = page.locator('.chat-usage-card-quota [role="progressbar"]');
    await expect(contextFill).toHaveCSS('background-color', contextColor);
    await expect(quota).toHaveAttribute('aria-valuenow', String(remaining));
    await expect(quota.locator('span')).toHaveCSS('background-color', quotaColor);
    await page.screenshot({ path: info.outputPath(`meters-${remaining}.png`), animations: 'disabled' });
  }
});

test('mobile quota help stays beside USD and expands below the meter', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone settings');
  const quota = page.locator('.chat-usage-card-quota');
  const help = quota.getByRole('button', { name: '预估额度说明' });
  const note = quota.getByRole('status');
  for (const [width, scale, mode] of [
    [393, 1, 'light'], [393, 1.3, 'dark'], [320, 1.3, 'dark'], [320, 24 / 14, 'light'],
  ] as const) {
    await page.setViewportSize({ width, height: 873 });
    await page.emulateMedia({ colorScheme: mode });
    await page.goto('e2e/chat-settings-harness.html?thread=alex&images=3',
      { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await expect(quota).toContainText('1,503.35 / 2,031.55 USD');
    await page.evaluate(value => document.documentElement.style.setProperty('--app-font-scale', String(value)), scale);
    await expect(help).toHaveAttribute('aria-expanded', 'false');
    await expect(note).toHaveCount(0);
    await expect(help).toBeInViewport({ ratio: 1 });
    const amount = quota.locator('.chat-usage-card-amount');
    const end = await amount.evaluate(el => {
      const range = document.createRange();
      const text = el.lastChild!;
      range.setStart(text, text.textContent!.length - 3);
      range.setEnd(text, text.textContent!.length);
      const box = range.getBoundingClientRect();
      return { x: box.right, y: box.y + box.height / 2 };
    });
    const icon = (await help.locator('svg').boundingBox())!;
    expect(icon.x - end.x).toBeGreaterThanOrEqual(0);
    expect(icon.x - end.x).toBeLessThan(7);
    expect(Math.abs(icon.y + icon.height / 2 - end.y)).toBeLessThan(3);
    const shot = (state: string) => page.screenshot({
      path: info.outputPath(`quota-${mode}-${width}-${state}.png`), animations: 'disabled', caret: 'initial',
    });
    await shot('closed');
    await help.tap();
    await expect(help).toHaveAttribute('aria-expanded', 'true');
    await expect(note).toHaveText('已用额度不超过总额度的 10% 时，预估结果可能有偏差。');
    const bar = (await quota.getByRole('progressbar').boundingBox())!;
    expect((await note.boundingBox())!.y).toBeGreaterThan(bar.y + bar.height);
    // The extended touch target uses the card padding. Neither the text nor the card should scroll sideways.
    for (const node of [amount, note, page.locator('.chat-usage-card')]) {
      expect(await node.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await shot('open');
    await help.tap();
    await expect(note).toHaveCount(0);
  }
});

test('mobile quota help works offline in the selected language', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone settings');
  for (const [language, label, text] of [
    ['en', 'About quota estimates', '10% or less'],
    ['ja', '利用枠の推定について', '10% 以下'],
    ['ru', 'Об оценке лимита', 'не более 10%'],
    ['unknown', '预估额度说明', '不超过总额度的 10%'],
  ]) {
    await page.goto(`e2e/chat-settings-harness.html?language=${language}&remaining=90`,
      { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const quota = page.locator('.chat-usage-card-quota');
    await expect(quota).toContainText('90%');
    await page.context().setOffline(true);
    try {
      await quota.getByRole('button', { name: label }).tap();
      await expect(quota.getByRole('status')).toContainText(text);
    } finally { await page.context().setOffline(false); }
  }
});

for (const dark of [false, true]) {
  test(`mobile Antigravity manual selection ${dark ? 'dark enlarged' : 'default'}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'Phone settings');
    await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
    await page.goto('e2e/chat-settings-harness.html?thread=antigravity', {
      waitUntil: 'domcontentloaded', timeout: 120_000,
    });
    if (dark) await page.evaluate(() => document.documentElement.style.setProperty('--app-font-scale', '1.3'));
    const account = page.locator('.chat-settings-mobile .chat-account-identity');
    await expect(account).toContainText('alex@example.com');
    await account.click();
    const login = page.getByRole('button', { name: /Antigravity · user@example.test/ });
    await expect(login).toBeEnabled();
    await expect(login).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.chat-account-choices button[aria-pressed=true]:disabled')).toHaveCount(3);
    await page.screenshot({ path: info.outputPath('mobile-antigravity-choices.png'), animations: 'disabled' });
    await login.click();
    await expect(account).toContainText('Antigravity');
    await expect(account.locator('.chat-account-auto')).toHaveCount(0);
    const slider = page.getByRole('radiogroup', { name: '推理强度' });
    await expect(slider.getByRole('radio')).toHaveText(['低', '中', '高']);
    await touchDrag(page, slider.getByRole('radio', { name: '高', exact: true }),
      slider.getByRole('radio', { name: '中', exact: true }));
    await expect(slider.getByRole('radio', { name: '中', exact: true })).toBeChecked();
    await page.screenshot({ path: info.outputPath('mobile-antigravity-slider.png'), animations: 'disabled' });
    await account.click();
    await expect(login).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.chat-account-choices button[aria-pressed=true]')).toHaveCount(1);
    await login.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('mobile-antigravity-selected.png'), animations: 'disabled' });
  });
}

test('mobile accounts and quota follow the selected conversation', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone settings');
  await page.goto('e2e/chat-settings-harness.html?thread=alex', { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const settings = page.locator('.chat-settings-mobile');
  const account = settings.locator('.chat-account-identity');
  const quota = settings.locator('.chat-usage-card-quota');
  const credits = settings.locator('.chat-usage-credits strong');
  const rows = page.locator('.chat-account-choices button');
  const capture = async (name: string) => {
    await page.screenshot({ path: info.outputPath('account-' + name + '.png'), animations: 'disabled' });
  };
  const change = async (id: string) => {
    await page.locator('.adm-mask').last().click({ position: { x: 10, y: 10 } });
    await expect(settings).toHaveCount(0);
    await page.getByRole('button', { name: id, exact: true }).click();
  };
  await expect(account).toHaveText('alex@example.comproauto');
  await expect(quota).toContainText('74%');
  await expect(quota).toContainText('1,503.35 / 2,031.55 USD');
  await expect(credits).toHaveText('123');
  await expect(settings.locator('.chat-account-auto')).toHaveCSS('color', 'rgb(182, 75, 0)');
  await capture('alex');
  await change('robin');
  await expect(page.locator('.chat-list-avatar')).toHaveText('ro');
  await expect(account).toHaveText('robin@example.comfreeauto');
  await expect(quota).toContainText('42%');
  await expect(quota).toContainText('8.4 / 20 USD');
  await expect(credits).toHaveText('78');
  await expect(settings.locator('.chat-usage-card-summary')).toContainText('34K');
  await capture('robin');
  await account.click();
  await expect(rows.locator('strong')).toHaveText(['alex@example.com', 'robin@example.com', 'Team API']);
  await expect(page.locator('.chat-account-choices button[aria-pressed=true]:disabled')).toHaveCount(3);
  await capture('pool');
  await page.locator('.chat-picker-sheet input').fill('team');
  await expect(rows).toHaveCount(1);
  await expect(rows).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.adm-mask').last().click({ position: { x: 10, y: 10 } });
  await expect(rows).toHaveCount(0);
  await change('backup');
  await expect(page.locator('.chat-list-avatar')).toHaveText('Te');
  await expect(account).toHaveText('Team APIauto');
  await expect(quota).toHaveText('API 4.5USD');
  await expect(quota.getByRole('button')).toHaveCount(0);
  await expect(credits).toHaveText('—');
  await capture('backup');
  await change('legacy');
  await expect(account).toHaveText('alex@example.compro');
  await account.click();
  await expect(rows).toHaveCount(8);
  await expect(rows.nth(1)).toBeEnabled();
  await expect(rows.first()).toHaveAttribute('aria-pressed', 'true');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('e2e/chat-settings-harness.html?thread=robin');
  await page.evaluate(() => document.documentElement.style.setProperty('--app-font-scale', String(18 / 14)));
  await expect(account).toHaveText('robin@example.comfreeauto');
  await expect(account.locator('.chat-account-auto')).toHaveCSS('color', 'rgb(255, 171, 89)');
  expect(await account.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await capture('robin-dark-large');
  await account.click();
  await expect(rows).toHaveCount(3);
  await capture('pool-dark-large');
});

test('mobile cards fit all released languages and dark appearance', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Card presentation is mobile only');
  for (const language of ['zh', 'en', 'ja', 'ru']) {
    await page.goto(`e2e/chat-settings-harness.html?language=${language}`);
    await expect(page.locator('.chat-usage-credits')).toContainText('56');
    await expect(page.locator('.chat-settings-mobile')).not.toContainText('client.chatSettings.');
    for (const selector of ['.chat-usage-card', '.chat-settings-connection', '.chat-setting-segments-row']) {
      for (const element of await page.locator(selector).all()) {
        expect(await element.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      }
    }
    await page.screenshot({ path: info.outputPath(`settings-${language}.png`), animations: 'disabled' });
  }
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('e2e/chat-settings-harness.html');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.chat-usage-card')).toHaveCSS('background-color', 'rgb(18, 22, 20)');
  await page.screenshot({ path: info.outputPath('settings-dark.png'), animations: 'disabled' });
});

test('mobile context capacity takes effect next turn and persists when reopening', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone settings');
  await page.setViewportSize({ width: 393, height: 873 });
  for (const [scheme, scale, label] of [['light', 1, 'light'], ['dark', 1.3, 'dark-large']] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('e2e/chat-settings-harness.html?images=3', { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const entry = page.getByRole('button', { name: '对话上下文设置', exact: true });
    await expect(entry).toBeVisible();
    await page.evaluate(value => document.documentElement.style.setProperty('--app-font-scale', String(value)), scale);
    await entry.tap();
    const field = page.getByRole('textbox', { name: '上下文容量（K Token）' });
    const hint = page.getByText('新容量从下一轮开始使用，不会打断当前回复。', { exact: false });
    const saved = page.getByText('上下文容量已保存，下一轮生效。', { exact: true });
    await expect(hint).toBeInViewport({ ratio: 1 });
    const preset = page.getByRole('button', { name: '400K', exact: true });
    await preset.tap();
    await expect(field).toHaveValue('400');
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
    const idle = page.getByRole('button', { name: '384K', exact: true });
    const border = await idle.evaluate(node => getComputedStyle(node).borderColor);
    await expect(preset).not.toHaveCSS('border-color', border);
    const save = page.getByRole('button', { name: '保存', exact: true });
    const cancel = page.getByRole('button', { name: '取消', exact: true });
    expect((await save.boundingBox())!.width).toBeCloseTo((await cancel.boundingBox())!.width, 0);
    expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    const shot = (state: string) => page.screenshot({
      path: info.outputPath('phone-' + label + '-' + state + '.png'), animations: 'disabled', caret: 'initial',
    });
    await shot('edit');
    await save.tap();
    await expect(field).toHaveCount(0);
    await expect(saved).toBeInViewport({ ratio: 1 });
    await shot('saved');
    await entry.tap();
    await expect(field).toHaveValue('400');
    await page.getByRole('button', { name: '返回上一层' }).last().tap();
    await expect(entry).toBeVisible();
    await expect(saved).toHaveCount(0);
  }
});

test('mobile context hints and confirmations work offline in the selected language', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'Phone settings');
  for (const [language, hint, confirmation] of [
    ['en', 'without interrupting the current reply', 'Context capacity saved. It takes effect next turn.'],
    ['ja', '現在の返信は中断されず', 'コンテキスト容量を保存しました。次のターンから適用されます。'],
    ['ru', 'Текущий ответ не прервётся.', 'Изменение вступит в силу со следующего хода.'],
    ['unknown', '不会打断当前回复', '上下文容量已保存，下一轮生效。'],
  ]) {
    await page.goto('e2e/chat-settings-harness.html?language=' + language,
      { waitUntil: 'domcontentloaded', timeout: 60_000 });
    const entry = page.locator('.chat-usage-card-context button');
    await expect(entry).toBeVisible();
    await page.context().setOffline(true);
    try {
      await entry.tap();
      await expect(page.getByText(hint, { exact: false })).toBeVisible();
      await page.getByRole('button', { name: '400K', exact: true }).tap();
      await page.locator('.chat-settings:has(#chat-context-capacity) .chat-primary').last().tap();
      await expect(page.getByText(confirmation, { exact: false })).toBeVisible();
    } finally { await page.context().setOffline(false); }
  }
});
